// Cliente do scraper próprio do Google Maps (services/maps-scraper).

import { isRecord } from "./common.ts";

/** null = não configurado ou falhou: quem chama usa a reserva. */
export async function mapsScraper(
  path: "/maps" | "/place", body: Record<string, unknown>,
): Promise<Record<string, unknown> | null> {
  const base = process.env.MAPS_SCRAPER_URL?.replace(/\/+$/, "");
  const token = process.env.MAPS_SCRAPER_TOKEN;
  if (!base || !token) return null;
  try {
    const res = await fetch(`${base}${path}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(12_000),
    });
    const data: unknown = await res.json();
    if (res.ok && isRecord(data)) return data;
    console.warn(`[maps] scraper próprio respondeu HTTP ${res.status} em ${path}`);
  } catch (err) {
    console.warn(`[maps] scraper próprio falhou em ${path}:`, err instanceof Error ? err.message : err);
  }
  return null;
}
