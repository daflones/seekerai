# Reformulação da inteligência tipográfica do Brand Kit (v4)

Escopo: somente tipografia do Brand Kit. Paleta, logo, fotografia,
direção de arte, motor de imagens e planejamento intocados.
Zero chamadas de API nesta entrega — testes determinísticos apenas.

## 1. Auditoria da seleção anterior (diagnóstico)

- **Prompt**: `BRANDKIT_SYSTEM_V3` pedia personalidade tipográfica + mapa
  família→personalidade em texto corrido, mas a lista era só nomes — sem
  metadados, sem pesos reais, sem harmonias. O modelo escolhia por fama
  (Playfair, Manrope, Space Grotesk como "respostas seguras").
- **Schema**: `fontes: {titulo, texto, pesos, hierarquia, justificativa}`
  — um único par, sem alternativas, sem sistema por função.
- **Catálogo**: `fonts-list.ts` = 29 strings. Sem classificação, sem
  personalidade, sem pesos/itálico reais.
- **Fallback**: `fontOrDefault` → Montserrat silencioso.
- **BUG DE PREVIEW CONFIRMADO**: os "Aa" do kit usam `fontFamily:"Nome"`
  mas **nenhum CSS do Studio carrega Google Fonts** (`fonts.googleapis`
  só aparece em `site/beauty.css`/`site.css`, páginas públicas). Os
  previews renderizavam no sans-serif do sistema — por isso Manrope e
  Lora pareciam iguais no V8. TTFs só existiam no servidor (satori).
- **Dados ao diretor de arte**: só `fontes.titulo/texto` — nenhuma
  descrição de aparência tipográfica para o modelo de imagem.

## 2. Catálogo estruturado (`typography-catalog.ts`)

42 famílias Google Fonts (OFL, latin-ext/pt), cada uma com:

```ts
{ id, nome, categoria, classe, personalidade[], expressividade 1-5,
  contraste_tracos, x_altura, legibilidade_texto, pesos_familia[],
  italico, pesos_editor[], papel_ideal[], combina_com[], cuidado, licenca }
```

- `pesos_editor` = pesos que o render realmente baixa (400/700/800) —
  peso recomendado fora disso não existe no produto (sem fallback silencioso).
- `combina_com` validado por teste (toda referência existe no catálogo).
- `catalogDigest()` injeta ~42 linhas de curadoria no prompt (família,
  personalidade, expressividade, contraste, x-height, leitura, pesos do
  editor, itálico, papéis, harmonias, cuidado principal).
- `ART_FONTS` agora **deriva do catálogo** (fonte única de verdade — o
  editor ganhou 13 famílias novas: GFS Didot, Italiana, Marcellus, Prata,
  Tenor Sans, Jost, Fraunces, Syne, Bricolage Grotesque, Nunito Sans,
  Mulish, Rubik, Barlow Condensed).

## 3. Schema — antes × depois

**v3 `fontes`**: `{titulo, texto, pesos{titulo,texto}, justificativa,
personalidade, hierarquia}`

**v4 `fontes`** (novo):
```json
{
  "personalidade": "personalidade tipográfica determinada",
  "analise": "o que a marca pede tipograficamente e porquê",
  "propostas": [{
    "nome": "direção", "personalidade": "...",
    "titulo": "família do catálogo", "texto": "família|null (única)",
    "pesos": {"titulo":"...","texto":"..."},
    "sistema": {"destaque":"...","titulo_secundario":"...","subtitulo":"...",
      "texto":"...","micro":"...","cta":"...","apoio":"...",
      "enfase":"...","numeros":"..."},
    "hierarquia": "escala/ritmo em unidades relativas",
    "aparencia_imagem": "aparência tipográfica p/ modelo de imagem",
    "justificativa": "específica da marca",
    "contextos": ["..."]
  } ×3 ],
  "recomendada": 0,
  "selecionada": 0,
  "historico": [{"quando":"ISO","origem":"geracao|alternativas|selecao|edicao-manual"}]
}
```
O backend (`normalizeKitFonts`, `typography-kit.ts`) deriva os campos
legados `titulo/texto/pesos/hierarquia/justificativa/sistema/aparencia_imagem`
da proposta vigente — UI antiga e diretor de arte continuam funcionando.
`texto: null` = sistema de família única.

## 4. Prompt — diferenças v3 → v4

Idêntico ao v3 em cores/fotografia/direção/CTA/tom. Mudança só na
tipografia:
- Personalidade tipográfica expandida (13 valores), determinada do
  posicionamento — "nunca por nicho".
- **Catálogo curado injetado** com metadados (não só nomes).
- 3 propostas **visualmente distintas** (direções estéticas, não variações),
  cada uma com sistema completo por função (9 papéis), `aparencia_imagem`
  (§16: descreve contraste/peso/proporções p/ o modelo de imagem — o nome
  da fonte não garante reprodução), justificativa e contextos.
- Proibições explícitas: peso/itálico que a família não tem, Bold/caixa
  alta/sombra/contorno/gradiente/3D/condensada como padrão, unidades fixas
  como regra universal, família-solução-universal.
- Autoavaliação ganha `variedade_propostas`.
- `TYPO_ALTS_SYSTEM` — prompt enxuto para a ação "Gerar alternativas"
  (só devolve `fontes`, não rege o kit).

## 5. Validador — regras novas (determinísticas, avisos)

`validateBrandKit` agora também checa, quando `propostas` existe:
propostas ≥2, pares não duplicados, nem todas com a mesma família de
título, famílias no catálogo, **pesos pedidos ⊆ pesos da família**,
itálico exigido só se alguma família da proposta o tiver,
`recomendada` dentro do range. Mantidos: hex, contraste, paleta⊆combos,
armadilhas de cena, saturação.

## 6. Interface — Typography Studio (`social-typo.tsx`)

- **3 cards de proposta**: nome da direção, personalidade, famílias
  (ou "família única"), justificativa, contextos, badge "recomendada"/"em uso",
  **previews lado a lado em fundo claro + escuro da paleta do kit**,
  botão "Usar esta direção" (troca sem nova chamada de IA).
- **Laboratório**: texto demonstrativo editável (default = nome da marca),
  selects de família (persistem na proposta selecionada ou nos campos
  legados de kits antigos), peso (só os pesos reais do editor), tracking,
  entrelinhas, itálico (desabilitado se a família não tiver), alinhamento,
  fundo (claro/escuro/ambos), restaurar recomendação.
- **Fontes reais**: `webfonts.ts` injeta `fonts.googleapis.com/css2` por
  família+pesos e confirma via `document.fonts.load/check` — status
  `loading|ok|fail` por família; em falha, badge explícita "fonte
  indisponível — exibindo substituta". **Zero fallback silencioso.**
- Sistema por função e `aparencia_imagem` da proposta vigente exibidos.
- Histórico tipográfico (últimas 4 entradas: geração/alternativas/
  seleção/edição-manual).
- Kits antigos (V6-V8, sem `propostas`): laboratório funciona normal
  sobre `titulo/texto` — nada quebra.

## 7. Ação "Gerar alternativas tipográficas"

- `POST /api/social/brandkit {acao:"typo", kitId}` → job tipo `typo`
  (`runTypoJob`) → `TYPO_ALTS_SYSTEM` + contexto (marca, diagnóstico,
  posicionamento, tipografia vigente, orientação opcional).
- **Custa 2 créditos** (`social_typo` em `credit_action_rules`, migration
  `202612140000_social_typo_action.sql`) — informado na UI antes de clicar.
- Só atualiza `fontes` (propostas/recomendada/selecionada/histórico) +
  re-roda `validateBrandKit`. Paleta, logo, tom e direção intocados.
- Rodada no MESMO kit (versão não incrementa — é revisão do rascunho).

## 8. Configurações e rollback

| item | valor |
|---|---|
| `app_settings.social_brandkit_v` | `"v4"` (era `"v3"`) |
| rollback do prompt | setar `"v3"`/`"v2"`/`"v1"` — todos preservados |
| `credit_action_rules.social_typo` | cost 2, enabled |
| modelo/strategist | inalterado (`chatText`, prefer groq) |
| `maxTokens` strategist | 4600 → **6500** (schema maior) |
| maxTokens typo job | 3200 |
| Brand Kits V6-V8 | intactos |

## 9. Arquivos

- `apps/web/src/lib/social/typography-catalog.ts` — **novo**: 42 specs + digest + helpers.
- `apps/web/src/lib/social/typography-kit.ts` — **novo**: `normalizeKitFonts`/`proposalFamily` (client-safe).
- `apps/web/src/lib/social/webfonts.ts` — **novo**: loader client Google Fonts com status.
- `apps/web/src/lib/social/fonts-list.ts` — ART_FONTS derivado do catálogo (42 famílias).
- `apps/web/src/lib/social/brandkit-prompts.ts` — `BRANDKIT_SYSTEM_V4`, `TYPO_ALTS_SYSTEM`, versão "v4", validador tipográfico; v1-v3 verbatim.
- `apps/web/src/lib/social/pipeline.ts` — seleção v4, `normalizeKitFonts`, `runTypoJob`, maxTokens 6500.
- `apps/web/src/lib/social/jobs.ts` — tipo `"typo"`.
- `apps/web/src/app/api/social/brandkit/route.ts` — ação `typo` (crédito `social_typo`).
- `apps/web/src/components/social-typo.tsx` — **novo**: Typography Studio.
- `apps/web/src/components/social-studio.tsx` — seção tipográfica → `TypoStudio`, `patchKitBlock`, botão alternativas.
- `apps/web/src/lib/i18n/messages.ts` — 26 chaves × 6 idiomas.
- `apps/web/src/app/auth-ui.css` — estilos do studio.
- `supabase/migrations/202612140000_social_typo_action.sql` — novo.
- `apps/web/src/lib/social/typography.test.ts` — **novo**: 19 testes.
- `apps/web/src/lib/social/social-v3.test.ts` — expectativa default → v4.

## 10. Testes técnicos (sem API)

- Catálogo: metadados completos, ids únicos, `combina_com` resolvido,
  `pesos_editor ⊆ pesos_familia ⊆ {400,700,800}`, ART_FONTS ≡ catálogo.
- `normalizeKitFonts`: deriva legados da recomendada, respeita/corrige
  selecionada, texto:null → família única, kit legado intacto.
- Prompts: v4 contém propostas/sistema/aparencia_imagem/catálogo injetado;
  v1-v3 preservados; TYPO_ALTS não rege cores.
- Validador: flaga família fora do catálogo, peso inexistente, propostas
  duplicadas, título único em todas, itálico indisponível, recomendada
  fora do range.
- **31/31 testes novos+existentes passam; typecheck limpo; lint: 0 erros
  nos arquivos novos; suite: 149 pass (1 falha pré-existente pg_cron).**

## 11. Como testar manualmente

1. `Gerar alternativa` no Brand Kit (ou novo kit) → sai como rascunho v4
   com 3 propostas tipográficas.
2. No card de tipografia: as fontes carregam de verdade (o "Aa" agora
   mostra a família real — Manrope ≠ Lora). Veja os tiles claro/escuro.
3. Clique "Usar esta direção" em outra proposta → salva sem regerar.
4. Laboratório: mude texto, família, peso, tracking, entrelinhas,
   itálico, alinhamento, fundo — tudo instantâneo, zero API.
5. "Gerar alternativas tipográficas" (2 créditos) → job `typo` atualiza
   só as propostas do kit aberto.
6. Verificações do guia agora flagam problemas tipográficos também.

## 12. Preparação §16 (motor de imagem — dados prontos)

Cada proposta carrega `aparencia_imagem` (contraste de traços, peso
visual, proporções, expressividade, espaçamento) — separada do nome da
família: o nome serve ao editor/render; a descrição servirá ao diretor
de arte no futuro prompt de imagem. Nada do motor de imagem foi alterado.

---

# Adendo — investigação do Brand Kit V9 (2026-12-02)

## O que o banco prova

- Kit V9 `d0f434c6` — `schema_v: "v4"`, `modelo: "openai/gpt-4o-mini"`
  (OpenRouter agora configurado), criado 11:53 UTC — ~2 min após o push
  do commit `510ac11` (11:51 UTC).
- **`fontes.propostas` contém 3 direções distintas gravadas**:
  Cormorant Garamond+Lora · Playfair Display+Manrope ·
  DM Serif Display+Source Sans 3 — com `sistema` completo (9 funções),
  `hierarquia`, `aparencia_imagem`, `justificativa`, `contextos` e
  `historico`. `recomendada: 1` → `selecionada: 1` → os campos legados
  `titulo/texto` derivados = Playfair+Manrope (o que apareceu no topo).
- `app_settings.social_brandkit_v = "v4"` ✓ · `credit_action_rules.
  social_typo` cost 2 enabled ✓ (migration aplicada em produção).

## Por que a interface não mostrou as novidades

O job roda **inline no mesmo servidor** (`void opts.run` em
`jobs.ts`) — se o V9 saiu como `schema_v:"v4"`, o deploy já estava com
o código novo, incluindo o `TypoStudio` (integrado em
`social-studio.tsx` ~L1254, incondicional para kits com `fontes`).
Portanto a página exibida era o **bundle JS anterior** — aba aberta
antes do deploy ou cache do navegador. Solução: Ctrl+F5 / reabrir o app.
O kit V9 já tem tudo gravado — **não precisa regerar**: ao abrir com a
UI nova, as 3 propostas aparecem e dá para trocar de direção sem custo.

## Reforços aplicados nesta revisão

- Prompt v4: regra de recomendação — `recomendada` deve ser a direção
  mais forte/específica para a marca, **nunca a mais conservadora por
  segurança** (Playfair+Manrope só se nenhuma expressiva servir melhor).
- Specimen: linhas de **display** (escala maior) e **chamada comercial**
  (CTA em pill), além de título/subtítulo/corpo/micro — cobre "escalas
  diferentes" e "contraste de pesos" do §5.
- Lab: novo select **peso do texto** e slider **escala de demonstração**
  (0.75–1.5×); pesos alterados **persistem** na proposta (`pesos`) ou
  nos campos legados — edição manual com save independente.
- `vitest.config.ts`: include `.test.tsx` + `oxc.jsx.runtime=automatic`.
- `typography.studio.test.tsx` (novo): smoke test SSR com fixture V9 —
  3 cards, badges recomendada/em uso, `font-family` real nos previews,
  CTA, histórico, kit legado sem `propostas` (lab íntegro, sem cards),
  kit vazio sem crash. **4/4 passam; suite 153 (pg_cron pré-existente).**
- `social_brandkit_v` permanece `"v4"`; para rollback, setar `"v3"`.
