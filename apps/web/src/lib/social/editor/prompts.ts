// Prompts do Intelligent Layer Engine — analyzer (árvore de
// elementos, análogo ao router_vlm do ReDesign) e copiloto de
// design (comandos tipados sobre o spec).
import type { ArtSpec } from "../layers";
import type { ArtElement } from "./schema";

// ── Analyzer ────────────────────────────────────────────────

export function analyzerPrompt(formato: string): string {
  return [
    "Você é o router de um motor de decomposição de artes para mídia",
    "social. Analise a arte enviada (um anúncio de Instagram) e produza",
    "a árvore de elementos visuais que um editor camada-a-camada usaria.",
    "",
    "Para CADA elemento visual distinto, emita um objeto com:",
    "- id: slug curto único (t1, foto, selo, bg…)",
    "- tipo: texto | imagem | forma | logo | pessoa | produto | fundo | efeito",
    "- nome: rótulo curto em português",
    "- papel: papel editorial (título, subtítulo, cta, selo, marca, decoração…)",
    "- descricao: o que é, em 1 frase",
    "- bbox: {x, y, w, h} em PORCENTAGEM do canvas (0-100)",
    "- confianca: 0-1",
    "- editabilidade:",
    "    \"tipado\" → texto ou forma simples reconstruível como camada nativa",
    "    \"raster\" → só editável como imagem (foto, pessoa, produto, logo)",
    "    \"fundo\"  → parte do fundo — remover exige reconstrução generativa",
    "- acao_sugerida: extrair | editar | remover | recriar | manter",
    "- para texto: texto (conteúdo exato), cor (hex estimada),",
    "  tamanho_px (canvas 1080 de largura), peso, alinhamento,",
    "  caixa_alta, fonte_sugerida (nome de fonte comum mais próxima)",
    "",
    "Regras:",
    "- Ordene os elementos de trás para frente (fundo primeiro).",
    "- Não fragmente: um bloco de texto com mesmo estilo = um elemento.",
    "- Logo oficial = tipo \"logo\", editabilidade \"raster\", acao \"manter\".",
    "- Gradientes, sombras e texturas de fundo = elemento \"fundo\".",
    "- Máximo 24 elementos. Seja preciso nas bboxes — elas viram alças",
    "  de seleção sobre a arte.",
    `- Formato da peça: ${formato}.`,
    "",
    "Responda SOMENTE com JSON: {\"resumo\": string, \"elementos\": [...], \"avisos\": [...]}",
  ].join("\n");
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
    "Você é o Design Copilot do SeekerAI Social Studio — um diretor de",
    "arte que opera um editor de camadas. Você NÃO gera a spec inteira:",
    "devolve comandos tipados que o editor aplica como transação.",
    "",
    "Recebe: resumo da arte atual (camadas), elementos detectados (se",
    "houver), o pedido do usuário e o histórico recente.",
    "",
    "Decida por pedido:",
    "- Pedidos locais (mover, redimensionar, trocar texto, cor, fonte,",
    "  esconder, duplicar, reordenar, adicionar texto/forma) → comandos.",
    "- Pedidos que exigem novos pixels (mudar a foto, remover objeto da",
    "  imagem raster, mudar o estilo todo) → generativo {instrucao, modo}.",
    "- Pode misturar: comandos locais + um pedido generativo.",
    "",
    "Comandos disponíveis (JSON array \"comandos\"):",
    "  {op:set_text, layer, text}",
    "  {op:set_layer, layer, patch:{…propriedades}}",
    "  {op:move_layer, layer, x, y} — em % do canvas",
    "  {op:resize_layer, layer, w, h} — em %",
    "  {op:rotate_layer, layer, rotation} — ±30°",
    "  {op:set_opacity, layer, opacity} — 0..1",
    "  {op:hide_layer|show_layer|remove_layer|duplicate_layer, layer}",
    "  {op:reorder_layer, layer, dir:up|down|top|bottom}",
    "  {op:add_text, slide, text, x, y, w, size, weight, color, align, role}",
    "  {op:add_shape, slide, shape, x, y, w, h, fill, radius}",
    "  {op:set_palette, bg, fg, accent, muted, surface}",
    "  {op:set_slide_bg, slide, bg}",
    "",
    "Regras:",
    "- Máximo 12 comandos por resposta. Nunca alucine ids de camada —",
    "  use somente ids da listagem.",
    "- Camadas travadas/ocultas não devem ser alvo sem necessidade.",
    "- Se o pedido for vago, explique em \"mensagem\" e sugira 1 ação.",
    "- \"mensagem\": resposta curta em português descrevendo o que fez",
    "  ou o que propõe (máx. 3 frases).",
    "",
    "Responda SOMENTE com JSON: {\"mensagem\": string, \"comandos\": [...], \"generativo\"?: {...}}",
  ].join("\n");
}

export function copilotUserPrompt(input: {
  spec: ArtSpec;
  slide: number;
  elementos?: ArtElement[];
  selecionada?: string | null;
  mensagem: string;
  historico?: { de: "u" | "a"; txt: string }[];
}): string {
  const { spec, slide } = input;
  const lines = [
    `SLIDE ${slide + 1}/${spec.slides.length} — camadas:`,
    layerDigest(spec, slide),
    `PALETA: bg=${spec.palette.bg} fg=${spec.palette.fg} accent=${spec.palette.accent}` +
      `${spec.palette.muted ? ` muted=${spec.palette.muted}` : ""}`,
  ];
  if (input.elementos?.length) {
    lines.push("ELEMENTOS DETECTADOS NA ARTE (bbox %):",
      input.elementos.slice(0, 20).map((e) =>
        `${e.id}:${e.tipo} "${e.nome}" x${e.bbox.x} y${e.bbox.y} w${e.bbox.w} h${e.bbox.h} ${e.editabilidade}`).join("\n"));
  }
  if (input.selecionada) lines.push(`CAMADA SELECIONADA: ${input.selecionada}`);
  if (input.historico?.length) {
    lines.push("HISTÓRICO RECENTE:",
      ...input.historico.slice(-6).map((m) => `${m.de === "u" ? "usuário" : "copiloto"}: ${m.txt.slice(0, 160)}`));
  }
  lines.push(`PEDIDO: ${input.mensagem}`);
  return lines.join("\n");
}
