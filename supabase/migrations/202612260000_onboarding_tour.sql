begin;

-- Tour guiado do onboarding: etapas configuráveis no admin, progresso
-- por usuário×versão e config via app_settings. A recompensa sai pelo
-- credit ledger (apply_credit_delta, ref idempotente) — nunca do client.

create table if not exists public.onboarding_steps (
  id bigint generated always as identity primary key,
  ordem integer not null,
  chave text not null,
  titulo text not null,
  texto text not null,
  rota text,
  seletor text,
  audio_url text,
  narracao_texto text,
  ativo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.onboarding_steps enable row level security;
-- Usuários só leem as etapas ativas; escrita é service role (admin API).
create policy onboarding_steps_read on public.onboarding_steps
  for select to authenticated using (true);

create table if not exists public.onboarding_progress (
  user_id uuid not null references auth.users(id) on delete cascade,
  versao text not null,
  status text not null check (status in ('convidado','iniciado','concluido','recusado','abandonado')),
  etapa integer not null default 0,
  bonus_creditos integer not null default 0,
  atualizado_em timestamptz not null default now(),
  primary key (user_id, versao)
);
alter table public.onboarding_progress enable row level security;
create policy onboarding_progress_own on public.onboarding_progress
  for select to authenticated using (auth.uid() = user_id);
-- INSERT/UPDATE também via API com session do próprio usuário.
create policy onboarding_progress_write on public.onboarding_progress
  for insert to authenticated with check (auth.uid() = user_id);
create policy onboarding_progress_upd on public.onboarding_progress
  for update to authenticated using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Bucket privado pros áudios gerados (voz ElevenLabs) — cache por usuário.
insert into storage.buckets (id, name, public)
values ('onboarding-audio', 'onboarding-audio', false)
on conflict (id) do nothing;
create policy onboarding_audio_own on storage.objects
  for select to authenticated
  using (bucket_id = 'onboarding-audio' and (storage.foldername(name))[1] = auth.uid()::text);

-- Config do tour (tudo editável no admin).
insert into public.app_settings (key, value) values
  ('onb_enabled', 'true'::jsonb),
  ('onb_narration', 'true'::jsonb),
  ('onb_version', '"v1"'::jsonb),
  ('onb_bonus_credits', '5'::jsonb)
on conflict (key) do nothing;

-- Etapas iniciais — apontam pra elementos reais (data-onboarding) das
-- páginas. O admin edita texto/áudio/rota sem deploy.
insert into public.onboarding_steps (ordem, chave, titulo, texto, rota, seletor, ativo) values
  (1, 'busca', 'Seu radar de oportunidades',
   'Defina o que você vende, o nicho ideal e a cidade. O radar varre estabelecimentos reais da região em segundos — e seus créditos de boas-vindas já cobrem a primeira busca.',
   '/app/buscar', '[data-onboarding="busca"]', true),
  (2, 'oportunidades', 'A IA enxerga oportunidade',
   'Cada resultado é analisado pela IA: quem não tem site, quem tem site desatualizado, Instagram parado ou presença fraca no Google. Quanto mais sinais, maior a chance de fechar — salve o lead com um toque.',
   '/app/buscar', '[data-onboarding="busca-resultados"]', true),
  (3, 'pipeline', 'Seu CRM de leads',
   'Todo lead salvo entra no seu funil: dados do estabelecimento, contatos e a trilha do primeiro contato ao fechado. É daqui que você acompanha cada negociação.',
   '/app/leads', '[data-onboarding="pipeline"] .crm-ticket, [data-onboarding="pipeline"]', true),
  (4, 'arsenal', 'A IA monta seu arsenal',
   'Abra um lead e a IA analisa o perfil do negócio pra montar tudo em sequência: Brand Kit com cores e tipografia, site de demonstração e a mensagem de abordagem pronta pro WhatsApp.',
   '/app/leads', '[data-onboarding="lead-acoes"]', true),
  -- Desativada: o tour dedicado mostra créditos dentro da própria página.
  (5, 'creditos', 'Créditos: seu combustível',
   'Buscar e gerar consomem créditos — o saldo fica sempre visível aqui. Quando acabar, compre pacotes avulsos sem mensalidade ou assine um plano e receba de volta todo mês.',
   null, '[data-onboarding="creditos"]', false)
on conflict do nothing;

commit;
