begin;

-- Conteúdo do card por idioma: chaves = en|es|fr|de|it, valor = mesmo
-- shape de card_content. Ausente → cai no card_content (PT) + dicionário
-- planText, como hoje. PT permanece canônico em card_content.
alter table public.plans
  add column if not exists card_i18n jsonb not null default '{}'::jsonb;

-- Valida o mapa de idiomas: só chaves conhecidas, cada valor um card válido.
create or replace function public.valid_plan_i18n(p jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select case
    when p is null or jsonb_typeof(p) <> 'object' then false
    else not exists (
      select 1 from jsonb_each(p) e
      where e.key not in ('en','es','fr','de','it')
         or not public.valid_plan_card(e.value)
    )
  end
$$;

-- View pública expõe as versões por idioma.
drop view public.public_plan_cards;
create view public.public_plan_cards with (security_invoker = true) as
  select id, slug, nome, preco_centavos, intl_prices, ordem, destaque,
         card_content, card_i18n, card_revision
  from public.plans where landing_visible;
revoke all on public.public_plan_cards from anon, authenticated;
grant select on public.public_plan_cards to anon, authenticated, service_role;
grant select (card_i18n) on public.plans to anon;

-- configure_plan_card ganha p_i18n (drop da assinatura anterior).
drop function public.configure_plan_card(uuid,text,integer,integer,boolean,boolean,jsonb,integer,text,jsonb);
create function public.configure_plan_card(
  p_plan uuid, p_name text, p_price integer, p_order integer, p_featured boolean,
  p_visible boolean, p_content jsonb, p_revision integer, p_reason text,
  p_intl jsonb, p_i18n jsonb
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  previous public.plans%rowtype;
begin
  if not public.is_admin() then raise exception 'Admin access required' using errcode = '42501'; end if;
  if p_name is null or length(trim(p_name)) not between 1 and 60 or not public.plan_marketing_text_allowed(p_name)
    or p_price is null or p_price not between 0 and 10000000 or p_order is null or p_order not between 0 and 99
    or p_featured is null or p_visible is null or p_revision is null or p_revision < 0
    or not public.valid_plan_card(p_content) or p_reason is null or length(trim(p_reason)) not between 5 and 300
    or p_intl is null or not public.valid_intl_prices(p_intl)
    or p_i18n is null or not public.valid_plan_i18n(p_i18n) then
    raise exception 'Invalid plan card configuration' using errcode = '22023';
  end if;
  select * into previous from public.plans where id = p_plan for update;
  if not found then raise exception 'Plan not found' using errcode = 'P0002'; end if;
  if previous.card_revision <> p_revision then
    raise exception 'Plan card was modified by another request' using errcode = '40001';
  end if;
  if previous.slug = 'gratis' and p_price <> 0 then raise exception 'Free plan must remain free' using errcode = '22023'; end if;
  update public.plans set nome = trim(p_name), preco_centavos = p_price, ordem = p_order,
    destaque = p_featured, landing_visible = p_visible, card_content = p_content,
    card_i18n = p_i18n, intl_prices = p_intl,
    card_revision = card_revision + 1 where id = p_plan;
  insert into public.audit_log (ator, acao, alvo, diff)
    values (auth.uid(), 'plan_card.updated', p_plan::text, jsonb_build_object(
      'reason', p_reason,
      'before', jsonb_build_object('name', previous.nome, 'price', previous.preco_centavos,
        'intl_prices', previous.intl_prices, 'i18n', previous.card_i18n,
        'order', previous.ordem, 'featured', previous.destaque, 'visible', previous.landing_visible,
        'content', previous.card_content, 'revision', previous.card_revision),
      'after', jsonb_build_object('name', trim(p_name), 'price', p_price, 'intl_prices', p_intl,
        'i18n', p_i18n,
        'order', p_order, 'featured', p_featured, 'visible', p_visible, 'content', p_content,
        'revision', p_revision + 1)
    ));
end;
$$;
revoke all on function public.configure_plan_card(uuid,text,integer,integer,boolean,boolean,jsonb,integer,text,jsonb,jsonb) from public, anon;
grant execute on function public.configure_plan_card(uuid,text,integer,integer,boolean,boolean,jsonb,integer,text,jsonb,jsonb) to authenticated;
grant execute on function public.valid_plan_i18n(jsonb) to service_role;
revoke all on function public.valid_plan_i18n(jsonb) from public, anon, authenticated;

commit;
