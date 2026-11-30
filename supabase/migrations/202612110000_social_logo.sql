-- Brand Logo Discovery: finalidade 'logo' marca o arquivo real da marca
-- extraído automaticamente (perfil/posts do IG, site). O pipeline trata
-- 'logo' como referência protegida (nunca modificada por IA).
alter table public.social_assets
  drop constraint if exists social_assets_finalidade_check;

alter table public.social_assets
  add constraint social_assets_finalidade_check
  check (finalidade in ('elemento','referencia','composicao','iluminacao',
                        'identidade','produto','decidir','logo'));
