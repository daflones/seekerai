-- Site exige plano ativo — domínio próprio não segura mais o site sem
-- plano (a anuidade de 1 ano segue controlando só o domínio). E o pagamento
-- do plano (novo ou renovação) REPUBLICA os sites desativados do dono.

create or replace function public.enforce_site_expirations()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  warned int := 0;
  off_sub int := 0;
  dom_warned int := 0;
  dom_exp int := 0;
  off_dom int := 0;
begin
  -- a) Aviso de plano encerrado (1x por usuário por encerramento):
  --    sem assinatura ativa, com assinatura anterior encerrada há < 7 dias
  --    e pelo menos um site publicado.
  insert into public.notifications (user_id, tipo, titulo, corpo)
  select distinct s.owner_id, 'plano_expirado',
    'Sua assinatura encerrou — renove para manter seus sites no ar',
    'Em até 7 dias todos os seus sites saem do ar, com ou sem domínio próprio. Renove o plano em /app/planos e eles voltam automaticamente.'
  from public.sites s
  where s.publicado = true
    and s.owner_id is not null
    and s.sub_warned_at is null
    and not exists (select 1 from public.profiles pr
                    where pr.id = s.owner_id and pr.role = 'admin')
    and not exists (select 1 from public.subscriptions a
                    where a.user_id = s.owner_id and a.status = 'active')
    and exists (select 1 from public.subscriptions p
                where p.user_id = s.owner_id
                  and p.status in ('canceled', 'past_due')
                  and greatest(coalesce(p.current_period_end, p.updated_at), p.updated_at)
                      between now() - interval '7 days' and now())
    and not exists (select 1 from public.notifications n
                    where n.user_id = s.owner_id and n.tipo = 'plano_expirado'
                      and n.created_at > now() - interval '30 days');
  get diagnostics warned = row_count;
  update public.sites s set sub_warned_at = now()
    where s.publicado = true and s.owner_id is not null and s.sub_warned_at is null
      and not exists (select 1 from public.profiles pr
                      where pr.id = s.owner_id and pr.role = 'admin')
      and not exists (select 1 from public.subscriptions a
                      where a.user_id = s.owner_id and a.status = 'active')
      and exists (select 1 from public.subscriptions p
                  where p.user_id = s.owner_id
                    and p.status in ('canceled', 'past_due')
                    and greatest(coalesce(p.current_period_end, p.updated_at), p.updated_at)
                        < now());

  -- b) Grace esgotado: desativa TODOS os sites de ex-assinantes sem plano —
  --    domínio próprio não segura mais o site (regra do produto).
  update public.sites s
  set publicado = false, desativado_em = now(),
      desativado_motivo = 'subscription', updated_at = now()
  where s.publicado = true
    and s.owner_id is not null
    and not exists (select 1 from public.profiles pr
                    where pr.id = s.owner_id and pr.role = 'admin')
    and not exists (select 1 from public.subscriptions a
                    where a.user_id = s.owner_id and a.status = 'active')
    and exists (select 1 from public.subscriptions p
                where p.user_id = s.owner_id
                  and p.status in ('canceled', 'past_due')
                  and greatest(coalesce(p.current_period_end, p.updated_at), p.updated_at)
                      < now() - interval '7 days');
  get diagnostics off_sub = row_count;

  -- c) Domínio expirado (anuidade venceu, ainda na tolerância): aviso 1x.
  insert into public.notifications (user_id, tipo, titulo, corpo)
  select d.user_id, 'dominio_expirado',
    'Seu domínio expirou — renove em até 7 dias',
    d.host || ' venceu e o site ' || d.site_slug || ' sai do ar em até 7 dias se a anuidade não for renovada. Renove em /app/dominios.'
  from public.domains d
  where d.status = 'active'
    and d.expires_at is not null
    and d.expires_at < now()
    and d.expires_at > now() - interval '7 days'
    and d.expiry_warned_at is null;
  get diagnostics dom_warned = row_count;
  update public.domains set expiry_warned_at = now()
    where status = 'active' and expires_at is not null
      and expires_at < now() and expires_at > now() - interval '7 days'
      and expiry_warned_at is null;

  -- d) Tolerância do domínio esgotada: marca expirado (o site já caiu no
  --    passo b se não houver plano; com plano ativo o site segue no ar e
  --    só o domínio para de responder).
  update public.domains
  set status = 'expired', updated_at = now()
    where status = 'active' and expires_at is not null
      and expires_at < now() - interval '7 days';
  get diagnostics dom_exp = row_count;

  update public.sites s
  set publicado = false, desativado_em = now(),
      desativado_motivo = 'domain', updated_at = now()
  where s.publicado = true
    and exists (select 1 from public.domains d
                where d.site_slug = s.slug and d.status = 'expired')
    and not exists (select 1 from public.subscriptions a
                    where a.user_id = s.owner_id and a.status = 'active')
    and not exists (select 1 from public.profiles pr
                    where pr.id = s.owner_id and pr.role = 'admin');
  get diagnostics off_dom = row_count;

  return jsonb_build_object(
    'warned', warned, 'sites_off_sub', off_sub,
    'domains_warned', dom_warned, 'domains_expired', dom_exp,
    'sites_off_domain', off_dom);
end;
$$;
revoke all on function public.enforce_site_expirations() from public, anon, authenticated;
grant execute on function public.enforce_site_expirations() to service_role;

-- Pagamento do plano confirmado → republica os sites desativados por falta
-- de pagamento (motivos subscription/domain) e rearma o aviso de 7 dias.
drop function public.confirm_plan_payment(text, text, text, timestamptz, text, integer);
create function public.confirm_plan_payment(
  p_provider text,
  p_provider_ref text,
  p_provider_subscription_id text,
  p_period_end timestamptz,
  p_cycle_ref text,
  p_months integer default 1
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  payment public.payments%rowtype;
  subscription public.subscriptions%rowtype;
  pay_currency text;
  revived int := 0;
begin
  if p_cycle_ref is null or length(p_cycle_ref) not between 1 and 150 then
    raise exception 'Invalid cycle reference' using errcode = '22023';
  end if;

  select * into payment from public.payments
    where provider = p_provider and provider_ref = p_provider_ref for update;
  if not found then
    return jsonb_build_object('status', 'ignored', 'reason', 'unknown_payment');
  end if;
  if payment.status = 'paid' then
    return jsonb_build_object('status', 'duplicate');
  end if;
  if payment.status <> 'pending' then
    update public.payments set status = 'paid' where id = payment.id;
    insert into public.audit_log (ator, acao, alvo, diff)
      values (payment.user_id, 'payment.paid_after_expiry', payment.id::text,
        jsonb_build_object('provider', p_provider, 'provider_ref', p_provider_ref,
          'previous_status', payment.status, 'amount_cents', payment.amount_cents,
          'plan_id', payment.plan_id));
    return jsonb_build_object('status', 'manual_review', 'reason', payment.status);
  end if;

  update public.payments set status = 'paid' where id = payment.id;
  pay_currency := lower(coalesce(nullif(payment.metadata ->> 'currency', ''), payment.currency, 'brl'));

  select * into subscription from public.subscriptions
    where user_id = payment.user_id and status in ('pending', 'active', 'past_due')
    order by created_at desc limit 1 for update;
  if found then
    update public.subscriptions
      set plan_id = payment.plan_id,
          provider = p_provider,
          provider_subscription_id = coalesce(p_provider_subscription_id, subscription.provider_subscription_id),
          status = 'active',
          currency = pay_currency,
          current_period_end = p_period_end,
          cancel_at_period_end = false,
          billing_months = coalesce(p_months, 1)
      where id = subscription.id returning * into subscription;
  else
    insert into public.subscriptions
      (user_id, plan_id, provider, provider_subscription_id, status, current_period_end, billing_months, currency)
      values (payment.user_id, payment.plan_id, p_provider, p_provider_subscription_id,
              'active', p_period_end, coalesce(p_months, 1), pay_currency)
      returning * into subscription;
  end if;

  perform public.grant_plan_allowance(payment.user_id, payment.plan_id, p_cycle_ref, p_months);

  -- Plano pago → sites do dono voltam ao ar (desligamento 'manual' e
  -- 'expired' de lead não-ganho não são tocados).
  update public.sites
    set publicado = true, desativado_em = null, desativado_motivo = null,
        sub_warned_at = null, updated_at = now()
    where owner_id = payment.user_id
      and desativado_motivo in ('subscription', 'domain');
  get diagnostics revived = row_count;

  return jsonb_build_object('status', 'activated', 'subscription_id', subscription.id,
                            'sites_reactivated', revived);
end;
$$;
grant execute on function public.confirm_plan_payment(text, text, text, timestamptz, text, integer) to service_role;
revoke all on function public.confirm_plan_payment(text, text, text, timestamptz, text, integer) from public, anon, authenticated;

-- Renovação paga (invoice após período em atraso) também reativa os sites.
drop function public.record_renewal_payment(text, text, text, integer, timestamptz, text, integer, text);
create function public.record_renewal_payment(
  p_provider text,
  p_provider_subscription_id text,
  p_payment_ref text,
  p_amount_cents integer,
  p_period_end timestamptz,
  p_cycle_ref text,
  p_months integer default 1,
  p_currency text default null
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  subscription public.subscriptions%rowtype;
  pay_currency text;
  revived int := 0;
begin
  if p_cycle_ref is null or length(p_cycle_ref) not between 1 and 150 then
    raise exception 'Invalid cycle reference' using errcode = '22023';
  end if;

  select * into subscription from public.subscriptions
    where provider = p_provider and provider_subscription_id = p_provider_subscription_id
      and status in ('active', 'past_due') for update;
  if not found then
    return jsonb_build_object('status', 'ignored', 'reason', 'unknown_subscription');
  end if;
  pay_currency := lower(coalesce(nullif(p_currency, ''), subscription.currency, 'brl'));

  insert into public.payments (user_id, plan_id, provider, provider_ref, method,
                               amount_cents, currency, status, metadata)
    values (subscription.user_id, subscription.plan_id, p_provider, p_payment_ref,
            'other', coalesce(p_amount_cents, 0), pay_currency, 'paid',
            jsonb_build_object('kind', 'renewal', 'months', coalesce(p_months, 1), 'currency', pay_currency))
  on conflict (provider, provider_ref) do nothing;

  update public.subscriptions
    set status = 'active', current_period_end = p_period_end,
        billing_months = coalesce(p_months, subscription.billing_months),
        currency = pay_currency
    where id = subscription.id;

  perform public.grant_plan_allowance(subscription.user_id, subscription.plan_id, p_cycle_ref, p_months);

  update public.sites
    set publicado = true, desativado_em = null, desativado_motivo = null,
        sub_warned_at = null, updated_at = now()
    where owner_id = subscription.user_id
      and desativado_motivo in ('subscription', 'domain');
  get diagnostics revived = row_count;

  return jsonb_build_object('status', 'renewed', 'subscription_id', subscription.id,
                            'sites_reactivated', revived);
end;
$$;

revoke all on function public.record_renewal_payment(text, text, text, integer, timestamptz, text, integer, text)
  from public, anon, authenticated;
grant execute on function public.record_renewal_payment(text, text, text, integer, timestamptz, text, integer, text)
  to service_role;
