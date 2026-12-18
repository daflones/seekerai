begin;

-- Painel inicial (/app) numa ida só ao banco: antes eram 13 consultas
-- separadas (5 delas só contando leads por status). SECURITY INVOKER: as
-- policies de RLS do usuário continuam valendo em cada tabela.
create or replace function public.dashboard_summary()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with me as (select auth.uid() as id),
  counts as (
    select
      count(*) as total,
      count(*) filter (where l.status = 'novo') as novos,
      count(*) filter (where l.status in ('contatado', 'respondeu')) as contato,
      count(*) filter (where l.status = 'proposta') as proposta,
      count(*) filter (where l.status = 'ganho') as ganhos,
      coalesce(sum(l.valor_fechado) filter (where l.status = 'ganho'), 0) as ganho_total
    from public.leads l, me where l.user_id = me.id
  )
  select jsonb_build_object(
    'saldo', (select w.saldo from public.credit_wallets w, me where w.user_id = me.id),
    'assinatura', exists (
      select 1 from public.subscriptions s, me
      where s.user_id = me.id and s.status in ('active', 'past_due')),
    'leads_total', c.total,
    'leads_novos', c.novos,
    'leads_contato', c.contato,
    'leads_proposta', c.proposta,
    'ganhos_count', c.ganhos,
    'ganhos_total', c.ganho_total,
    'ops', coalesce((
      select jsonb_agg(o order by o.created_at desc) from (
        select op.action, op.cost, op.status, op.created_at
        from public.credit_operations op, me
        where op.user_id = me.id and op.status = 'completed'
        order by op.created_at desc limit 30) o), '[]'::jsonb),
    'ganhos', coalesce((
      select jsonb_agg(g order by g.updated_at desc) from (
        select l.id, l.nome, l.valor_fechado, l.updated_at
        from public.leads l, me
        where l.user_id = me.id and l.status = 'ganho'
        order by l.updated_at desc limit 10) g), '[]'::jsonb),
    'notifs', coalesce((
      select jsonb_agg(n order by n.created_at desc) from (
        select x.id, x.tipo, x.titulo, x.corpo, x.lida, x.created_at
        from public.notifications x, me
        where x.user_id = me.id
        order by x.created_at desc limit 6) n), '[]'::jsonb),
    'sites', coalesce((
      select jsonb_agg(s order by s.created_at desc) from (
        select st.slug, st.nome, st.created_at, st.config->'fotos'->>'hero' as hero
        from public.sites st, me
        where st.owner_id = me.id and st.publicado
        order by st.created_at desc limit 2) s), '[]'::jsonb),
    'sites_total', (select count(*) from public.sites st, me where st.owner_id = me.id and st.publicado),
    'ultimos_leads', coalesce((
      select jsonb_agg(r order by r.created_at desc) from (
        select l.id, l.nome, l.categoria, l.cidade, l.status, l.created_at
        from public.leads l, me
        where l.user_id = me.id
        order by l.created_at desc limit 5) r), '[]'::jsonb)
  )
  from counts c;
$$;

revoke all on function public.dashboard_summary() from public, anon;
grant execute on function public.dashboard_summary() to authenticated;

commit;
