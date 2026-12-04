-- Creative Reference Library — biblioteca interna de referências
-- profissionais de design gráfico (repertório visual do Social Studio).
-- Imagens ficam no bucket site-assets em design-lib/{id}; esta tabela
-- guarda a catalogação que alimenta a seleção automática.
--
-- polaridade: 'positiva' (padrão de qualidade) | 'negativa' (anti-exemplo)
-- status: 'pendente' (aguarda curadoria) | 'aprovada' | 'inativa'
-- A seleção do pipeline só usa positivas aprovadas; negativas aprovadas
-- alimentam o bloco de "o que evitar" — nunca entram como imagem.

create table public.social_design_refs (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  arquivo text not null,              -- URL pública (site-assets/design-lib/)
  origem text not null default 'curadoria_interna',
  polaridade text not null default 'positiva'
    check (polaridade in ('positiva','negativa')),
  status text not null default 'pendente'
    check (status in ('pendente','aprovada','inativa')),

  -- Classificação (seleção determinística — sem chamada paga por geração)
  nichos text[] not null default '{}',          -- ex.: gastronomia, barbearia
  linguagem text[] not null default '{}',       -- editorial, minimalista, ousada...
  personalidade text[] not null default '{}',   -- acolhedora, premium, jovem...
  tipo_conteudo text[] not null default '{}',   -- institucional, oferta, educativo...
  formato text[] not null default '{}',         -- feed, story, wide (vazio = todos)

  -- Ficha técnica de design (o que a referência ensina)
  composicao text not null default '',          -- assimétrica, grid 2 planos...
  densidade_texto text not null default 'baixa' check (densidade_texto in ('nenhuma','baixa','media','alta')),
  tipografia text not null default '',          -- serifada alto contraste, geométrica...
  fotografia text not null default '',          -- humanizada plano médio, flat-lay...
  elementos text[] not null default '{}',       -- filete divisor, selo, máscara orgânica...
  intensidade_grafica text not null default 'baixa' check (intensidade_grafica in ('nenhuma','baixa','media','alta')),
  cromatica text not null default '',           -- como a cor trabalha (acento, bloco, gradiente)
  humanizacao text not null default 'ausente' check (humanizacao in ('ausente','sutil','protagonista')),
  cta text not null default 'ausente' check (cta in ('ausente','discreto','destaque')),

  -- Curadoria
  pontos_fortes text[] not null default '{}',   -- o que ela faz bem
  principios text[] not null default '{}',      -- princípios transferíveis
  evitar text[] not null default '{}',          -- o que NÃO reproduzir dela

  -- Rastreabilidade de uso
  uso_count int not null default 0,
  ultimo_uso timestamptz,
  versao int not null default 1,
  nota_interna text not null default '',

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index social_design_refs_status_idx
  on public.social_design_refs(status, polaridade);

alter table public.social_design_refs enable row level security;
revoke all on public.social_design_refs from anon, authenticated;
-- Sem policies: apenas service role (admin API + pipeline) acessa.

create trigger social_design_refs_updated before update on public.social_design_refs
  for each row execute function public.set_updated_at();
