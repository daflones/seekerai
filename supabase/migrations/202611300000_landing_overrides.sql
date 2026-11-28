begin;

-- Editor visual da landing: app_settings.landing_overrides guarda textos
-- por idioma, estilos, visibilidade, ordem das seções e blocos custom.
-- Validação fina fica na rota (zod); aqui o formato geral + limites.
create function public.configure_landing_overrides(p_value jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
  if jsonb_typeof(p_value) is distinct from 'object'
     or (p_value ->> 'version')::int is distinct from 1
     or jsonb_typeof(p_value -> 'order') is distinct from 'array'
     or jsonb_typeof(p_value -> 'sections') is distinct from 'object'
     or jsonb_typeof(p_value -> 'elements') is distinct from 'object'
     or jsonb_typeof(p_value -> 'blocks') is distinct from 'array' then
    raise exception 'Invalid landing overrides' using errcode = '22023';
  end if;
  if jsonb_array_length(p_value -> 'order') > 40
     or jsonb_array_length(p_value -> 'blocks') > 12
     or exists (select 1 from jsonb_object_keys(p_value -> 'sections') k where k !~ '^sec:[a-z0-9-]{1,30}$')
     or exists (select 1 from jsonb_object_keys(p_value -> 'elements') k where k !~ '^[a-z][a-z0-9]*(\.[a-z0-9_]+){1,4}$')
     or exists (select 1 from jsonb_array_elements_text(p_value -> 'order') s where s !~ '^([a-z][a-z0-9-]{1,30}|custom:blk_[a-z0-9]{4,24})$')
     or exists (select 1 from jsonb_array_elements(p_value -> 'blocks') b where (b ->> 'type') not in ('banner', 'richtext', 'cta', 'cards')) then
    raise exception 'Invalid landing overrides values' using errcode = '22023';
  end if;
  insert into public.app_settings (key, value, updated_by)
    values ('landing_overrides', p_value, (select auth.uid()))
  on conflict (key) do update
    set value = excluded.value, updated_by = excluded.updated_by, updated_at = now();
  insert into public.audit_log (ator, acao, alvo, diff)
    values ((select auth.uid()), 'app_setting:update', 'landing_overrides', jsonb_build_object('value', p_value));
end;
$$;

revoke all on function public.configure_landing_overrides(jsonb) from public, anon;
grant execute on function public.configure_landing_overrides(jsonb) to authenticated, service_role;

commit;
