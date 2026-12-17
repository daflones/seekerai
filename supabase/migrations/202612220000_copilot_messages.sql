begin;

-- Histórico do Copiloto — NÃO usa support_tickets: conversas do
-- assistente não são chamados de suporte e não podem poluir a fila
-- do admin. Só um ticket real nasce quando o usuário pede ajuda
-- humana (ação "abrir_chamado").
create table if not exists public.copilot_messages (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  attachments jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists copilot_messages_user_idx
  on public.copilot_messages (user_id, created_at desc);

alter table public.copilot_messages enable row level security;

create policy copilot_messages_select_own on public.copilot_messages
  for select to authenticated using (auth.uid() = user_id);

create policy copilot_messages_insert_own on public.copilot_messages
  for insert to authenticated with check (auth.uid() = user_id);

commit;
