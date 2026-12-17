begin;

-- Push subscriptions (Web Push / VAPID) — um endpoint por instalação
-- de navegador/app do usuário. RLS: o usuário só vê e grava as suas.
create table if not exists public.push_subscriptions (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now()
);

create index if not exists push_subscriptions_user_idx
  on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;

create policy push_subscriptions_select_own on public.push_subscriptions
  for select to authenticated using (auth.uid() = user_id);

create policy push_subscriptions_insert_own on public.push_subscriptions
  for insert to authenticated with check (auth.uid() = user_id);

create policy push_subscriptions_delete_own on public.push_subscriptions
  for delete to authenticated using (auth.uid() = user_id);

-- Templates de notificação — pré-mensagens que o admin edita, pré-
-- -visualiza e dispara pra um segmento (todos, inativos, sem plano…).
-- Só admin lê/escreve (via service role; sem policy pública).
create table if not exists public.notification_templates (
  id bigint generated always as identity primary key,
  titulo text not null,
  corpo text not null,
  imagem_url text,
  link_url text not null default '/app',
  segmento text not null default 'todos'
    check (segmento in ('todos','inativos_7d','inativos_15d','inativos_30d','sem_assinatura','sem_sites')),
  tipo text not null default 'promo' check (tipo in ('promo','followup','info')),
  ativo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.notification_templates enable row level security;

-- Sem policies para authenticated: acesso total só via service role
-- (rotas /api/admin/*). Usuário comum não lê templates.

insert into public.notification_templates (titulo, corpo, link_url, segmento, tipo) values
  ('Oferta relâmpago', 'Só hoje: pacote de créditos com desconto pra você acelerar a prospecção. Abre o app e aproveita.', '/app/planos', 'todos', 'promo'),
  ('Volta pro radar', 'Faz uma semana que você não passa por aqui. Tem lead novo esperando na sua região.', '/app/buscar', 'inativos_7d', 'followup'),
  ('Sentimos sua falta', 'Duas semanas fora — seu funil de leads parou de crescer. Uma busca leva menos de 1 minuto.', '/app/buscar', 'inativos_15d', 'followup'),
  ('Última chamada', 'Seus créditos não expiram, mas os concorrentes não esperam. Volta e fecha a próxima proposta.', '/app', 'inativos_30d', 'followup'),
  ('Seu primeiro site grátis', 'Você ainda não publicou nenhum site. A IA monta a prévia do primeiro em minutos — testa sem compromisso.', '/app/leads', 'sem_sites', 'followup'),
  ('Desconto no plano', 'Condição especial pra você assinar: créditos em dobro no primeiro mês. Válido por tempo limitado.', '/app/planos', 'sem_assinatura', 'promo')
on conflict do nothing;

commit;
