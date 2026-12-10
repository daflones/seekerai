begin;

-- Store the difference, not a frozen total. Expiration already sets publicado=false.
insert into public.app_settings (key, value)
select 'landing_sites_offset', to_jsonb(7243 - count(*)) from public.sites where publicado
on conflict (key) do nothing;

create function public.read_landing_counters()
returns table (metric text, actual bigint, displayed bigint)
language sql stable security invoker set search_path = '' as $$
  select c.metric, c.actual, greatest(0, c.actual + coalesce((s.value #>> '{}')::bigint, 0))
  from (
    select 'sites' as metric, count(*) as actual from public.sites where publicado
    union all
    select 'leads', count(*) from public.leads
  ) c
  left join public.app_settings s on s.key = 'landing_' || c.metric || '_offset';
$$;
revoke all on function public.read_landing_counters() from public, anon, authenticated;
grant execute on function public.read_landing_counters() to service_role;

create function public.set_landing_counter(p_metric text, p_displayed bigint)
returns void language plpgsql security definer set search_path = '' as $$
declare
  n bigint;
  k text := 'landing_' || p_metric || '_offset';
begin
  if not public.is_admin() then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
  if p_displayed is null or p_displayed not between 0 and 999999999 then
    raise exception 'Invalid counter' using errcode = '22023';
  end if;
  case p_metric
    when 'leads' then select count(*) into n from public.leads;
    when 'sites' then select count(*) into n from public.sites where publicado;
    else raise exception 'Unknown metric' using errcode = '22023';
  end case;
  insert into public.app_settings(key, value, updated_at, updated_by)
    values (k, to_jsonb(p_displayed - n), now(), auth.uid())
    on conflict (key) do update set value = excluded.value, updated_at = excluded.updated_at, updated_by = excluded.updated_by;
  insert into public.audit_log(ator, acao, alvo, diff)
    values (auth.uid(), 'configure_landing_counter', k, jsonb_build_object('displayed', p_displayed, 'actual', n));
end;
$$;
revoke all on function public.set_landing_counter(text, bigint) from public, anon;
grant execute on function public.set_landing_counter(text, bigint) to authenticated;

commit;
