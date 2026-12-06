// Schema compartilhado do Intelligent Layer Engine — árvore de
// elementos detectada pelo analyzer (equivalente ao estado do
// router_vlm do ReDesign) e comandos tipados do copiloto.
import { z } from "zod";

// ── Elemento detectado ──────────────────────────────────────
// bbox em % do canvas (mesmo sistema de coordenadas do ArtLayer).

export const elementTypes = ["texto", "imagem", "forma", "logo", "pessoa", "produto", "fundo", "efeito"] as const;
export type ElementType = (typeof elementTypes)[number];

export const elementActions = ["extrair", "editar", "remover", "recriar", "manter"] as const;
export type ElementAction = (typeof elementActions)[number];

export const artElementSchema = z.object({
  id: z.string().regex(/^[a-z0-9_-]{1,40}$/i),
  tipo: z.enum(elementTypes),
  nome: z.string().max(60),
  papel: z.string().max(40).default(""),            // título, cta, selo…
  descricao: z.string().max(240).default(""),
  bbox: z.object({
    x: z.number().min(-20).max(120),
    y: z.number().min(-20).max(120),
    w: z.number().min(1).max(140),
    h: z.number().min(1).max(140),
  }),
  confianca: z.number().min(0).max(1).default(0.5),
  // Como o elemento pode virar/editar como camada:
  // "tipado"  → reconstruível como camada nativa (texto/forma simples)
  // "raster"  → só como imagem recortada/gerada
  // "fundo"   → parte do fundo — remoção exige recuperação generativa
  editabilidade: z.enum(["tipado", "raster", "fundo"]).default("raster"),
  acao_sugerida: z.enum(elementActions).default("manter"),
  // Tipografia estimada (quando tipo === "texto")
  texto: z.string().max(600).optional(),
  cor: z.string().max(40).optional(),
  tamanho_px: z.number().min(6).max(400).optional(),
  peso: z.number().min(100).max(900).optional(),
  alinhamento: z.enum(["left", "center", "right"]).optional(),
  caixa_alta: z.boolean().optional(),
  fonte_sugerida: z.string().max(60).optional(),
});

export type ArtElement = z.infer<typeof artElementSchema>;

export const artAnalysisSchema = z.object({
  resumo: z.string().max(400).default(""),
  elementos: z.array(artElementSchema).max(40),
  avisos: z.array(z.string().max(200)).max(10).default([]),
});

export type ArtAnalysis = z.infer<typeof artAnalysisSchema>;

/** Análise cacheada em meta.analise — chaveada pela URL da arte. */
export interface CachedAnalysis extends ArtAnalysis {
  art_url: string;
  modelo: string;
  ts: number;
}

// ── Comandos do copiloto (tool registry adaptado) ───────────
// O copiloto NÃO gera spec livre: devolve uma lista de comandos
// validados que são aplicados como transação atômica.

const pct = (lo: number, hi: number) => z.number().min(lo).max(hi);

export const copilotOps = [
  "set_text", "set_layer", "move_layer", "resize_layer", "rotate_layer",
  "set_opacity", "hide_layer", "show_layer", "remove_layer", "duplicate_layer",
  "reorder_layer", "add_text", "add_shape", "set_palette", "set_slide_bg",
] as const;

const layerRef = z.object({ layer: z.string().min(1).max(60) })
  .describe("id da camada alvo");

export const copilotCommandSchema = z.discriminatedUnion("op", [
  layerRef.extend({ op: z.literal("set_text"), text: z.string().max(600) }),
  layerRef.extend({ op: z.literal("set_layer"), patch: z.record(z.string(), z.unknown()) }),
  layerRef.extend({ op: z.literal("move_layer"), x: pct(-20, 120).optional(), y: pct(-20, 120).optional() }),
  layerRef.extend({ op: z.literal("resize_layer"), w: pct(2, 140).optional(), h: pct(1, 140).optional() }),
  layerRef.extend({ op: z.literal("rotate_layer"), rotation: z.number().min(-30).max(30) }),
  layerRef.extend({ op: z.literal("set_opacity"), opacity: z.number().min(0).max(1) }),
  layerRef.extend({ op: z.literal("hide_layer") }),
  layerRef.extend({ op: z.literal("show_layer") }),
  layerRef.extend({ op: z.literal("remove_layer") }),
  layerRef.extend({ op: z.literal("duplicate_layer") }),
  layerRef.extend({ op: z.literal("reorder_layer"), dir: z.enum(["up", "down", "top", "bottom"]) }),
  z.object({
    op: z.literal("add_text"), slide: z.number().int().min(0).max(9).default(0),
    text: z.string().max(600), x: pct(-20, 120).default(7), y: pct(-20, 120).default(50),
    w: pct(2, 140).default(80), size: z.number().min(10).max(220).default(36),
    weight: z.number().min(300).max(900).optional(), color: z.string().max(40).optional(),
    align: z.enum(["left", "center", "right"]).optional(),
    role: z.enum(["brand", "kicker", "title", "subtitle", "body", "badge", "cta", "foot"]).optional(),
  }),
  z.object({
    op: z.literal("add_shape"), slide: z.number().int().min(0).max(9).default(0),
    shape: z.enum(["rect", "pill", "circle", "line"]).default("rect"),
    x: pct(-20, 120).default(7), y: pct(-20, 120).default(50),
    w: pct(2, 140).default(40), h: pct(1, 140).optional(),
    fill: z.string().max(160).optional(), radius: z.number().min(0).max(500).optional(),
  }),
  z.object({
    op: z.literal("set_palette"), slide: z.number().int().min(0).max(9).optional(),
    bg: z.string().max(160).optional(), fg: z.string().max(160).optional(),
    accent: z.string().max(160).optional(), muted: z.string().max(160).optional(),
    surface: z.string().max(160).optional(),
  }),
  z.object({ op: z.literal("set_slide_bg"), slide: z.number().int().min(0).max(9).default(0), bg: z.string().max(160) }),
]);

export type CopilotCommand = z.infer<typeof copilotCommandSchema>;

/** Pedido generativo — quando o copiloto decide que a edição exige
 * regeneração de pixels (foto, efeito, fundo). O cliente cobra/envia
 * pelo fluxo normal (runRefinePost) após confirmação. */
export const copilotReplySchema = z.object({
  mensagem: z.string().max(1200),
  comandos: z.array(copilotCommandSchema).max(24).default([]),
  generativo: z.object({
    instrucao: z.string().max(800),
    modo: z.enum(["pontual", "refino"]).default("pontual"),
    motivo: z.string().max(300).default(""),
  }).optional(),
});

export type CopilotReply = z.infer<typeof copilotReplySchema>;
