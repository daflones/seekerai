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
  ('onb_bonus_credits', '15'::jsonb)
on conflict (key) do nothing;

-- Etapas iniciais — apontam pra elementos reais (data-onboarding) das
-- páginas. O admin edita texto/áudio/rota sem deploy.
insert into public.onboarding_steps (ordem, chave, titulo, texto, rota, seletor) values
  (1, 'busca', 'Encontre oportunidades',
   'Aqui você escolhe o nicho, o serviço que oferece e a cidade — o radar varre a região e lista estabelecimentos reais. Uma busca vale poucos créditos e seus créditos de boas-vindas já cobrem a primeira.',
   '/app/buscar', '[data-onboarding="busca"]'),
  (2, 'oportunidades', 'Sinais de oportunidade',
   'Cada resultado mostra o sinal do negócio: quem não tem site, quem tem site antigo, Instagram fraco. Salve os melhores como leads — eles viram seu funil.',
   '/app/buscar', '[data-onboarding="busca-resultados"]'),
  (3, 'pipeline', 'Seu CRM de leads',
   'Todo lead salvo cai aqui: dados do estabelecimento, contatos e o pipeline do contato ao fechado. É daqui que você acompanha cada negociação.',
   '/app/leads', '[data-onboarding="pipeline"]'),
  (4, 'arsenal', 'Site, identidade e mensagem',
   'Dentro do lead o Seeker monta o arsenal: Brand Kit com cores e tipografia, um site de demonstração gerado por IA e a mensagem de abordagem pronta pra WhatsApp — nessa ordem.',
   '/app/leads', '[data-onboarding="lead-acoes"]'),
  (5, 'creditos', 'Créditos: seu combustível',
   'Ações consomem créditos — o saldo fica sempre visível aqui. Quando acabar, você compra pacotes avulsos sem mensalidade, ou assina um plano e recebe todo mês.',
   null, '[data-onboarding="creditos"]')
on conflict do nothing;

commit;
