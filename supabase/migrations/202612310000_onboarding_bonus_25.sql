-- Onboarding redesenhado (dez/2026):
-- 1) créditos de boas-vindas do tour: 5 (decisão final, sem anúncio);
-- 2) a etapa "arsenal" deixa de falar em "site de demonstração": o site
--    que a IA entrega é site PRONTO, no ar em segundos.
insert into public.app_settings (key, value) values ('onb_bonus_credits', '5'::jsonb)
on conflict (key) do update set value = excluded.value;

update public.onboarding_steps
set texto = 'Abra um lead e a IA lê o perfil do negócio e monta tudo em sequência: Brand Kit com cores e fontes, posts, um site completo no ar em segundos e a mensagem de abordagem pro WhatsApp.',
    narracao_texto = 'Agora olha isso. Abrindo um lead, a inteligência artificial monta o seu arsenal: o Brand Kit com as cores e as fontes do negócio, os posts e um site completo. E não é demonstração, não: é site pronto, no ar em segundos, com agendamento pelo WhatsApp. Ela ainda escreve a mensagem de abordagem. Você chega no cliente com o trabalho feito.',
    audio_url = null
where chave = 'arsenal';
