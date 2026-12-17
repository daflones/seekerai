begin;

-- Contratos de prestação de serviços: o usuário vende serviços (site,
-- posts, brand kit…) para o estabelecimento do lead. O contrato é
-- gerado com os dados do prestador (perfil) e do contratante
-- (estabelecimento — CNPJ resolvido por busca ou informado manual).

alter table public.profiles
  add column if not exists documento text,
  add column if not exists razao_social text,
  add column if not exists servicos jsonb not null default '[]'::jsonb;

create table if not exists public.contratos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  lead_id uuid references public.leads(id) on delete set null,
  numero text not null,
  modelo text not null check (modelo in ('avulso','recorrente')),
  contratada jsonb not null,          -- {nome, razao_social, documento}
  contratante jsonb not null,         -- {nome, documento, endereco, cidade, uf}
  itens jsonb not null,               -- [{nome, descricao, valor, qtd}]
  valor_total numeric(12,2) not null,
  moeda text not null default 'BRL',
  recorrencia_meses integer,          -- só p/ modelo recorrente
  dia_vencimento integer,             -- só p/ modelo recorrente
  inicio date not null,
  fim date,                           -- vigência calculada ou informada
  foro text,
  observacoes text,
  status text not null default 'rascunho' check (status in ('rascunho','assinado','cancelado')),
  assinatura_nome text,
  assinatura_img text,                -- dataURL png do traço da assinatura
  assinatura_em timestamptz,
  share_token text not null unique default replace(gen_random_uuid()::text, '-', ''),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.contratos enable row level security;

-- Dono vê/edita só os próprios contratos. Leitura pública pelo
-- share_token sai pela API com service role (página /contrato/[token]).
create policy contratos_read on public.contratos
  for select to authenticated using (auth.uid() = user_id);
create policy contratos_insert on public.contratos
  for insert to authenticated with check (auth.uid() = user_id);
create policy contratos_update on public.contratos
  for update to authenticated using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
create policy contratos_delete on public.contratos
  for delete to authenticated using (auth.uid() = user_id);

create index if not exists contratos_user_idx on public.contratos (user_id, created_at desc);
create index if not exists contratos_share_idx on public.contratos (share_token);

commit;
