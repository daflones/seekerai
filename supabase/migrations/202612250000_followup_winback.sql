begin;

-- Registro de follow-ups automáticos já disparados (idempotência:
-- um usuário não recebe a mesma regra duas vezes).
create table if not exists public.followup_log (
  user_id uuid not null references auth.users(id) on delete cascade,
  regra text not null,
  enviado_em timestamptz not null default now(),
  primary key (user_id, regra)
);
alter table public.followup_log enable row level security;
-- Sem policies: só service role lê/escreve (cron do app).

-- Segmento novo pra regra automática (o CHECK da tabela lista os
-- valores válidos — winback_15min entra na lista).
alter table public.notification_templates
  drop constraint if exists notification_templates_segmento_check;
alter table public.notification_templates
  add constraint notification_templates_segmento_check
  check (segmento = any (array[
    'todos','winback_15min','inativos_7d','inativos_15d','inativos_30d',
    'sem_assinatura','sem_sites'
  ]));

-- Template automático: cadastrou e não comprou plano → 15min depois
-- chega a notificação (push + sino) levando direto pro /app/planos.
-- O texto é editável no admin (/admin/followup) — o % do desconto
-- acompanha a mensagem configurada aqui.
insert into public.notification_templates
  (titulo, corpo, imagem_url, link_url, segmento, tipo, ativo)
values (
  'Um desconto especial espera por você',
  'Você acabou de chegar — 25% OFF no primeiro plano, só hoje. Ativa antes que expire.',
  null,
  '/app/planos',
  'winback_15min',
  'promo',
  true
)
on conflict do nothing;

-- Cron de 5min — janela apertada pro "15 minutos depois" ser preciso.
select cron.unschedule(jobid) from cron.job where jobname = 'seekerai-followup-winback';
select cron.schedule(
  'seekerai-followup-winback', '*/5 * * * *',
  $job$
    select net.http_get(
      url := 'https://seekerai.digital/api/cron/followups',
      headers := jsonb_build_object(
        'x-internal-key',
        (select value from public.internal_kv where key = 'cron_auth')
      ),
      timeout_milliseconds := 60000
    )
  $job$
);

commit;
