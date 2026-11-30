-- Libera as chaves social_* (motor visual do Social Studio) e
-- social_lab_runs no configure_app_setting, com validação por tipo.
create or replace function public.configure_app_setting(
  p_key text, p_value jsonb, p_reason text
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
  if p_reason is null or length(trim(p_reason)) not between 5 and 300 then
    raise exception 'Reason required (5-300 chars)' using errcode = '22023';
  end if;
  if p_key not in ('search_provider', 'search_replay', 'domain_price_cents',
                   'first_purchase_discount_pct', 'card_provider', 'pix_provider',
                   'credit_packs', 'checkout_hidden', 'upgrade_discounts',
                   'lead_search', 'landing_show_prices')
     and p_key !~ '^social_[a-z_]{2,50}$' then
    raise exception 'Unknown setting key' using errcode = '22023';
  end if;
  if p_key = 'search_provider' and
    (jsonb_typeof(p_value) <> 'string' or
     p_value #>> '{}' not in ('google_places', 'apify')) then
    raise exception 'Invalid provider value' using errcode = '22023';
  end if;
  if p_key = 'pix_provider' and
    (jsonb_typeof(p_value) <> 'string' or
     p_value #>> '{}' not in ('stripe', 'mercosulpay')) then
    raise exception 'Invalid pix provider value' using errcode = '22023';
  end if;
  if p_key = 'domain_price_cents' and
    (jsonb_typeof(p_value) <> 'number' or
     (p_value #>> '{}')::numeric < 500 or (p_value #>> '{}')::numeric > 1000000) then
    raise exception 'Invalid domain price' using errcode = '22023';
  end if;
  if p_key = 'first_purchase_discount_pct' and
    (jsonb_typeof(p_value) <> 'number' or
     (p_value #>> '{}')::numeric < 0 or (p_value #>> '{}')::numeric > 90 or
     (p_value #>> '{}')::numeric <> trunc((p_value #>> '{}')::numeric)) then
    raise exception 'Invalid discount percent' using errcode = '22023';
  end if;
  if p_key = 'landing_show_prices' and jsonb_typeof(p_value) <> 'boolean' then
    raise exception 'Invalid landing_show_prices value' using errcode = '22023';
  end if;
  if p_key = 'credit_packs' then
    if jsonb_typeof(p_value) <> 'array' or jsonb_array_length(p_value) < 1
       or jsonb_array_length(p_value) > 10 then
      raise exception 'Invalid packs payload' using errcode = '22023';
    end if;
    if exists (
      select 1 from jsonb_array_elements(p_value) p
      where jsonb_typeof(p -> 'id') <> 'string'
         or length(p ->> 'id') not between 2 and 40
         or coalesce((p ->> 'credits')::numeric, -1) < 1
         or coalesce((p ->> 'credits')::numeric, -1) > 100000
         or coalesce((p ->> 'brlCents')::numeric, -1) < 100
         or coalesce((p ->> 'brlCents')::numeric, -1) > 500000
         or coalesce((p ->> 'intlCents')::numeric, -1) < 50
         or coalesce((p ->> 'intlCents')::numeric, -1) > 500000
    ) then
      raise exception 'Invalid pack values' using errcode = '22023';
    end if;
  end if;
  if p_key = 'checkout_hidden' then
    if jsonb_typeof(p_value) <> 'object'
       or exists (select 1 from jsonb_object_keys(p_value) k where k not in ('plans', 'packs'))
       or (p_value ? 'plans' and (
            jsonb_typeof(p_value -> 'plans') <> 'array'
            or jsonb_array_length(p_value -> 'plans') > 10
            or exists (select 1 from jsonb_array_elements_text(p_value -> 'plans') s where length(s) > 40)))
       or (p_value ? 'packs' and (
            jsonb_typeof(p_value -> 'packs') <> 'array'
            or jsonb_array_length(p_value -> 'packs') > 20
            or exists (select 1 from jsonb_array_elements_text(p_value -> 'packs') s where length(s) > 40))) then
      raise exception 'Invalid checkout_hidden payload' using errcode = '22023';
    end if;
  end if;
  -- {"essencial:pro":50,...} — chave "de:para", valor inteiro 0..90; 0 = sem desconto.
  if p_key = 'upgrade_discounts' then
    if jsonb_typeof(p_value) is distinct from 'object' then
      raise exception 'Invalid upgrade_discounts payload' using errcode = '22023';
    end if;
    if exists (
      select 1 from jsonb_each(p_value) e
      where e.key !~ '^[a-z0-9_-]{2,40}:[a-z0-9_-]{2,40}$'
         or jsonb_typeof(e.value) <> 'number'
         or (e.value #>> '{}')::numeric < 0 or (e.value #>> '{}')::numeric > 90
         or (e.value #>> '{}')::numeric <> trunc((e.value #>> '{}')::numeric)
    ) then
      raise exception 'Invalid upgrade_discounts payload' using errcode = '22023';
    end if;
  end if;
  -- Busca inteligente: targets por plano (5..200), multiplicador do pool
  -- (1..4), rodadas de expansão (0..4) e toggles booleanos.
  if p_key = 'lead_search' then
    if jsonb_typeof(p_value) <> 'object' then
      raise exception 'Invalid lead_search payload' using errcode = '22023';
    end if;
    if p_value ? 'targets' and (
      jsonb_typeof(p_value -> 'targets') <> 'object'
      or exists (
        select 1 from jsonb_each(p_value -> 'targets') t
        where t.key !~ '^[a-z0-9_-]{2,40}$'
           or jsonb_typeof(t.value) <> 'number'
           or (t.value #>> '{}')::numeric < 5 or (t.value #>> '{}')::numeric > 200
           or (t.value #>> '{}')::numeric <> trunc((t.value #>> '{}')::numeric)
      )
    ) then
      raise exception 'Invalid lead_search targets' using errcode = '22023';
    end if;
    if p_value ? 'pool_multiplier' and (
      jsonb_typeof(p_value -> 'pool_multiplier') <> 'number'
      or (p_value ->> 'pool_multiplier')::numeric < 1
      or (p_value ->> 'pool_multiplier')::numeric > 4
    ) then
      raise exception 'Invalid lead_search pool_multiplier' using errcode = '22023';
    end if;
    if p_value ? 'expand_rounds' and (
      jsonb_typeof(p_value -> 'expand_rounds') <> 'number'
      or (p_value ->> 'expand_rounds')::numeric < 0
      or (p_value ->> 'expand_rounds')::numeric > 4
      or (p_value ->> 'expand_rounds')::numeric <> trunc((p_value ->> 'expand_rounds')::numeric)
    ) then
      raise exception 'Invalid lead_search expand_rounds' using errcode = '22023';
    end if;
    if p_value ? 'expand_radius_km' and (
      jsonb_typeof(p_value -> 'expand_radius_km') <> 'number'
      or (p_value ->> 'expand_radius_km')::numeric < 5
      or (p_value ->> 'expand_radius_km')::numeric > 100
    ) then
      raise exception 'Invalid lead_search expand_radius_km' using errcode = '22023';
    end if;
    if exists (
      select 1 from jsonb_object_keys(p_value) k
      where k not in ('targets', 'pool_multiplier', 'smart_filter',
                      'expand_rounds', 'expand_radius_km', 'fallback_site_ok')
    ) or (
      (p_value ? 'smart_filter' and jsonb_typeof(p_value -> 'smart_filter') <> 'boolean')
      or (p_value ? 'fallback_site_ok' and jsonb_typeof(p_value -> 'fallback_site_ok') <> 'boolean')
    ) then
      raise exception 'Invalid lead_search payload' using errcode = '22023';
    end if;
  end if;
  -- ── Social Studio — motor visual (chaves social_*) ──
  -- Numéricas: tentativas 1-5, nota 1-10, refs 1-10, teto do lab US$ 0.1-50.
  if p_key = 'social_max_attempts' and
    (jsonb_typeof(p_value) <> 'number' or
     (p_value #>> '{}')::numeric < 1 or (p_value #>> '{}')::numeric > 5 or
     (p_value #>> '{}')::numeric <> trunc((p_value #>> '{}')::numeric)) then
    raise exception 'Invalid social_max_attempts (1-5)' using errcode = '22023';
  end if;
  if p_key = 'social_quality_target' and
    (jsonb_typeof(p_value) <> 'number' or
     (p_value #>> '{}')::numeric < 1 or (p_value #>> '{}')::numeric > 10) then
    raise exception 'Invalid social_quality_target (1-10)' using errcode = '22023';
  end if;
  if p_key = 'social_max_refs' and
    (jsonb_typeof(p_value) <> 'number' or
     (p_value #>> '{}')::numeric < 1 or (p_value #>> '{}')::numeric > 10 or
     (p_value #>> '{}')::numeric <> trunc((p_value #>> '{}')::numeric)) then
    raise exception 'Invalid social_max_refs (1-10)' using errcode = '22023';
  end if;
  if p_key = 'social_lab_max_usd' and
    (jsonb_typeof(p_value) <> 'number' or
     (p_value #>> '{}')::numeric < 0.1 or (p_value #>> '{}')::numeric > 50) then
    raise exception 'Invalid social_lab_max_usd (0.1-50)' using errcode = '22023';
  end if;
  -- Textuais: modelos (lista separada por vírgula) e prompts extras.
  if p_key in ('social_img_essencial', 'social_img_premium', 'social_img_avancado',
               'social_modelo_ad', 'social_modelo_copy', 'social_modelo_review',
               'social_modelo_edicao', 'social_ad_prompt_extra',
               'social_negative_prompt', 'social_review_prompt_extra') and
    (jsonb_typeof(p_value) <> 'string' or
     length(p_value #>> '{}') > 2000) then
    raise exception 'Invalid social_* value (string ate 2000)' using errcode = '22023';
  end if;
  -- Laboratório: histórico de runs (array, máx 30).
  if p_key = 'social_lab_runs' and
    (jsonb_typeof(p_value) <> 'array' or jsonb_array_length(p_value) > 30) then
    raise exception 'Invalid social_lab_runs' using errcode = '22023';
  end if;
  insert into public.app_settings (key, value, updated_by)
    values (p_key, p_value, (select auth.uid()))
  on conflict (key) do update
    set value = excluded.value, updated_by = excluded.updated_by, updated_at = now();
  insert into public.audit_log (ator, acao, alvo, diff)
    values ((select auth.uid()), 'app_setting:update', p_key,
            jsonb_build_object('value', p_value, 'reason', p_reason));
end;
$$;
revoke all on function public.configure_app_setting(text, jsonb, text) from public, anon;
grant execute on function public.configure_app_setting(text, jsonb, text) to authenticated, service_role;
