-- Onboarding: o crédito de boas-vindas é 5 (substitui os 25 de
-- 202612310000) e deixa de ser citado na tela e nos textos.
insert into public.app_settings (key, value) values ('onb_bonus_credits', '5'::jsonb)
on conflict (key) do update set value = excluded.value;

update public.onboarding_steps
   set texto = 'Defina o que você vende, o nicho ideal e a cidade. O radar varre estabelecimentos reais da região em segundos.'
 where chave = 'busca';
