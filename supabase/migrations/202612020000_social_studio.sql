begin;

-- SeekerAI Social Studio: espaço de trabalho da marca por lead, com
-- diagnóstico, Brand Kit versionado, biblioteca de assets (com
-- permissão de modificação por IA), posts por camadas, planejamentos
-- e jobs assíncronos de geração. Reutiliza leads/creditos existentes.

-- ── Ações de crédito ──────────────────────────────────────────
alter table public.credit_action_rules drop constraint if exists credit_action_rules_action_check;
alter table public.credit_action_rules add constraint credit_action_rules_action_check
  check (action in ('search', 'generate_image', 'generate_site', 'deep_strategy',
                    'sales_reply', 'whatsapp_check', 'lead_assist', 'image_prompt',
                    'generate_app', 'editor_assist', 'enhance_reply', 'generate_post',
                    'social_analyze', 'social_brandkit', 'social_post', 'social_plan'));

alter table public.services_catalog drop constraint if exists services_catalog_enabled_actions_scope;
alter table public.services_catalog add constraint services_catalog_enabled_actions_scope
  check (enabled_actions <@ array['search', 'deep_strategy', 'sales_reply',
                                  'generate_site', 'generate_image', 'whatsapp_check',
                                  'lead_assist', 'image_prompt', 'generate_app',
                                  'editor_assist', 'enhance_reply', 'generate_post',
                                  'social_analyze', 'social_brandkit', 'social_post',
                                  'social_plan']);

alter table public.lead_outputs drop constraint if exists lead_outputs_tipo_check;
alter table public.lead_outputs add constraint lead_outputs_tipo_check
  check (tipo in ('sales_reply', 'deep_strategy', 'generate_site', 'generate_image',
                  'image_prompt', 'generate_post', 'social_analyze', 'social_brandkit',
                  'social_post', 'social_plan'));

insert into public.credit_action_rules (action, cost, enabled) values
  ('social_analyze', 7, true),
  ('social_brandkit', 7, true),
  ('social_post', 15, true),
  ('social_plan', 7, true)
on conflict (action) do nothing;

update public.services_catalog
  set enabled_actions = enabled_actions
      || array['social_analyze','social_brandkit','social_post','social_plan']::text[]
where slug in ('social', 'design', 'branding')
  and not enabled_actions @> array['social_analyze']::text[];

-- ── Workspace da marca (um por lead por usuário) ─────────────
create table public.social_workspaces (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  lead_id uuid references public.leads(id) on delete set null,
  nome text not null check (char_length(nome) between 1 and 200),
  instagram text check (char_length(instagram) <= 120),
  status text not null default 'prospeccao'
    check (status in ('prospeccao','amostras','proposta','negociacao',
                      'contratado','pausado','encerrado')),
  dados jsonb not null default '{}'::jsonb,
  -- Memória criativa: preferências aprendidas com aprovações/edições.
  preferencias jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, lead_id)
);
create index social_workspaces_user_idx on public.social_workspaces(user_id, created_at desc);

-- ── Diagnóstico estratégico do lead ──────────────────────────
create table public.social_diagnostics (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.social_workspaces(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  fontes jsonb not null default '[]'::jsonb,
  conteudo jsonb not null default '{}'::jsonb,
  confianca text not null default 'media'
    check (confianca in ('baixa','media','alta')),
  modelo text check (char_length(modelo) <= 160),
  created_at timestamptz not null default now()
);
create index social_diagnostics_ws_idx on public.social_diagnostics(workspace_id, created_at desc);

-- ── Brand Kit versionado ─────────────────────────────────────
create table public.brand_kits (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.social_workspaces(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  versao integer not null check (versao > 0),
  status text not null default 'rascunho'
    check (status in ('rascunho','aprovado','arquivado')),
  kit jsonb not null default '{}'::jsonb,
  modelo text check (char_length(modelo) <= 160),
  created_at timestamptz not null default now(),
  unique (workspace_id, versao)
);
create index brand_kits_ws_idx on public.brand_kits(workspace_id, versao desc);

-- ── Biblioteca de assets com permissão de tratamento ─────────
create table public.social_assets (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.social_workspaces(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  url text not null check (char_length(url) between 1 and 2000),
  tipo text not null default 'imagem'
    check (tipo in ('imagem','logo','referencia','arte','gerada','video')),
  origem text not null default 'upload'
    check (origem in ('upload','instagram','ia','site','render')),
  -- Finalidade orienta o Art Director sobre como usar a imagem.
  finalidade text not null default 'decidir'
    check (finalidade in ('elemento','referencia','composicao','iluminacao',
                          'identidade','produto','decidir')),
  -- false = só correções técnicas não destrutivas (nitidez, crop,
  -- resolução); true = reinterpretação criativa autorizada.
  permite_ia boolean not null default false,
  nome text check (char_length(nome) <= 200),
  meta jsonb not null default '{}'::jsonb,
  origem_id uuid references public.social_assets(id) on delete set null,
  created_at timestamptz not null default now()
);
create index social_assets_ws_idx on public.social_assets(workspace_id, created_at desc);

-- ── Posts (arte final = spec de camadas + PNGs renderizados) ──
create table public.social_posts (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.social_workspaces(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  formato text not null default 'feed'
    check (formato in ('feed','portrait','story','carousel','reels_cover')),
  tipo text not null default 'avulsa'
    check (tipo in ('amostra','avulsa','planejado')),
  objetivo text check (char_length(objetivo) <= 300),
  conceito text check (char_length(conceito) <= 600),
  spec jsonb not null default '{}'::jsonb,
  images jsonb not null default '[]'::jsonb,
  caption text check (char_length(caption) <= 4000),
  hashtags text check (char_length(hashtags) <= 1000),
  roteiro text check (char_length(roteiro) <= 3000),
  direcao text check (char_length(direcao) <= 2000),
  qualidade numeric(4,2) check (qualidade is null or qualidade between 0 and 10),
  status text not null default 'gerado'
    check (status in ('rascunho','gerado','revisao','aprovado','exportado','publicado')),
  data_planejada date,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index social_posts_ws_idx on public.social_posts(workspace_id, created_at desc);

-- ── Planejamentos semanais/mensais ───────────────────────────
create table public.social_plans (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.social_workspaces(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  periodo_inicio date not null,
  semanas integer not null default 1 check (semanas between 1 and 6),
  posts_por_semana integer not null default 4 check (posts_por_semana between 1 and 10),
  config jsonb not null default '{}'::jsonb,
  status text not null default 'ativo' check (status in ('ativo','arquivado')),
  created_at timestamptz not null default now()
);
create index social_plans_ws_idx on public.social_plans(workspace_id, created_at desc);

create table public.social_plan_items (
  id uuid primary key default gen_random_uuid(),
  -- null em itens manuais (criados direto no calendário, sem job de plano)
  plan_id uuid references public.social_plans(id) on delete cascade,
  workspace_id uuid not null references public.social_workspaces(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  data date,
  tema text check (char_length(tema) <= 300),
  pilar text check (char_length(pilar) <= 120),
  objetivo text check (char_length(objetivo) <= 300),
  formato text not null default 'feed'
    check (formato in ('feed','portrait','story','carousel','reels_cover')),
  conceito text check (char_length(conceito) <= 800),
  copy jsonb not null default '{}'::jsonb,
  caption text check (char_length(caption) <= 4000),
  hashtags text check (char_length(hashtags) <= 1000),
  roteiro text check (char_length(roteiro) <= 3000),
  direcao_arte text check (char_length(direcao_arte) <= 2000),
  status text not null default 'planejado'
    check (status in ('ideia','planejado','producao','arte_gerada','revisao',
                      'aprovado','exportado','publicado')),
  post_id uuid references public.social_posts(id) on delete set null,
  ordem integer not null default 0,
  created_at timestamptz not null default now()
);
create index social_plan_items_plan_idx on public.social_plan_items(plan_id, ordem);
create index social_plan_items_ws_idx on public.social_plan_items(workspace_id, data);

-- ── Jobs assíncronos de geração ──────────────────────────────
create table public.social_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  workspace_id uuid references public.social_workspaces(id) on delete cascade,
  tipo text not null check (tipo in ('analyze','brandkit','posts','plan','arte')),
  status text not null default 'running' check (status in ('running','done','error')),
  input jsonb not null default '{}'::jsonb,
  result jsonb,
  progresso integer not null default 0 check (progresso between 0 and 100),
  etapa text check (char_length(etapa) <= 200),
  eventos jsonb not null default '[]'::jsonb,
  erro text,
  modelo text check (char_length(modelo) <= 160),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index social_jobs_user_idx on public.social_jobs(user_id, created_at desc);
create index social_jobs_ws_idx on public.social_jobs(workspace_id, created_at desc);

-- ── RLS ──────────────────────────────────────────────────────
alter table public.social_workspaces enable row level security;
alter table public.social_diagnostics enable row level security;
alter table public.brand_kits enable row level security;
alter table public.social_assets enable row level security;
alter table public.social_posts enable row level security;
alter table public.social_plans enable row level security;
alter table public.social_plan_items enable row level security;
alter table public.social_jobs enable row level security;

revoke all on public.social_workspaces, public.social_diagnostics,
  public.brand_kits, public.social_assets, public.social_posts,
  public.social_plans, public.social_plan_items, public.social_jobs
  from anon, authenticated;

grant select, insert, update, delete on public.social_workspaces to authenticated;
grant select, insert, update, delete on public.social_diagnostics to authenticated;
grant select, insert, update, delete on public.brand_kits to authenticated;
grant select, insert, update, delete on public.social_assets to authenticated;
grant select, insert, update, delete on public.social_posts to authenticated;
grant select, insert, update, delete on public.social_plans to authenticated;
grant select, insert, update, delete on public.social_plan_items to authenticated;
grant select on public.social_jobs to authenticated;
grant all on public.social_workspaces, public.social_diagnostics,
  public.brand_kits, public.social_assets, public.social_posts,
  public.social_plans, public.social_plan_items, public.social_jobs
  to service_role;

create policy social_workspaces_owner on public.social_workspaces for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy social_diagnostics_owner on public.social_diagnostics for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy brand_kits_owner on public.brand_kits for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy social_assets_owner on public.social_assets for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy social_posts_owner on public.social_posts for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy social_plans_owner on public.social_plans for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy social_plan_items_owner on public.social_plan_items for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy social_jobs_owner_read on public.social_jobs for select to authenticated
  using (user_id = (select auth.uid()));

create trigger social_workspaces_updated before update on public.social_workspaces
  for each row execute function public.set_updated_at();
create trigger social_posts_updated before update on public.social_posts
  for each row execute function public.set_updated_at();
create trigger social_jobs_updated before update on public.social_jobs
  for each row execute function public.set_updated_at();

-- ── Feed de progresso também cobre social_jobs ───────────────
create or replace function report_job_event(
  p_table text,
  p_id uuid,
  p_pct integer,
  p_etapa text
) returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_pct is null or p_etapa is null or length(p_etapa) > 200 or length(p_etapa) = 0 then
    return;
  end if;
  if p_table = 'social_jobs' then
    update social_jobs set
      progresso = greatest(0, least(100, p_pct)),
      etapa = p_etapa,
      eventos = case
        when jsonb_array_length(coalesce(eventos, '[]'::jsonb)) < 80
          then coalesce(eventos, '[]'::jsonb) || jsonb_build_object(
            'p', p_pct, 'etapa', p_etapa,
            'at', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'))
        else eventos
      end,
      updated_at = now()
    where id = p_id and status = 'running';
  elsif p_table = 'ai_jobs' then
    update ai_jobs set
      progresso = greatest(0, least(100, p_pct)),
      etapa = p_etapa,
      eventos = case
        when jsonb_array_length(coalesce(eventos, '[]'::jsonb)) < 80
          then coalesce(eventos, '[]'::jsonb) || jsonb_build_object(
            'p', p_pct, 'etapa', p_etapa,
            'at', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'))
        else eventos
      end,
      updated_at = now()
    where id = p_id and status = 'running';
  elsif p_table = 'studio_projects' then
    update studio_projects set
      progresso = greatest(0, least(100, p_pct)),
      etapa = p_etapa,
      eventos = case
        when jsonb_array_length(coalesce(eventos, '[]'::jsonb)) < 80
          then coalesce(eventos, '[]'::jsonb) || jsonb_build_object(
            'p', p_pct, 'etapa', p_etapa,
            'at', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'))
        else eventos
      end,
      updated_at = now()
    where id = p_id and status = 'running';
  end if;
end;
$$;

revoke all on function report_job_event(text, uuid, integer, text) from public, anon, authenticated;
grant execute on function report_job_event(text, uuid, integer, text) to service_role;

commit;
