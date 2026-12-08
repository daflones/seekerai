-- Expiração de assinaturas com período pago encerrado.
--
-- Nada virava o status quando current_period_end passava: provedores sem
-- webhook de fim de ciclo (PIX avulso MercosulPay, Checkout Pro do
-- Mercado Pago) deixavam a linha "active" pra sempre — e os gates de
-- acesso só olhavam o status. "past_due" (não "canceled") mantém a linha
-- viva pro confirm_plan_payment reativar na próxima compra e pro /planos
-- mostrar o plano atual + data de fim.

-- Backfill: expira tudo que já passou do fim do período (MercosulPay é o
-- grosso, mas a regra vale pra qualquer provider — inclusive cortesias
-- admin com prazo e assinaturas Stripe órfãs de webhook).
update public.subscriptions
  set status = 'past_due'
  where status = 'active'
    and current_period_end is not null
    and current_period_end < now();

-- Varredura contínua: a cada 15min repete o mesmo flip via rota do app
-- (autenticada pelo internal_kv, como os outros crons).
select cron.unschedule(jobid) from cron.job where jobname = 'seekerai-expire-subscriptions';
select cron.schedule(
  'seekerai-expire-subscriptions', '*/15 * * * *',
  $job$
    select net.http_get(
      url := 'https://seekerai.digital/api/cron/expire-subscriptions',
      headers := jsonb_build_object(
        'x-internal-key',
        (select value from public.internal_kv where key = 'cron_auth')
      ),
      timeout_milliseconds := 60000
    )
  $job$
);
