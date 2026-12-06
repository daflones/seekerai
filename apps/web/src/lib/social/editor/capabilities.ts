// Intelligent Layer Editor — capacidades do documento.
// Fonte única para decidir o que o editor pode fazer com um post,
// usada pela rota layerize, pelo analyzer e pela UI. Inspirado no
// router do ReDesign: antes de qualquer operação, classifique o
// documento — cada classe segue um caminho de edição distinto.

export type DocKind =
  | "native"      // spec tipado desde a origem (template/satori/composite manual)
  | "raster"      // PNG/JPG único sem spec — gen/ucf/intent antes da conversão
  | "partial"     // raster com spec_editavel derivado (layerize/analyzer/extract)
  | "protected";  // contém refs protegidas (permite_ia=false / engine composite)

export interface DocCaps {
  kind: DocKind;
  engine: string;
  /** Já tem spec tipado editável (nativo ou derivado). */
  editable: boolean;
  /** Pode rodar decomposição automática (layerize/analyzer). */
  canLayerize: boolean;
  /** Pode receber edição generativa (runRefinePost / layer-edit). */
  canGenerativeEdit: boolean;
  /** Tem refs protegidas — generativo vira instrução de fidelidade, nunca extrator. */
  hasProtectedRefs: boolean;
  /** Versão atual (meta.versoes) — -1 quando sem histórico. */
  versaoAtual: number;
  provider?: string;
  warnings: string[];
}

interface PostLike {
  engine?: unknown;
  spec?: unknown;
  meta?: unknown;
}

export function resolveDocCaps(post: PostLike | null | undefined): DocCaps {
  const meta = (post?.meta && typeof post.meta === "object" ? post.meta : {}) as Record<string, unknown>;
  const engine = String(meta.engine ?? "template");
  const specEditavel = Boolean(meta.spec_editavel);
  const nativeSpec = Boolean(post?.spec && typeof post.spec === "object");
  const hasProtectedRefs = Boolean(meta.tem_refs_protegidas) || engine === "composite";
  const versoes = Array.isArray(meta.versoes) ? meta.versoes : [];
  const versaoAtual = typeof meta.versao_atual === "number" ? meta.versao_atual : (versoes.length ? versoes.length - 1 : -1);
  const rasterEngine = ["gen", "ucf", "intent"].includes(engine);

  let kind: DocKind;
  if (hasProtectedRefs) kind = "protected";
  else if (specEditavel) kind = "partial";
  else if (rasterEngine) kind = "raster";
  else kind = nativeSpec ? "native" : "raster";

  return {
    kind,
    engine,
    editable: kind === "native" || kind === "partial" || (hasProtectedRefs && specEditavel),
    canLayerize: !hasProtectedRefs && !specEditavel && rasterEngine,
    canGenerativeEdit: true, // refs protegidas viram constraints, não bloqueio
    hasProtectedRefs,
    versaoAtual,
    provider: typeof meta.layer_provider === "string" ? meta.layer_provider : undefined,
    warnings: Array.isArray(meta.layer_warnings) ? meta.layer_warnings.map(String).slice(0, 6) : [],
  };
}
