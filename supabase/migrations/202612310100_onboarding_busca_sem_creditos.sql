-- Onboarding: o crédito de boas-vindas deixa de ser citado. Ele agora é
-- exatamente o custo de uma busca (regra "search" de credit_action_rules,
-- lida pela API do tour), só pra primeira busca do tour rodar.
update public.onboarding_steps
   set texto = 'Defina o que você vende, o nicho ideal e a cidade. O radar varre estabelecimentos reais da região em segundos.'
 where chave = 'busca';
