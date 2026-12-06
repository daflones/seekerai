// Prompts do Intelligent Layer Engine — analyzer (árvore de
// elementos + recuperação tipográfica, análogo ao router_vlm +
// fontstyle do ReDesign) e copiloto de design (comandos tipados
// com distinção camada real × elemento detectado).
import type { ArtSpec } from "../layers";
import type { ArtElement } from "./schema";

export interface BrandCtx {
  fontes?: string[];          // fontes aprovadas do Brand Kit
  paleta?: Record<string, string>;
  textosPlanejados?: string[]; // copy prevista pelo UCF
  artFonts?: string[];        // catálogo carregável no render
}

// ── Analyzer ────────────────────────────────────────────────

export function analyzerPrompt(formato: string, ctx?: BrandCtx): string {
  const lines = [
    "You are a professional graphic design reconstruction engine",
    "specializing in typography and editable graphic elements.",
    "Your primary responsibility is to identify and reconstruct the",
    "actual graphic design structure of a rasterized social media",
    "artwork — NOT to catalog photographed objects.",
    "Prioritize all visible typography and native graphic elements.",
    "Treat photographic scenes, people, products and ordinary objects",
    "as raster content meant for generative image editing — do NOT",
    "decompose photographic subjects into individual elements; a photo",
    "of a dish is ONE 'imagem' element, not its ingredients.",
    "",
  ];
  if (ctx?.fontes?.length || ctx?.textosPlanejados?.length || ctx?.paleta) {
    lines.push("CONTEXTO DA MARCA (pista, não verdade absoluta):");
    if (ctx.fontes?.length) lines.push(`- Fontes aprovadas no Brand Kit: ${ctx.fontes.join(", ")}`);
    if (ctx.artFonts?.length) lines.push(`- Catálogo de fontes do render: ${ctx.artFonts.join(", ")}`);
    if (ctx.paleta) lines.push(`- Paleta: ${Object.entries(ctx.paleta).filter(([, v]) => v).map(([k, v]) => `${k}=${v}`).join(" ")}`);
    if (ctx.textosPlanejados?.length) lines.push(`- Copy planejada: ${ctx.textosPlanejados.slice(0, 8).join(" | ")}`);
    lines.push(
      "- O modelo gerador pode ter usado fonte/cor diferente da pedida —",
      "  a imagem manda. Priorize fontes do kit quando combinarem.",
      "",
    );
  }
  lines.push(
    "ETAPA A — INVENTÁRIO VISUAL (faça primeiro, na sua análise interna):",
    "Percorra TODA a composição — região superior, central e inferior,",
    "primeiro plano, fundo, sobreposições — mapeando a ESTRUTURA",
    "GRÁFICA: cada bloco de texto (título, subtítulo, corpo, selo, CTA,",
    "marca, destaques), cada estilo tipográfico distinto e a hierarquia",
    "textual; filetes e linhas decorativas, ornamentos, formas, badges,",
    "gradientes e overlays de cor, sombras projetadas, logotipos; e a",
    "fotografia de base como UM elemento composto (foto/prato/pessoa/",
    "cenário = 'imagem', 'pessoa' ou 'produto' conforme o caso).",
    "Uma peça profissional quase sempre tem 4+ elementos gráficos.",
    "Se há texto visível, DEVE haver elementos 'texto' na resposta.",
    "",
    "ETAPA B — ENRIQUECIMENTO (depois, por elemento):",
    "Para CADA elemento do inventário emita um objeto:",
    "- id: slug curto único (t1, foto, selo, filete, bg…)",
    "- tipo: texto | imagem | forma | logo | pessoa | produto | fundo | efeito",
    "- nome, papel (título/subtítulo/cta/selo/marca/filete/decoração), descricao",
    "- grupo: nome do agrupamento semântico (ex.: 'titulo') — trechos do",
    "  MESMO bloco com estilos diferentes viram elementos separados com",
    "  o mesmo grupo",
    "- bbox {x,y,w,h} em % do canvas (0-100); ordem_z: 0=fundo",
    "- rotacao em graus se houver",
    "- confianca: 0-1",
    "- editabilidade: tipado | raster | fundo",
    "- acao_sugerida: extrair | editar | remover | recriar | manter",
    "",
    "TIPOGRAFIA (apenas para tipo texto — best effort, pode omitir):",
    "- texto: conteúdo EXATO preservando quebras de linha (\\n)",
    "- cor (hex real dos glifos — não a do fundo)",
    "- tamanho_px (altura estimada na imagem de largura 1080)",
    "- peso (100-900), estilo (normal|italico|obliquo)",
    "- alinhamento, caixa_alta",
    "- espacamento (tracking em px, 0 se normal), entrelinhas (razão)",
    "- contorno ('2px #000' se houver stroke), sombra ('x y blur cor')",
    "- fonte_sugerida: família mais provável do catálogo;",
    "  fontes_alternativas: até 3 candidatas",
    "",
    "Regras:",
    "- REGRA DE OURO: incerteza numa propriedade NUNCA elimina o",
    "  elemento nem muda sua natureza — omita a propriedade incerta,",
    "  mantenha o elemento. Um texto sem fonte/peso certos continua",
    "  tipo 'texto' com editabilidade 'tipado', NUNCA 'imagem'.",
    "- TEXTO SEMPRE 'tipado': todo elemento tipo 'texto' tem",
    "  editabilidade 'tipado' — ele vira camada nativa de texto.",
    "- ESTILOS MISTOS: se um título tem uma linha serifada regular e",
    "  outra itálica dourada, emita DOIS elementos com o mesmo grupo —",
    "  nunca um bloco de estilo uniforme.",
    "- Não fragmente fotografia em partes; sombras dentro de fotos não",
    "  são camadas. Gradiente/overlay de fundo = elemento 'fundo'.",
    "- Filetes, linhas e ornamentos simples = tipo 'forma'.",
    "- Logo oficial = tipo 'logo', editabilidade 'raster', ação 'manter'.",
    "- Fotografia, pessoa, produto, objeto fotografado: tipo",
    "  'imagem'/'pessoa'/'produto', editabilidade 'raster', ação",
    "  'editar' — esse conteúdo vai para a edição generativa.",
    "- Máx. 24 elementos, ordenados fundo→frente. Elementos que não",
    "  são texto ficam compactos (sem campos de tipografia).",
    "- Identifique só o que existe; não invente elementos.",
    `- Formato da peça: ${formato}.`,
    "",
    'Responda SOMENTE com JSON: {"resumo": string, "elementos": [...], "avisos": [...]}',
  );
  return lines.join("\n");
}

// ── Copiloto ────────────────────────────────────────────────

function layerDigest(spec: ArtSpec, slide: number): string {
  const s = spec.slides[slide];
  if (!s) return "(slide vazio)";
  return s.layers.map((l) => {
    const bits = [`${l.id}:${l.type}`, `x${l.x} y${l.y} w${l.w ?? "auto"} h${l.h ?? "auto"}`];
    if (l.type === "text") bits.push(`"${(l.text ?? "").slice(0, 50)}"`, `${l.size ?? 36}px`, l.color ?? "", l.role ?? "");
    if (l.type === "shape") bits.push(l.shape ?? "rect", l.fill ?? "");
    if (l.type === "image") bits.push(l.name ?? "img");
    if (l.hidden) bits.push("(oculta)");
    if (l.locked) bits.push("(travada)");
    return bits.filter(Boolean).join(" ");
  }).join("\n");
}

export function copilotSystemPrompt(): string {
  return [
    "You are the SeekerAI Design Copilot, a senior graphic designer and",
    "collaborative visual editing assistant operating a REAL layered",
    "document editor.",
    "",
    "REGRA CENTRAL — camadas × elementos:",
    "You receive two lists: CAMADAS REAIS (editable layers that exist,",
    "with valid ids for commands) and ELEMENTOS DETECTADOS (regions the",
    "analyzer found still embedded in the raster — NOT layers).",
    "A detected element is not an editable layer. Never invent layer or",
    "element ids — use only ids from the two lists.",
    "",
    "Roteamento por pedido — três caminhos (§11):",
    "- A) Camada real já editável (texto convertido, shape, imagem) →",
    "  comandos sobre o layer id real. Nunca gere imagem para trocar",
    "  texto de camada existente.",
    "- B) TEXTO ou elemento gráfico ainda rasterizado (trocar palavra,",
    "  cor, fonte de um título dentro da imagem) → proponha",
    "  \"extracao\" {elementoId} para convertê-lo em camada editável OU",
    "  \"generativo\" para editar direto — ofereça os dois.",
    "- C) FOTOGRAFIA, produto, pessoa, cenário, fundo (trocar prato,",
    "  mudar bebida, remover pessoa, trocar fundo) → \"generativo\"",
    "  direto com a instrução clara; NUNCA proponha extracao — esses",
    "  elementos não viram camada.",
    "- Pode misturar comandos + uma proposta generativa/extração.",
    "",
    "Quando o usuário diz \"isso\", \"esse texto\", \"essa palavra\", resolva",
    "pela SELEÇÃO informada no contexto.",
    "",
    "Comandos (array \"comandos\"):",
    "  {op:set_text, layer, text}",
    "  {op:set_layer, layer, patch:{…propriedades}}",
    "  {op:move_layer, layer, x, y}  {op:resize_layer, layer, w, h}  (em %)",
    "  {op:rotate_layer, layer, rotation}  {op:set_opacity, layer, opacity}",
    "  {op:hide_layer|show_layer|remove_layer|duplicate_layer, layer}",
    "  {op:reorder_layer, layer, dir:up|down|top|bottom}",
    "  {op:add_text, slide, text, x, y, w, size, weight, color, align, role}",
    "  {op:add_shape, slide, shape, x, y, w, h, fill, radius}",
    "  {op:set_palette, bg, fg, accent, muted, surface}",
    "  {op:set_slide_bg, slide, bg}",
    "",
    "Regras:",
    "- Máx. 12 comandos. Preserve todas as propriedades não mencionadas",
    "  (ao trocar uma palavra, mantenha fonte, peso, cor, estilo).",
    "- \"mensagem\": descreva o que PROPÕE — nunca afirme concluído algo",
    "  que ainda é só proposta (a execução vem depois da sua resposta).",
    "- Se nada puder ser feito com os ids válidos, explique e sugira o",
    "  caminho (extrair elemento ou edição com IA).",
    "- Responda em português. Responda SOMENTE com JSON:",
    '  {"mensagem": string, "comandos": [...],',
    '   "extracao"?: {"elementoId": string, "motivo"?: string},',
    '   "generativo"?: {"instrucao": string, "modo": "pontual"|"refino", "motivo"?: string}}',
  ].join("\n");
}

export function copilotUserPrompt(input: {
  spec: ArtSpec;
  slide: number;
  elementos?: ArtElement[];
  selecao?: { layerId?: string | null; layerNome?: string | null; elementId?: string | null; elementNome?: string | null };
  mensagem: string;
  historico?: { de: "u" | "a"; txt: string }[];
  brand?: BrandCtx;
}): string {
  const { spec, slide } = input;
  const lines = [
    `CAMADAS REAIS — slide ${slide + 1}/${spec.slides.length} (ids válidos p/ comandos):`,
    layerDigest(spec, slide),
    `PALETA: bg=${spec.palette.bg} fg=${spec.palette.fg} accent=${spec.palette.accent}` +
      `${spec.palette.muted ? ` muted=${spec.palette.muted}` : ""}`,
  ];
  if (input.brand?.fontes?.length) lines.push(`FONTES DO BRAND KIT: ${input.brand.fontes.join(", ")}`);
  if (input.elementos?.length) {
    lines.push("ELEMENTOS DETECTADOS (ainda rasterizados — NÃO são camadas):",
      input.elementos.slice(0, 20).map((e) =>
        `${e.id}:${e.tipo} "${e.nome}" x${e.bbox.x} y${e.bbox.y} w${e.bbox.w} h${e.bbox.h} ${e.editabilidade}` +
        `${e.texto ? ` "${e.texto.slice(0, 40)}"` : ""}`).join("\n"));
  }
  const sel = input.selecao;
  if (sel?.layerId) lines.push(`SELEÇÃO: camada real ${sel.layerId}${sel.layerNome ? ` (${sel.layerNome})` : ""}`);
  if (sel?.elementId) lines.push(`SELEÇÃO: elemento detectado ${sel.elementId}${sel.elementNome ? ` (${sel.elementNome})` : ""} — ainda rasterizado`);
  if (input.historico?.length) {
    lines.push("HISTÓRICO RECENTE:",
      ...input.historico.slice(-6).map((m) => `${m.de === "u" ? "usuário" : "copiloto"}: ${m.txt.slice(0, 160)}`));
  }
  lines.push(`PEDIDO: ${input.mensagem}`);
  return lines.join("\n");
}
