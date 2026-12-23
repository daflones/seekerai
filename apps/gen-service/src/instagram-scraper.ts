// Cliente do scraper próprio do Instagram (services/instagram-scraper).

import { isRecord } from "./common.ts";

async function post(path: string, body: Record<string, unknown>, timeoutMs: number): Promise<Response | null> {
  const base = process.env.INSTAGRAM_SCRAPER_URL?.replace(/\/+$/, "");
  const token = process.env.INSTAGRAM_SCRAPER_TOKEN;
  if (!base || !token) return null;
  try {
    const res = await fetch(`${base}${path}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (res.ok) return res;
    console.warn(`[ig] scraper próprio respondeu HTTP ${res.status} em ${path}`);
  } catch (err) {
    console.warn(`[ig] scraper próprio falhou em ${path}:`, err instanceof Error ? err.message : err);
  }
  return null;
}

/** null = não configurado ou falhou: quem chama usa a reserva. */
export async function instagramScraper(
  path: "/profile" | "/media", handle: string,
): Promise<Record<string, unknown> | null> {
  const data: unknown = await (await post(path, { handle }, 25_000))?.json().catch(() => null);
  return isRecord(data) ? data : null;
}

/** Cópia leve (mp4) de um vídeo do Instagram, ou null. */
export async function lightInstagramVideo(url: string): Promise<Uint8Array | null> {
  const bytes = await (await post("/video", { url }, 90_000))?.arrayBuffer().catch(() => null);
  return bytes?.byteLength ? new Uint8Array(bytes) : null;
}
