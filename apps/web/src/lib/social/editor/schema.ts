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

// Coerção tolerante — modelos de visão devolvem números como
// string, null, ou levemente fora de faixa; clamp em vez de rejeitar.
const cnum = (lo: number, hi: number, fb?: number) =>
  z.preprocess(
    (v) => {
      const n = typeof v === "string" ? parseFloat(v.replace(",", ".")) : v;
      if (typeof n === "number" && Number.isFinite(n)) return Math.min(hi, Math.max(lo, n));
      return fb;
    },
    z.number().min(lo).max(hi).optional(),
  );

const cbool = z.preprocess(
  (v) => (v === "true" || v === "sim" ? true : v === "false" || v === "não" || v === "nao" ? false : v),
  z.boolean().optional(),
);

const cstr = (max: number, fb = "") =>
  z.preprocess((v) => (typeof v === "number" ? String(v) : v), z.string().max(max).default(fb));

const cenum = <T extends readonly [string, ...string[]]>(vals: T, fb: T[number]) =>
  z.preprocess(
    (v) => (vals as readonly string[]).includes(String(v)) ? v : fb,
    z.enum(vals).default(fb as T[number]),
  );

const bboxSchema = z.preprocess(
  // Aceita {x,y,w,h}, {x,y,width,height}, [x,y,w,h], {left,top,width,height}
  (v) => {
    if (Array.isArray(v) && v.length >= 4) return { x: v[0], y: v[1], w: v[2], h: v[3] };
    if (v && typeof v === "object") {
      const o = v as Record<string, unknown>;
      return { x: o.x ?? o.left ?? 0, y: o.y ?? o.top ?? 0, w: o.w ?? o.width ?? 10, h: o.h ?? o.height ?? 10 };
    }
    return v;
  },
  z.object({
    x: cnum(-20, 120, 0) as z.ZodType<number>,
    y: cnum(-20, 120, 0) as z.ZodType<number>,
    w: cnum(1, 140, 10) as z.ZodType<number>,
    h: cnum(1, 140, 10) as z.ZodType<number>,
  }),
);

export const artElementSchema = z.object({
  id: z.preprocess(
    (v) => (typeof v === "string" && /^[a-z0-9_-]{1,40}$/i.test(v) ? v : `e${Math.random().toString(36).slice(2, 7)}`),
    z.string(),
  ),
  tipo: cenum(elementTypes, "imagem"),
  nome: cstr(60, "elemento"),
  papel: cstr(40),                              // título, cta, selo…
  descricao: cstr(240),
  bbox: bboxSchema,
  confianca: cnum(0, 1, 0.5) as z.ZodType<number>,
  // Como o elemento pode virar/editar como camada:
  // "tipado"  → reconstruível como camada nativa (texto/forma simples)
  // "raster"  → só como imagem recortada/gerada
  // "fundo"   → parte do fundo — remoção exige recuperação generativa
  editabilidade: cenum(["tipado", "raster", "fundo"] as const, "raster"),
  acao_sugerida: cenum(elementActions, "manter"),
  grupo: z.string().max(60).optional(), // agrupa runs/elementos relacionados
  ordem_z: cnum(0, 60),
  rotacao: cnum(-30, 30),
  // Tipografia estimada (quando tipo === "texto")
  texto: z.string().max(600).optional(),
  cor: z.string().max(40).optional(),
  tamanho_px: cnum(6, 400),
  peso: cnum(100, 900),
  estilo: cenum(["normal", "italico", "obliquo"] as const, "normal").optional(),
  alinhamento: z.preprocess(
    (v) => (["left", "center", "right"].includes(String(v)) ? v : undefined),
    z.enum(["left", "center", "right"]).optional(),
  ),
  caixa_alta: cbool,
  espacamento: cnum(-4, 40),      // letterSpacing px @1080
  entrelinhas: cnum(0.8, 3),      // lineHeight razão
  contorno: z.string().max(60).optional(),   // stroke "2px #000" aproximado
  sombra: z.string().max(60).optional(),     // "x y blur cor"
  fonte_sugerida: z.string().max(60).optional(),
  fontes_alternativas: z.array(z.string().max(60)).max(4).optional(),
});

export type ArtElement = z.infer<typeof artElementSchema>;

export const artAnalysisSchema = z.object({
  resumo: z.string().max(400).default(""),
  elementos: z.array(z.unknown()).max(40).default([]),
  avisos: z.array(z.string().max(200)).max(10).default([]),
}).transform((a) => ({
  ...a,
  // Elemento inválido é descartado, não derruba a análise inteira.
  elementos: a.elementos
    .map((e) => artElementSchema.safeParse(e))
    .filter((r) => r.success)
    .map((r) => r.data),
}));

export type ArtAnalysis = z.infer<typeof artAnalysisSchema>;

/** Análise cacheada em meta.analise — chaveada pela URL da arte +
 * versão do analyzer (`an_v`); `diag`/`raw` são diagnóstico admin. */
export interface CachedAnalysis extends ArtAnalysis {
  art_url: string;
  modelo: string;
  ts: number;
  an_v?: number;
  diag?: Record<string, unknown>;
  raw?: string;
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
  /** Proposta de extrair um elemento detectado para camada editável. */
  extracao: z.object({
    elementoId: z.string().min(1).max(60),
    motivo: z.string().max(300).default(""),
  }).optional(),
  generativo: z.object({
    instrucao: z.string().max(800),
    modo: z.enum(["pontual", "refino"]).default("pontual"),
    motivo: z.string().max(300).default(""),
  }).optional(),
});

export type CopilotReply = z.infer<typeof copilotReplySchema>;
