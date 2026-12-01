-- Reference Intelligence: vereditos de classificação das fotos do
-- Instagram (cache permanente por URL espelhada) — evita re-cobrar
-- visão a cada geração.
alter table public.ig_cache
  add column if not exists refs jsonb not null default '{}'::jsonb;
