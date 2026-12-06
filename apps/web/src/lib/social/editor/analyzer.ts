import "server-only";

// Analyzer multimodal — o "router" do Intelligent Layer Engine.
// Uma chamada de visão sobre a arte devolve a árvore de elementos
// (bbox %, papel, tipografia estimada, editabilidade) que alimenta
// o overlay do editor, a conversão elemento→camada e o copiloto.
// Cacheada em meta.analise por art_url — rerodar custa outra análise.
import { getAppSetting, parseJson, visionDescribe } from "../ai";
import { analyzerPrompt } from "./prompts";
import { artAnalysisSchema, type ArtAnalysis, type CachedAnalysis } from "./schema";

export interface AnalysisResult {
  analysis: ArtAnalysis;
  modelo: string;
  diag: string[];
}

/** Verificação determinística pós-análise: dedup de ids, bbox sana,
 * e sobreposições suspeitas viram avisos (equivalente aos guards de
 * integridade/cobertura do ReDesign). */
export function verifyAnalysis(a: ArtAnalysis): ArtAnalysis {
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
  return { ...a, elementos, avisos: [...new Set(avisos)].slice(0, 10) };
}

export async function analyzeArtwork(artUrl: string, formato: string, diag?: string[]): Promise<AnalysisResult | null> {
  const model = (await getAppSetting("social_modelo_analise", "")) || undefined;
  const r = await visionDescribe(analyzerPrompt(formato), [artUrl], 3200, model, true, diag);
  if (!r?.content) return null;
  const raw = parseJson<unknown>(r.content);
  const parsed = artAnalysisSchema.safeParse(raw);
  if (!parsed.success) {
    diag?.push(`${r.modelo.replace(/^.*\//, "")}: schema rejeitou (${parsed.error.issues.slice(0, 3).map((i) => i.path.join(".")).join(", ") || "?"})`);
    return null;
  }
  return { analysis: verifyAnalysis(parsed.data), modelo: r.modelo, diag: diag ?? [] };
}

export function cachedAnalysis(meta: Record<string, unknown> | null | undefined, artUrl: string): CachedAnalysis | null {
  const a = meta?.analise;
  if (!a || typeof a !== "object") return null;
  const c = a as CachedAnalysis;
  return c.art_url === artUrl && Array.isArray(c.elementos) ? c : null;
}
