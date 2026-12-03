// Meta Pixel — helpers client-side. O ID é público (vai no HTML de
// qualquer jeito); pode ser sobrescrito por NEXT_PUBLIC_META_PIXEL_ID.
export const META_PIXEL_ID = process.env.NEXT_PUBLIC_META_PIXEL_ID ?? "1200632425863188";

declare global {
  interface Window {
    fbq?: (...args: unknown[]) => void;
    _fbq?: unknown;
  }
}

export function fbq(...args: unknown[]): void {
  if (typeof window !== "undefined" && typeof window.fbq === "function") {
    window.fbq(...args);
  }
}

/** Dispara um evento padrão do pixel (Purchase, InitiateCheckout etc.).
 *  Envia o MESMO evento pela Conversions API com um event_id compartilhado
 *  — o Meta deduplica pixel+CAPI pelo par (event_name, event_id), então a
 *  cobertura server-side não gera contagem dupla. */
export function trackMeta(event: string, params?: Record<string, unknown>): void {
  const eventId = typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  fbq("track", event, params, { eventID: eventId });
  if (typeof navigator === "undefined") return;
  const payload = JSON.stringify({
    event, event_id: eventId, params: params ?? null,
    url: window.location.href, ...metaCookies(),
  });
  // sendBeacon sobrevive a redirects (ex.: saída pro checkout hospedado).
  const blob = new Blob([payload], { type: "application/json" });
  if (!navigator.sendBeacon?.("/api/meta/event", blob)) {
    void fetch("/api/meta/event", {
      method: "POST", body: payload,
      headers: { "Content-Type": "application/json" }, keepalive: true,
    }).catch(() => null);
  }
}

/** Cookies _fbp/_fbc que o pixel grava — enviados no checkout pra
 *  o evento server-side (CAPI) casar com a sessão do anúncio. */
export function metaCookies(): { fbp?: string; fbc?: string } {
  if (typeof document === "undefined") return {};
  const out: { fbp?: string; fbc?: string } = {};
  for (const part of document.cookie.split(";")) {
    const eq = part.indexOf("=");
    if (eq < 0) continue;
    const key = part.slice(0, eq).trim();
    const val = part.slice(eq + 1).trim();
    if (key === "_fbp") out.fbp = val;
    if (key === "_fbc") out.fbc = val;
  }
  return out;
}
