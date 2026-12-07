-- SeekerAi — quiz de PRÉ-cadastro (/comecar): dores, como o SeekerAi
-- ajuda e o que a pessoa espera alcançar — respondido antes da conta
-- existir e gravado junto ao profile no signup.
alter table public.profiles
  add column signup_quiz jsonb not null default '{}'::jsonb,
  add column signup_quiz_em timestamptz;

comment on column public.profiles.signup_quiz is
  'Respostas do quiz pré-cadastro: idade, dor, ajuda, objetivo (chaves estáveis, rótulos no admin/onboarding).';
