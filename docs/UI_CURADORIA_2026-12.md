# SeekerAI — curadoria de interface e aplicação inicial

Pesquisa em 11/12/2026. Código do projeto analisado em `885697f1cbf31efe5331c2adeff0a42db2e9fbaf`.

Esta seleção cruza os catálogos públicos e gratuitos de React Bits, Magic UI, shadcn/ui e React Magic UI com a estrutura atual da SeekerAI. Os itens abaixo são candidatos concretos, não uma recomendação de instalar todos. A primeira aplicação usa quatro componentes locais, com as licenças preservadas em `THIRD_PARTY_NOTICES.md`.

## Bibliotecas e gratuidade

| Biblioteca | Repositório verificado | Licença consultada | Decisão |
| --- | --- | --- | --- |
| shadcn/ui | https://github.com/shadcn-ui/ui | MIT | Base de composição, formulários, navegação e estados. Preservar cores e CSS da SeekerAI. |
| Magic UI | https://github.com/magicuidesign/magicui | MIT | Destaques de contorno, botões principais e apresentações pontuais. Usar componentes do repositório gratuito. |
| React Bits | https://github.com/DavidHDev/react-bits | MIT + Commons Clause | Efeitos selecionados dentro da interface do SaaS. A licença permite uso comercial como parte de um produto e restringe venda/redistribuição dos componentes em si. |
| React Magic UI | https://github.com/yousefkadah/react-animation-library | MIT | Texturas e alternativas de efeitos. É um projeto separado do Magic UI, com bastante sobreposição de catálogo. |

Links das licenças: [shadcn](https://github.com/shadcn-ui/ui/blob/main/LICENSE.md), [Magic UI](https://github.com/magicuidesign/magicui/blob/main/LICENSE.md), [React Bits](https://github.com/DavidHDev/react-bits/blob/main/LICENSE.md), [React Magic UI](https://github.com/yousefkadah/react-animation-library/blob/main/LICENSE).

Nenhum item pago/Pro é necessário para esta seleção. Manter as notas de licença quando incorporar código. Os componentes React Bits desta aplicação ficam na interface SeekerAI; não são um pacote de componentes para revenda nem são injetados no gerador de sites dos clientes.

## O que o projeto já possui

- Next 15, React 19 e Tailwind 4, com forte uso de CSS próprio.
- `framer-motion`, GSAP, Embla, Radix Dialog, Lenis, Lucide, `@number-flow/react` e Recharts no manifesto atual.
- Embla já controla a galeria da landing e os seus limites anterior/próximo; os sites permanecem em iframes roláveis.
- Lenis/GSAP já são utilizados nos sites de barbearia e beleza. Não adicionar outro controlador global de rolagem sobre esses iframes ou sobre o editor.
- Fontes locais DM Sans, Outfit e Sora. Manter Outfit nos títulos e DM Sans na interface; revisar Sora por uso antes de considerar removê-la.
- Tokens claros/escuros existentes (`--ink`, `--panel`, `--white`, `--muted`, `--violet`, `--cyan`, `--border`). O tema padrão do código atual é claro; não restaurar por engano o padrão escuro de uma revisão anterior.
- Sidebar com gaveta mobile, submenu do Estúdio, radar de busca, cards administrativos, checkout e filtros já implementados.
- Spotlight leve e fundo animado na landing. Preservar essas escolhas, o texto variável da hero, os exemplos reais e as informações de planos definidas no admin.

O principal ganho é uma camada de componentes consistente, aplicada seção por seção. Um reset global do shadcn ou a troca de todos os botões de uma vez pode afetar estilos e eventos do Social/Editor. Esta aplicação não executa esse tipo de substituição.

## Seleção de 45 candidatos

As recomendações de uso são decisões de design a partir do código e dos catálogos. Somente os quatro componentes marcados como **aplicados** foram incorporados nesta rodada. As demais linhas são opções avaliadas para etapas seguintes.

### Botões e microinterações

| Componente gratuito | Fonte | Onde faz sentido | Tratamento SeekerAI |
| --- | --- | --- | --- |
| Button | [shadcn](https://ui.shadcn.com/docs/components/button) | Ações primárias/secundárias consistentes | Violeta, raio 10–12 px, texto que pode quebrar, foco e desabilitado claros. |
| Button Group | [shadcn](https://ui.shadcn.com/docs/components/button-group) | Ações relacionadas no Estúdio | Agrupar sem misturar ações de geração e publicação. |
| Toggle Group | [shadcn](https://ui.shadcn.com/docs/components/toggle-group) | Período de cobrança, visualização e filtros | Manter valor/onChange; oferecer espaço separado para descontos no mobile. |
| Tooltip | [shadcn](https://ui.shadcn.com/docs/components/tooltip) | Sidebar recolhida e ícones do editor | Complementar rótulos; conteúdo essencial também deve existir no mobile. |
| Dropdown Menu | [shadcn](https://ui.shadcn.com/docs/components/dropdown-menu) | Ações secundárias de lead/site | Editar, duplicar, abrir; preservar confirmação das ações existentes. |
| Shimmer Button | [Magic UI](https://magicui.design/docs/components/shimmer-button) | Uma CTA principal da landing | Brilho violeta discreto; não aplicar em todos os botões operacionais. |
| Ripple Button | [Magic UI](https://magicui.design/docs/components/ripple-button) | Feedback de toque em botões grandes | Testar toque e submit; decoração não deve receber eventos. |
| Star Border | [React Bits](https://reactbits.dev/animations/star-border) | Destaque pontual de oferta | O código atual inclui motor canvas e observadores; não tratar como CSS trivial nem aplicar em listas extensas. |
| Glare Hover | [React Bits](https://reactbits.dev/animations/glare-hover) | Capas de sites e cards editoriais | Reflexo suave; sem inclinação que prejudique leitura ou edição. |

### Cards, contornos e estados

| Componente gratuito | Fonte | Onde faz sentido | Tratamento SeekerAI |
| --- | --- | --- | --- |
| **Card — aplicado** | [shadcn](https://github.com/shadcn-ui/ui/blob/main/apps/v4/registry/new-york-v4/ui/card.tsx) | Painéis de sites, funil e leads do dashboard | Composição sem trocar dados; classes locais e seções semânticas. |
| Bento Grid | [Magic UI](https://magicui.design/docs/components/bento-grid) | Recursos da landing e atalhos do painel | Hierarquia por importância, sem transformar todas as telas em mosaicos. Já há adaptação local na landing. |
| **SpotlightCard — aplicado** | [React Bits](https://github.com/DavidHDev/react-bits/blob/main/src/ts-default/Components/SpotlightCard/SpotlightCard.tsx) | Quatro resumos do dashboard | Luz violeta com mouse; toque não rastreia posição; cores herdadas do tema. |
| Magic Card | [Magic UI](https://magicui.design/docs/components/magic-card) | Alternativa ao Spotlight | Escolher uma implementação por superfície; não empilhar os dois motores. |
| **Shine Border — aplicado** | [Magic UI](https://github.com/magicuidesign/magicui/blob/main/apps/www/registry/magicui/shine-border.tsx) | Um contorno discreto no funil do painel | 20 s por ciclo, baixa opacidade, camada decorativa sem cliques. |
| Border Beam | [Magic UI](https://magicui.design/docs/components/border-beam) | Progresso visual de uma criação em andamento | Apenas enquanto a operação real está pendente; não representar sucesso sem confirmação. |
| **Noise Texture — aplicado** | [React Magic UI](https://github.com/yousefkadah/react-animation-library/blob/main/src/registry/ui/noise-texture.tsx) | Textura fina no painel do funil | Estática, localizada, dois octaves e baixa intensidade. O fundo animado da landing permanece como foi solicitado. |
| Skeleton | [shadcn](https://ui.shadcn.com/docs/components/skeleton) | Resumos e galerias carregando | Reserva o tamanho real; não exibir como se fossem dados reais. |
| Empty | [shadcn](https://ui.shadcn.com/docs/components/empty) | Sem leads, sem sites ou sem domínio | Ícone, orientação breve e uma ação útil. Distinguir vazio de erro e falta de permissão. |

### Formulários e operação

| Componente gratuito | Fonte | Onde faz sentido | Tratamento SeekerAI |
| --- | --- | --- | --- |
| Field | [shadcn](https://ui.shadcn.com/docs/components/field) | Busca, domínios e suporte | Rótulo persistente, ajuda e erro associados ao campo. |
| Input Group | [shadcn](https://ui.shadcn.com/docs/components/input-group) | Cidade, domínio e @Instagram | Ícones dentro do campo com área livre para texto e valores longos. |
| Select | [shadcn](https://ui.shadcn.com/docs/components/select) | Serviço/nicho quando o seletor nativo precisar evoluir | Fazer adapter controlado; não perder as opções, valor, teclado ou eventos atuais. |
| Command + Popover | [shadcn Command](https://ui.shadcn.com/docs/components/command) | Seleção pesquisável de nichos/cidades | Filtrar dados já disponíveis; não acionar API paga em cada tecla sem necessidade. |
| Tabs | [shadcn](https://ui.shadcn.com/docs/components/tabs) | Sites, Posts, Social, Editor e criações | Preservar query strings e estado dos editores; não desmontar trabalho não salvo. |
| Dialog + Sheet | [shadcn Dialog](https://ui.shadcn.com/docs/components/dialog) | Checkout compacto, filtros e detalhes no celular | Reaproveitar Radix existente; foco, Escape, scroll interno e retorno à ação. |
| Progress + Spinner | [shadcn Progress](https://ui.shadcn.com/docs/components/progress) | Busca e geração | Progresso indeterminado quando o backend não fornece percentual. |
| Sonner | [shadcn](https://ui.shadcn.com/docs/components/sonner) | Confirmações de salvar/copiar/publicar | Não esconder erro de pagamento ou validação exclusivamente num toast. |

### Movimento e tipografia

| Componente gratuito | Fonte | Onde faz sentido | Tratamento SeekerAI |
| --- | --- | --- | --- |
| Blur Fade | [Magic UI](https://magicui.design/docs/components/blur-fade) | Entrada curta de cards e recursos | 180–260 ms e deslocamento pequeno; não deixar conteúdo essencial invisível se a animação não montar. |
| Text Animate | [Magic UI](https://magicui.design/docs/components/text-animate) | Título de uma seção da landing | Uma entrada por seção, não em cada parágrafo; manter frase legível por leitor de tela. |
| Blur Text | [React Bits](https://reactbits.dev/text-animations/blur-text) | Alternativa de título editorial | Usar pontualmente; não substituir o morph da hero já aprovado. |
| Fade Content | [React Bits](https://reactbits.dev/animations/fade-content) | Entradas com controle fino | Versão atual usa GSAP/ScrollTrigger; avaliar custo e escopo antes de copiar em lote. |
| Animated Content | [React Bits](https://reactbits.dev/animations/animated-content) | Revelar áreas secundárias | Sem bloquear clique ou atrasar resultados da busca. |
| Animated List | [Magic UI](https://magicui.design/docs/components/animated-list) | Atividade recente ou notificações de criação | Entrada de novos eventos; evitar movimento permanente numa lista de trabalho. |
| Number Ticker | [Magic UI](https://magicui.design/docs/components/number-ticker) | Contadores de marketing | O app já usa NumberFlow; reutilizar o existente para não duplicar o mesmo papel. |
| Gradient Text | [React Bits](https://reactbits.dev/text-animations/gradient-text) | Uma palavra-chave em CTA | Tons de violeta da marca; métricas, preços e instruções ficam em cor sólida. |

### Texturas e fundos

| Componente gratuito | Fonte | Onde faz sentido | Tratamento SeekerAI |
| --- | --- | --- | --- |
| Silk | [React Bits](https://reactbits.dev/backgrounds/silk) | Alternativa de fundo com tecido/luz | Shader WebGL: testar GPU, tema claro e mobile antes de substituir o fundo atual. |
| Grainient | [React Bits](https://reactbits.dev/backgrounds/grainient) | Gradiente orgânico com granulação | Candidato forte para comparação visual, com baixa amplitude e paleta própria. |
| Aurora | [React Bits](https://reactbits.dev/backgrounds/aurora) | Uma área de destaque | Evitar cobrir a página inteira com forte variação de contraste. |
| Dot Pattern | [Magic UI](https://magicui.design/docs/components/dot-pattern) | Vazio do radar ou ilustração auxiliar | Contraste baixo; não aplicar grade visível atrás de formulários inteiros. |
| Grid Pattern | [Magic UI](https://magicui.design/docs/components/grid-pattern) | Painel técnico localizado | Máscara nas bordas e densidade baixa. |
| Particles | [Magic UI](https://magicui.design/docs/components/particles) | Atmosfera pontual | Não acrescentar partículas, aurora, grid e ruído simultaneamente. |

### Navegação, swipes e organização

| Componente gratuito | Fonte | Onde faz sentido | Tratamento SeekerAI |
| --- | --- | --- | --- |
| Carousel / Embla | [shadcn](https://ui.shadcn.com/docs/components/carousel) | Portfólio, sites e referências | Embla já instalado e ativo. Reutilizar o motor; swipe horizontal não deve capturar rolagem vertical do site dentro do iframe. |
| Sidebar | [shadcn](https://ui.shadcn.com/docs/components/sidebar) | Evolução do painel lateral | Usar padrões de composição; sidebar atual já tem grupos, submenu, drawer e recolhimento. |
| Scroll Area | [shadcn](https://ui.shadcn.com/docs/components/scroll-area) | Listas/menus em espaço limitado | Scroll nativo continua possível; não colocar rolagens concorrentes em toda a tela. |
| Breadcrumb | [shadcn](https://ui.shadcn.com/docs/components/breadcrumb) | Lead → site → editor | Links reais e título claro; não adicionar níveis decorativos. |
| Resizable | [shadcn](https://ui.shadcn.com/docs/components/resizable) | Área de edição no desktop | Preservar o canvas e seus eventos; no celular usar navegação por abas. |

## Como as peças compõem cada tela

| Tela | Composição recomendada | Preservar |
| --- | --- | --- |
| Landing | Hero existente + um botão de destaque + Bento + brilho nos planos + galeria Embla + textura atual | Texto variável, sites reais/roláveis, traduções e catálogo do admin. |
| Painel | Resumos Spotlight, Card para projetos/funil/leads, atalhos com hover, textura localizada | Dados reais, vazio/erro, links de editar/abrir, saldos e filtros de conta. Primeira aplicação desta rodada. |
| Buscar clientes | Field/Input Group + Select/Command + radar + resultados com ações claras | APIs, serviço/nicho/cidade selecionados, consumo de créditos e primeira busca. |
| Meus leads | Tabs de status + filtros em Sheet mobile + tabela/cards + menu secundário | IDs, status, dados de contato, ações e permissões. |
| Estúdio / Social / Editor | Tabs existentes + controles agrupados + painel de propriedades + estados de geração | Conteúdo não salvo, layers, Brand Kit, editor visual e integração de geração. |
| Portfólio | Cards de site e galeria com swipe opcional, ações de abrir/editar sempre acessíveis | URLs publicadas, rolagem dos sites e publicação. |
| Domínios | Formulário legível + vínculo com site + status de DNS + instruções em Accordion | Verificação, cobrança e fluxo de domínio. |
| Planos e créditos | Card/Toggle Group com descontos separados + checkout no Dialog/Sheet | Informações do admin, PIX/Stripe/cartão, créditos avulsos, período e preços reais. |
| Suporte | Field/Textarea + histórico com estados e retorno claro | Tickets, anexos e envio existente. |

## Regras de identidade e desempenho

- Manter violeta/lilás como acento; ciano/verde comunica sucesso ou detalhe. Preservar cores semânticas e equivalência entre temas.
- Outfit 450–500 nos títulos; DM Sans 400–500 na interface. Corpo 16 px quando possível; controles e campos de trabalho em torno de 14 px; metadados 12–13 px. Não adicionar outra família apenas por novidade.
- Raios de 10–12 px nos botões, 14–20 px nos cards. Espaçamento por uma escala curta, sem bordas de estilos diferentes a cada seção.
- Primário violeta, secundário neutro, destrutivo com semântica de erro. Foco de teclado visível; hover nunca é a única forma de descobrir uma ação.
- Não usar cursor customizado, botões magnéticos ou tilt em formulários, preços, checkouts, canvas do editor ou iframes roláveis.
- Evitar animação de montagem em cada navegação/consulta. Estados de erro e de pagamento devem aparecer imediatamente.
- Reutilizar `framer-motion` onde um snippet usa o equivalente `motion/react`, após conferir a API; não instalar motores redundantes por padrão.
- Não aplicar Lenis global sobre as áreas que já o utilizam. Swipe não substitui botões e teclado.
- Um efeito principal por superfície. Nada de Spotlight + MagicCard + glare + BorderBeam na mesma área.
- Os CSS compartilhados atuais são grandes. A evolução deve criar escopos de componentes e medir carregamento; não fazer um reset de estilos que deixe o Estúdio sem formatação.

## Aplicação feita nesta rodada

- `components/ui/card.tsx`: composição do shadcn adaptada a elementos semânticos e classes locais.
- `components/ui/spotlight-card.tsx` e CSS: código React Bits, aplicado aos quatro resumos do dashboard; mouse controla a luz sem atualizar estado React a cada movimento. Fundo/sombra/borda seguem tokens claros/escuros. Rastreamento desativado para toque e movimento reduzido.
- `components/ui/shine-border.tsx`: Magic UI, aplicado a um painel do funil; sem interceptação de eventos.
- `components/ui/noise-texture.tsx`: React Magic UI, textura localizada do funil.
- `app/component-polish.css`: adapters e acabamento dos cards/atalhos/botões do workspace. Recolhimento desktop em 240 ms, hover/foco do menu, submenu progressivo por CSS e animações de entrada/saída da gaveta Radix no mobile. Alvos dos ícones do menu de 44 px. Não modifica o canvas do editor ou a landing.
- `dashboard-overview.tsx`: substituição de superfícies, mantendo números, tratamento de ausência/erro, dados e destinos dos links.
- `THIRD_PARTY_NOTICES.md`: fontes e licenças completas.

A cópia dos componentes é o modo de integração por código-fonte: não é apenas inspiração visual. Nenhum novo pacote de produção é necessário para estes quatro itens; React e clsx já constam no projeto. Não foi instalado o bundle inteiro de nenhuma biblioteca.

Para próximos componentes, adicionar apenas o item selecionado, conferir dependências e adaptar os tokens antes de conectá-lo ao formulário existente. Não executar inicialização forçada do shadcn nem sobrescrever `globals.css` por um tema padrão.

## Verificação e limites

Conferir seis idiomas, temas claro/escuro, mobile/desktop, foco/teclado, textos dentro dos botões e dados nulos/erro. Testes de geometria precisam examinar os filhos dos seletores, não apenas a largura total da página. Os preços e nomes dos planos devem vir do admin também nas revisões visuais.

A revisão local pode usar dados de exemplo, identificados como tal, para avaliar o acabamento. Ela não valida APIs de produção, pagamentos nem geração paga. O deploy de frontend continua pelo EasyPanel do usuário.

### Resultado desta rodada

TypeScript e build de produção passaram. ESLint dos arquivos alterados passou. Os 15 testes de workspace, busca e apresentação de cobrança passaram, incluindo preservação de números e destinos de sites/leads nos seis idiomas. A revisão desktop confirmou os temas claro/escuro e as novas superfícies. A automação da matriz mobile no iframe foi bloqueada pela política de URLs do navegador; não é registrada como aprovada nesta rodada. A gaveta/submenu mantêm a implementação Radix/details existente, com acabamento por CSS. Nenhuma API de produção foi executada para validar dados ou pagamentos.
