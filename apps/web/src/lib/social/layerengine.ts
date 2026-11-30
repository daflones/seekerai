import "server-only";

// Client do SeekerAI Layer Engine (services/layer-engine — FastAPI).
// Modo leve: OCR + inpaint em CPU. Modo completo: Qwen-Image-Layered em GPU.
// Sem serviço configurado (LAYER_ENGINE_URL) tudo devolve null — o caller
// cai no próximo provedor da cadeia.
import { getSecret } from "./ai";

export interface EngineTextBlock {
  text: string; x: number; y: number; w: number; h: number;
  rotation?: number; role?: string | null; color?: string | null;
  size_px?: number | null; weight?: number | null; align?: string | null;
  confidence?: number;
}

export interface EngineExtractText {
  base_image_b64: string | null;
  texts: EngineTextBlock[];
  ocr_provider: string;
  inpaint_provider: string;
  image_w: number; image_h: number;
  warnings: string[];
}

export interface EngineRasterLayer { name: string; image_b64: string; coverage: number }
export interface EngineExtractFull {
  layers: EngineRasterLayer[]; texts: EngineTextBlock[]; warnings: string[];
}

export interface EngineHealth {
  ok: boolean; paddle: boolean; rapidocr: boolean;
  lama: boolean; qwen: boolean; gpu: boolean; vram_gb: number | null;
}

async function base(): Promise<{ url: string; token: string } | null> {
  const url = await getSecret("LAYER_ENGINE_URL") ?? process.env.LAYER_ENGINE_URL;
  if (!url) return null;
  const token = await getSecret("LAYER_ENGINE_TOKEN") ?? process.env.LAYER_ENGINE_TOKEN ?? "";
  return { url: url.replace(/\/$/, ""), token };
}

export async function layerEngineHealth(): Promise<EngineHealth | null> {
  const b = await base();
  if (!b) return null;
  const res = await fetch(`${b.url}/health`, { signal: AbortSignal.timeout(8_000) }).catch(() => null);
  if (!res?.ok) return null;
  return (await res.json().catch(() => null)) as EngineHealth | null;
}

async function postFile<T>(path: string, image: Buffer, extra: Record<string, string>, timeoutMs = 120_000): Promise<T | null> {
  const b = await base();
  if (!b) return null;
  const form = new FormData();
  form.append("file", new Blob([new Uint8Array(image)], { type: "image/png" }), "art.png");
  if (b.token) form.append("token", b.token);
  for (const [k, v] of Object.entries(extra)) form.append(k, v);
  const res = await fetch(`${b.url}${path}`, {
    method: "POST", body: form, signal: AbortSignal.timeout(timeoutMs),
  }).catch(() => null);
  if (!res?.ok) return null;
  return (await res.json().catch(() => null)) as T | null;
}

/** Modo leve: base sem texto + blocos tipográficos estimados. */
export async function engineExtractText(image: Buffer): Promise<EngineExtractText | null> {
  return postFile<EngineExtractText>("/layers/extract-text", image, {}, 120_000);
}

/** Modo completo: camadas RGBA do Qwen-Image-Layered. */
export async function engineExtractFull(image: Buffer, layers = 4): Promise<EngineExtractFull | null> {
  return postFile<EngineExtractFull>("/layers/extract", image, { layers: String(layers) }, 300_000);
}
