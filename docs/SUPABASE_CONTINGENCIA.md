# Contingência Supabase: dezembro de 2026

Principal: `ruisoxcbuiuktffsqcro`. Temporário: `enhnlektomuoumozjsfp`.
Usar **um projeto gravável por vez**. Não tentar uma cobrança, cadastro ou geração
no segundo projeto após timeout do primeiro: a operação pode ter sido efetivada.
O dia 16 é um ponto de revisão, não um gatilho de retorno.

## Bloqueio no destino proposto (inspeção de 14/12)

`enhnlektomuoumozjsfp` não é um projeto vazio. Em consultas somente leitura,
foram encontradas 21 tabelas `lk_*`, com 5 pedidos, 1.195 eventos de pagamento,
um administrador e 12 objetos em três buckets de Storage. As tabelas públicas
não colidem por nome com as tabelas do dump, mas a instância de Auth é a mesma
para os aplicativos dentro deste projeto.

O único usuário de destino tem um e-mail também presente no backup, mas UUID
diferente (comparação sem registrar e-mail, UUID ou hash individual). Há um
trigger `lk_auth_profile` na tabela `auth.users`. Não carregar o dump nesse
destino, sobrescrever identidades nem desativar o trigger para forçar a carga.
Usar projeto temporário dedicado ou, se esse destino for obrigatório, elaborar
um plano separado de coexistência, autorização, isolamento e mapeamento de
identidades com o responsável pelo outro aplicativo.

**Atualização operacional:** o titular autorizou desativar o aplicativo anterior,
sem cópia, e reutilizar o destino. No temporário foram desativados e conferidos
`lovekoala-reconcile` (1) e `lovekoala-freeze-expired` (5); a Edge Function
`lovekoala-api` foi removida e sua ausência confirmada. O Google Auth está
habilitado, mas `site_url` ainda não é `https://seekerai.digital`; revisar também
a allowlist de redirects e testar login antes da virada. O PAT exposto continuava
válido na desativação — foi usado mesmo assim por decisão do titular.

**Wipe executado em 14/12** (via `scripts/contingencia-restore.py`, psycopg +
Session Pooler `aws-1-us-west-2`, TLS verify-full com CA local): 3 triggers lk
(incl. `lk_auth_profile` em `auth.users`), 44 funções `lk_*`, 21 tabelas `lk_*`,
1 usuário Auth (UUID divergente do dump para mesmo e-mail), 3 buckets +
12 objetos via Storage API, 21 linhas de `supabase_migrations.schema_migrations`.
Restos tolerados: 1 linha inativa em `cron.job` (sem permissão de delete via
pooler) e 1 segredo no Vault (não tocado). Destino conferido zerado.

**Restore CONCLUÍDO e verificado em 14/12** (`filter` → `resume` → `load`,
`scripts/contingencia-restore.py`). O dump foi filtrado para a seção
`\connect postgres` (2627 statements, sem roles, `\connect`, `cron.job`,
`vault.*`, `auth.sessions`, `refresh_tokens`, `instances` nem `*_migrations`
gerenciados). A carga caiu 3x por instabilidade de rede/pooler durante COPYs
grandes; a retomada é idempotente por contagem (COPY é atômico) e foi repetida
até fechar. `public.search_jobs` (285MB de logs) **não foi restaurado** a pedido
do titular e a tabela ficou truncada — `search_runs`, `demo_searches` e demais
históricos foram preservados. Tabelas de outros apps do mesmo projeto
(`precifica.*`, `ddtal_*`, `fsociety_*`, `art_lab_*`, `ig_cache`) e 25 funções
`ddtal_*`/`fsociety_*` foram dropadas após a carga.

Verificação final: users 9.518, identities 9.587, profiles/wallets 9.505,
payments 3.942, ledger 26.733, webhooks 4.090, subscriptions 991
(408/567/16), leads 20.458, sites 661, storage.objects 8.002, buckets 9,
schema_migrations 84, planos 2997/4997/8997 — todos OK. Estrutura conferida:
59→42 tabelas public c/ PK, 81 FKs, 131 índices, 69 policies, RLS ativo,
grants anon/authenticated/service_role (427 cada), trigger
`on_auth_user_created` em `auth.users`. Única perda conhecida:
`auth.mfa_amr_claims` (FK para sessions não restauradas — esperado).

**Pendente antes da virada:** `site_url` → `https://seekerai.digital`, allowlist
de redirects, deploy das Edge Functions + segredos no novo ref, envs do
web/gen-service, endpoint Stripe temporário, smoke tests de login/cadastro/
checkout, crons do SeekerAI inativos até a promoção.

## Base recuperada em 14/12 (inventário local, sem restauração)

`db_cluster-14-12-2026@10-02-20.backup.gz`: SHA-256
`2b803712b6b3300f6d5e4971da6103791eda08d1643cc0a01ee105f4e7fb9d2c`.
Gzip lido até o fim; dump SQL de cluster PostgreSQL 17.11, não arquivo custom
de `pg_restore`. Não guardar cópia no Git. É uma fotografia: os totais abaixo
servem para conferir a carga **antes** de receber novos clientes.

| Controle | Base do dump |
| --- | ---: |
| Auth users / perfis / carteiras | 9.518 / 9.505 / 9.505 |
| Identidades Google / e-mail | 8.212 / 1.375 |
| Pagamentos / eventos de webhook / lançamentos de créditos | 3.942 / 4.090 / 26.733 |
| Assinaturas active / past_due / canceled | 408 / 567 / 16 |
| Leads / sites / objetos de Storage (metadados) | 20.458 / 661 / 8.002 |

Preservar UUIDs, identidades e hashes, sem copiar sessões/tokens. Há **13**
usuários Auth sem perfil no próprio dump; investigar, não conceder plano,
bônus ou acesso administrativo como correção automática. Cada perfil no dump
tem usuário e carteira. `plans.preco_centavos`: essencial 2997, pro 4997,
king 8997 (ativos); grátis inativo. Preservar o catálogo em vez de aplicar
preços do seed. Existem 84 versões da aplicação registradas, todas presentes
no checkout; a única versão local posterior ao histórico do dump é `202612210000`.

Não enviar o SQL bruto ao endpoint SQL ou ao `psql` do projeto novo: contém
17 criações de roles, 2 `\connect`, outros aplicativos, 4 jobs de cron e
material de sessão. O ensaio deve isolar schemas gerenciados dos dados que
precisam ser transferidos; não acionar webhooks, bônus, e-mails nem agendadores
durante a importação. Preservar os papéis do aplicativo (RLS), **não** substituir
as credenciais de infraestrutura do destino. Configurar OAuth Google no novo
projeto e autorizar seu callback no provedor antes do teste de login. O SQL não
contém os bytes dos arquivos do Storage.

Guardar esta base e um snapshot pós-restauração verificado do temporário. No
retorno, **não** reimportar os 9.518 usuários nem somar os saldos desta base ao
principal. Comparar três estados (base, temporário, principal), incluindo
atualizações e exclusões de registros preexistentes, não só inserts desde o
corte. Divergências entre os dois projetos devem ir para revisão.

## Antes de abrir o temporário

1. Revogar o token de administração e a secret key expostos. Considerar os demais
   projetos acessíveis por esse token na revisão de logs. Disponibilizar as
   substituições no gerenciador de segredos, não em chat, Git ou build público.
2. Verificar se existe backup recuperável anterior à suspensão. Na ausência de
   identidade e histórico restaurados, oferecer cadastro/login **somente na
   base temporária**, informar os usuários antigos e não prometer acesso aos
   planos, senhas, créditos ou arquivos antigos. Não simular saldo ou assinatura.
3. Em checkout isolado da revisão que será implantada, rodar
   `node scripts/inspect-temporary-supabase.mjs --inspect` com token rotacionado.
   Abortar se houver tabelas, versões divergentes ou contas inesperadas.
   Não mudar o projeto linkado no diretório usado para a produção original.
4. Após autorização explícita: vincular **só o checkout isolado** ao ref temporário;
   fazer `supabase db push --remote --dry-run`, revisar versões e dados iniciais e
   só então aplicar. Revisar `pg_cron`/`pg_net`: há migrations que agendam a URL
   de produção `seekerai.digital`. Manter jobs temporários inativos durante homologação.
   Não usar `db reset`. Conferir RLS, buckets, políticas, catálogo de serviços,
   pacotes, preços, moedas, descontos e regras de créditos aprovados; migrations e
   `seed.sql` não são uma cópia da configuração comercial em produção.
5. Configurar Auth (URLs, confirmação de e-mail, SMTP, Turnstile e OAuth,
   inclusive callback no provedor). Não usar modo dev com o banco de clientes.
   Implantar as Edge Functions com destino explícito ao novo ref e provisionar
   segredos individuais. Não sincronizar cegamente `.env.local` do principal:
   por exemplo, o segredo de assinatura Stripe pertence ao endpoint específico.
6. Web Next: definir `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   **no build e no runtime**, `SUPABASE_SECRET_KEY` só no servidor. O JWKS é derivado
   da URL no código atual. Atualizar `SUPABASE_PROJECT_REF` onde utilizado.
   Gen-service: `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`.
   Não deixar aliases anon/service_role apontando ao outro projeto. Não publicar
   PAT no browser. Fazer rebuild e testar inicialmente em origem de homologação.
7. Criar endpoint Stripe temporário com seu signing secret. Manter registro do
   destino original e das entregas desde o início da suspensão. Eventos de
   assinaturas antigas podem chegar ao projeto temporário e não encontrar
   `provider_subscription_id`; um HTTP 200 não significa que o saldo foi aplicado.
   Não migrar cliente antigo para outra assinatura nem cobrar novamente para
   resolver isso. Usar modo teste até provar o caminho completo.
8. Aceite: conta de QA nova, confirmação/login/logout/reset, cookies do novo
   projeto, carteira e bônus únicos; checkout cartão e PIX em modo teste,
   confirmação assíncrona, replay do evento sem recreditar, geração, upload e
   leitura isolada por usuário. Registrar UTC do corte, SHA do deploy e snapshots
   criptografados. Só promover web, workers, rotas e webhooks em conjunto depois
   da validação e autorização. Verificar restauração dos backups antes da virada.

## Volta ao principal

1. Ensaiar em **cópias isoladas**. Inventariar `auth`, todas as tabelas públicas,
   chaves estrangeiras, buckets e objetos efetivamente usados no intervalo, filas,
   provedores e eventos pendentes. Backup dos **dois** projetos antes do merge.
2. Gerar e revisar mapas de IDs. Conservar UUIDs de usuários novos quando livres;
   colisões de e-mail, telefone ou identidade OAuth exigem resolução verificada
   antes de associar dados financeiros. Não tratar e-mail coincidente como prova
   de titularidade. Migrar usuários/identidades por procedimento suportado pelo
   Supabase, com estratégia de recuperação de senha se necessário; não migrar
   sessões/refresh tokens. Prever novo login. Testar triggers de criação de perfil
   e bônus para não duplicar carteiras ou créditos.
3. Mapear `plans` por slug e demais catálogos por chave de negócio; UUIDs de
   seeds podem divergir. Migrar perfis, consentimentos, pagamentos, assinaturas,
   operações e ledger, leads, sites, outputs e demais dependências na ordem das
   FKs. Transferir bytes dos buckets além dos metadados e remapear URLs assinadas
   ou absolutas com o ref antigo. Não importar cron, segredos, chaves ou settings
   do projeto temporário por cima dos do principal.
4. Conciliar com Stripe por `(provider, provider_ref)`, assinatura por ID externo
   e webhooks por `(provider, event_id)`. Comparar totais por moeda/status, saldos
   individuais com ledger e concessões por ciclo. Preservar valores pagos,
   datas, cancelamentos e estornos. Rever conflitos de assinatura ativa, pendências
   PIX e renovações do principal ocorridas durante a suspensão. Não reproduzir
   cegamente webhooks: alguns handlers têm efeitos fora do banco.
5. Janela final: bloquear novas gravações/checkouts nos apps e workers, drenar
   filas, registrar watermark UTC e preservar os eventos Stripe em trânsito para
   reconciliação. Aplicar somente o delta ensaiado. Exigir zero órfãos/conflitos
   não resolvidos, contagens reconciliadas e testes de acesso, créditos e pagamento.
   Se falhar, reabrir apenas o temporário após verificar que não houve novas
   gravações de produção no principal. Não sobrescrever o banco inteiro.
6. Após aceite, trocar web/workers e webhooks, reativar apenas o cron do projeto
   correto, auditar entregas atrasadas e manter o temporário preservado sem novas
   escritas até a conferência final. A importação precisa ser construída e validada
   contra os dois schemas e conflitos reais; este roteiro não executa um merge.
