begin;

-- Log de eventos enviados à Meta Conversions API — alimenta a seção
-- "Meta Pixel / CAPI" do painel admin (cada evento, origem, resultado).
create table if not exists public.meta_capi_log (
  id bigint generated always as identity primary key,
  event_name text not null,
  event_id text,
  source text not null check (source in ('webhook', 'pixel-mirror')),
  ok boolean not null,
  http_status integer,
  user_keys text[] not null default '{}',
  created_at timestamptz not null default now()
);

create index if not exists meta_capi_log_created_idx
  on public.meta_capi_log (created_at desc);

alter table public.meta_capi_log enable row level security;
-- Sem policies: escrita/leitura direta só via service_role (edge e
-- servidor web); o admin lê pela RPC abaixo.

create or replace function public.list_meta_capi_log(p_limit integer default 80)
returns table(
  id bigint, event_name text, event_id text, source text,
  ok boolean, http_status integer, user_keys text[], created_at timestamptz
)
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
  return query
    select l.id, l.event_name, l.event_id, l.source, l.ok,
           l.http_status, l.user_keys, l.created_at
    from public.meta_capi_log l
    order by l.id desc
    limit least(greatest(coalesce(p_limit, 80), 1), 200);
end;
$$;

revoke all on function public.list_meta_capi_log(integer) from public, anon;
grant execute on function public.list_meta_capi_log(integer) to authenticated, service_role;

commit;
