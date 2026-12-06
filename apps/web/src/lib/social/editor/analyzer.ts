import "server-only";

// Analyzer multimodal — o "router" do Intelligent Layer Engine.
// Uma chamada de visão sobre a arte devolve a árvore de elementos
// (bbox %, papel, tipografia estimada, editabilidade) que alimenta
// o overlay do editor, a conversão elemento→camada e o copiloto.
// Cacheada em meta.analise por art_url — rerodar custa outra análise.
import { getAppSetting, parseJson, visionDescribe } from "../ai";
import { analyzerPrompt, type BrandCtx } from "./prompts";
import { artAnalysisSchema, type ArtAnalysis, type CachedAnalysis } from "./schema";

export interface AnalysisResult {
  analysis: ArtAnalysis;
  modelo: string;
  diag: string[];
  /** Contagens para diagnóstico (meta.analise.diag). */
  stats: { recebidos: number; validados: number; descartados: number };
  /** Resposta bruta do modelo (truncada — diagnóstico admin). */
  raw: string;
}

/** Versão do analyzer (prompt+schema+verificação) — o cache só vale
 * para a mesma versão; análises de versões antigas não são
 * apresentadas como novas (§6). */
export const ANALYZER_V = 2;

/** Verificação determinística pós-análise: dedup de ids, bbox sana,
 * sobreposições suspeitas E cobertura de composição (equivalente aos
 * guards de integridade/cobertura do ReDesign, §8). O contexto UCF é
 * alerta de omissão — nunca autoriza inventar elementos. */
export function verifyAnalysis(a: ArtAnalysis, expected?: { textos?: number }): ArtAnalysis {
  const seen = new Set<string>();
  const elementos = a.elementos.filter((e) => {
    if (seen.has(e.id)) return false;
    seen.add(e.id);
    return true;
  });
  const avisos = [...a.avisos];
  const boxes = elementos.filter((e) => e.tipo !== "fundo" && e.tipo !== "efeito");
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const A = boxes[i].bbox, B = boxes[j].bbox;
      const ox = Math.max(0, Math.min(A.x + A.w, B.x + B.w) - Math.max(A.x, B.x));
      const oy = Math.max(0, Math.min(A.y + A.h, B.y + B.h) - Math.max(A.y, B.y));
      const menor = Math.min(A.w * A.h, B.w * B.h);
      if (menor > 0 && (ox * oy) / menor > 0.85 && boxes[i].tipo === boxes[j].tipo) {
        avisos.push(`possível duplicidade: ${boxes[i].id} ≈ ${boxes[j].id}`);
      }
    }
  }
  // Cobertura: copy planejada sem elementos texto → omissão provável.
  const textos = elementos.filter((e) => e.tipo === "texto");
  if ((expected?.textos ?? 0) > 0 && !textos.length) {
    avisos.push("análise possivelmente incompleta: a peça tinha copy planejada e nenhum texto foi detectado");
  }
  // Um único objeto fotográfico não é decomposição de peça complexa.
  if (boxes.length <= 1) {
    avisos.push("cobertura baixa: quase nenhum elemento de design detectado — a análise pode estar incompleta");
  }
  // Área útil coberta pelos elementos não-fundo.
  const area = boxes.reduce((s, e) => s + Math.min(100, Math.max(0, e.bbox.w)) * Math.min(100, Math.max(0, e.bbox.h)) / 100, 0);
  if (boxes.length > 1 && area < 6) {
    avisos.push("cobertura baixa: elementos cobrem <6% do canvas");
  }
  return { ...a, elementos, avisos: [...new Set(avisos)].slice(0, 10) };
}

/** Casa a família sugerida pelo vision com uma fonte do catálogo
 * renderizável — matching por substring normalizado nos dois sentidos
 * (fontstyle_reconstruct do ReDesign). Retorna a própria string se já
 * for uma fonte válida; null se nada casar. */
export function mapFontToCatalog(sugerida: string | null | undefined, catalog: readonly string[]): string | null {
  if (!sugerida) return null;
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
  const alvo = norm(sugerida);
  for (const f of catalog) {
    const nf = norm(f);
    if (nf === alvo) return f;
  }
  for (const f of catalog) {
    const nf = norm(f);
    if (nf.length >= 4 && (alvo.includes(nf) || nf.includes(alvo))) return f;
  }
  return null;
}

export async function analyzeArtwork(artUrl: string, formato: string, ctx?: BrandCtx, diag?: string[]): Promise<AnalysisResult | null> {
  const model = (await getAppSetting("social_modelo_analise", "")) || undefined;
  // 4096: inventário + tipografia enriquecida cabem sem truncar o JSON.
  const r = await visionDescribe(analyzerPrompt(formato, ctx), [artUrl], 4096, model, true, diag);
  if (!r?.content) return null;
  const raw = parseJson<Record<string, unknown>>(r.content);
  const parsed = artAnalysisSchema.safeParse(raw);
  if (!parsed.success) {
    diag?.push(`${r.modelo.replace(/^.*\//, "")}: schema rejeitou (${parsed.error.issues.slice(0, 3).map((i) => i.path.join(".")).join(", ") || "?"})`);
    return null;
  }
  const recebidos = Array.isArray(raw?.elementos) ? raw.elementos.length : 0;
  // Fonte sugerida → catálogo real (fonte real quando já bate).
  const catalog = ctx?.artFonts ?? [];
  const analysis = verifyAnalysis(parsed.data, { textos: ctx?.textosPlanejados?.length ?? 0 });
  for (const e of analysis.elementos) {
    if (e.tipo === "texto" && e.fonte_sugerida) {
      const m = mapFontToCatalog(e.fonte_sugerida, catalog)
        ?? (e.fontes_alternativas ?? []).map((f) => mapFontToCatalog(f, catalog)).find(Boolean);
      if (m) e.fonte_sugerida = m;
    }
  }
  return {
    analysis, modelo: r.modelo, diag: diag ?? [],
    stats: { recebidos, validados: analysis.elementos.length, descartados: Math.max(0, recebidos - analysis.elementos.length) },
    raw: r.content.slice(0, 3000),
  };
}

export function cachedAnalysis(meta: Record<string, unknown> | null | undefined, artUrl: string): CachedAnalysis | null {
  const a = meta?.analise;
  if (!a || typeof a !== "object") return null;
  const c = a as CachedAnalysis;
  // Versão do analyzer faz parte da chave — análise de schema antigo
  // não é apresentada como produzida pelo schema novo.
  if ((c.an_v ?? 1) !== ANALYZER_V) return null;
  return c.art_url === artUrl && Array.isArray(c.elementos) ? c : null;
}
