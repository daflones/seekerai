begin;

-- Duas assinaturas no contrato: a do prestador (assinatura_*) e a da
-- contratante/estabelecimento (contratante_assinatura_*). Quando as
-- duas existem o contrato entra "em vigor".
alter table public.contratos
  add column if not exists contratante_assinatura_nome text,
  add column if not exists contratante_assinatura_img text,
  add column if not exists contratante_assinatura_em timestamptz;

alter table public.contratos drop constraint if exists contratos_status_check;
alter table public.contratos
  add constraint contratos_status_check
  check (status in ('rascunho','assinado','vigente','cancelado'));

commit;
