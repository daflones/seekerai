-- Índices para consultas que faziam varredura completa em leads (43 MB):
-- * /site/<slug> inexistente (robôs, sites removidos) procurava o slug legado
--   em dados->>'siteSlug' lendo a tabela inteira (~1,1 s por acesso).
-- * Demo da landing ordena os leads mais recentes da base toda (~2 s).
-- Em produção foram criados com CONCURRENTLY; aqui o IF NOT EXISTS mantém
-- a migration idempotente.
create index if not exists leads_site_slug_idx on public.leads ((dados->>'siteSlug'));
create index if not exists leads_created_idx on public.leads (created_at desc);
