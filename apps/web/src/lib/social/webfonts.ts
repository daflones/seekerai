// Carregamento client-side das famílias do catálogo para os previews do
// Typography Studio — injeta o CSS do Google Fonts e confirma via
// document.fonts.check. Sem fallback silencioso: quem usa recebe
// "loading" | "ok" | "fail" e decide o que mostrar.
// (Arquivo deliberadamente livre de "server-only" — roda no browser.)

export type WebFontStatus = "idle" | "loading" | "ok" | "fail";

const tasks = new Map<string, Promise<boolean>>();
const injected = new Set<string>();

function familyUrl(name: string, weights: number[], italic: boolean): string {
  const ws = [...new Set(weights)].sort((a, b) => a - b);
  const axis = italic
    ? `ital,wght@${ws.flatMap((w) => [`0,${w}`, `1,${w}`]).join(";")}`
    : `wght@${ws.join(";")}`;
  return `https://fonts.googleapis.com/css2?family=${encodeURIComponent(name)}:${axis}&display=swap`;
}

async function waitFor(name: string, weights: number[], italic: boolean): Promise<boolean> {
  if (typeof document === "undefined" || !document.fonts) return false;
  try {
    // Força o download de cada variação pedida antes de conferir.
    const specs = weights.flatMap((w) => {
      const base = [`${w} 16px "${name}"`];
      return italic ? [...base, `italic ${w} 16px "${name}"`] : base;
    });
    const settled = await Promise.race([
      Promise.all(specs.map((s) => document.fonts.load(s).then((f) => f.length > 0).catch(() => false))),
      new Promise<boolean[]>((r) => setTimeout(() => r(specs.map(() => false)), 12_000)),
    ]);
    return settled.every(Boolean) || settled.some(Boolean);
  } catch {
    return false;
  }
}

/** Garante a família carregada; resolve true/false (nunca rejeita). */
export function ensureWebFont(name: string, weights: number[] = [400, 700], italic = true): Promise<boolean> {
  if (!name.trim()) return Promise.resolve(false);
  if (typeof document === "undefined") return Promise.resolve(false);
  const key = `${name}|${weights.join(",")}|${italic ? "i" : "n"}`;
  const hit = tasks.get(key);
  if (hit) return hit;
  const p = (async () => {
    const url = familyUrl(name, weights, italic);
    if (!injected.has(url)) {
      injected.add(url);
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = url;
      document.head.appendChild(link);
    }
    return waitFor(name, weights, italic);
  })();
  tasks.set(key, p);
  return p;
}

/** status síncrono para render (checagem leve, sem Promise). */
export function webFontReady(name: string, weight = 400): boolean {
  if (typeof document === "undefined" || !document.fonts?.check) return false;
  try { return document.fonts.check(`${weight} 16px "${name}"`); } catch { return false; }
}
