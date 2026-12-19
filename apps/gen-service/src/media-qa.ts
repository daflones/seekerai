// Curadoria local da mídia real (Instagram/Maps) antes de virar site.
// Roda SEMPRE, com ou sem IA de visão: mede resolução, luz, duplicata
// (aHash) e se a peça parece um post desenhado (texto sobre a foto,
// panfleto, print). A visão continua mandando no "tipo" quando responde;
// estas medidas cobrem quando ela cai e penalizam o hero que ficaria
// borrado ou escuro na tela grande.

/** Medidas de uma imagem — tudo barato (miniatura de 320 px). */
export interface ImgQa {
  width: number;
  height: number;
  /** Luminância média 0–255. */
  luma: number;
  ahash: bigint;
  /** Fração de linhas com muitas transições fortes de luz — legenda
      queimada, panfleto e print de tela sobem; foto limpa fica ~0. */
  textScore: number;
}

/** Abaixo disso a peça vira hero borrado num monitor de 1440 px. */
export const HERO_MIN_WIDTH = 900;
/** Acima disso a peça tem cara de post desenhado (calibrado em 55 fotos
    reais de sites gerados: 16 de 22 peças com texto acima, 3 de 33 fotos
    limpas — letreiro/logo impresso — também; por isso só decide sozinho
    quando a visão não respondeu). */
export const TEXT_SUSPECT = 0.05;
export const TEXT_HEAVY = 0.09;
export const DARK_LUMA = 40;

export async function analyzeImageBytes(bytes: Uint8Array): Promise<ImgQa | null> {
  const sharp = await import("sharp").then((m) => m.default).catch(() => null);
  if (!sharp) return null;
  try {
    const base = sharp(Buffer.from(bytes)).rotate();
    const meta = await base.metadata();
    // EXIF 5–8 = foto girada 90° — largura real é a altura gravada.
    const swap = (meta.orientation ?? 1) >= 5;
    const width = (swap ? meta.height : meta.width) ?? 0;
    const height = (swap ? meta.width : meta.height) ?? 0;
    if (!width || !height) return null;
    const W = 320;
    const { data, info } = await base.clone().greyscale().resize({ width: W }).raw()
      .toBuffer({ resolveWithObject: true });
    const w = info.width, h = info.height;
    let sum = 0;
    for (let i = 0; i < data.length; i++) sum += data[i];
    const luma = sum / data.length;
    // Linhas "de texto": muitas transições horizontais fortes (>80 níveis).
    let textRows = 0;
    for (let y = 0; y < h; y++) {
      let n = 0;
      const row = y * w;
      for (let x = 1; x < w; x++) if (Math.abs(data[row + x] - data[row + x - 1]) > 80) n++;
      if (n / w > 0.06) textRows++;
    }
    const tiny = await base.clone().greyscale().resize(8, 8, { fit: "fill" }).raw().toBuffer();
    const avg = tiny.reduce((a, v) => a + v, 0) / tiny.length;
    let ahash = 0n;
    for (let i = 0; i < 64; i++) if (tiny[i] > avg) ahash |= 1n << BigInt(i);
    return { width, height, luma, ahash, textScore: textRows / h };
  } catch {
    return null;
  }
}

export async function analyzeRemoteImage(url: string): Promise<ImgQa | null> {
  const res = await fetch(url, { signal: AbortSignal.timeout(20_000) }).catch(() => null);
  if (!res?.ok) return null;
  const buf = new Uint8Array(await res.arrayBuffer().catch(() => new ArrayBuffer(0)));
  if (!buf.length || buf.length > 15 * 1024 * 1024) return null;
  return analyzeImageBytes(buf);
}

export type MediaKind = "photo" | "ad" | "graphic";

/** Tipo final da peça: visão manda; sem visão, a medida local decide. */
export function mediaKind(vision: MediaKind | undefined, qa: ImgQa | null | undefined): MediaKind {
  if (vision) return vision;
  return qa && qa.textScore >= TEXT_SUSPECT ? "graphic" : "photo";
}

/** Nota de hero (1–10) ajustada pelo que a tela grande vai mostrar. */
export function heroScore(visionHero: number | undefined, qa: ImgQa | null | undefined): number {
  let s = visionHero ?? 5;
  if (!qa) return s;
  if (qa.width < HERO_MIN_WIDTH) s -= 3;
  if (qa.height / qa.width > 1.6) s -= 1; // frame de reel 9:16 corta mal no desktop
  if (qa.textScore >= TEXT_HEAVY) s -= 2;
  if (qa.luma < DARK_LUMA) s -= 2;
  return s;
}

/** Hero só de foto limpa e nítida quando existir alguma; senão a melhor nota. */
export function pickHero<T extends { url: string; score: number; qa?: ImgQa | null; kind: MediaKind }>(list: T[]): T | null {
  const photos = list.filter((x) => x.kind === "photo");
  const sharpOnes = photos.filter((x) => !x.qa || x.qa.width >= HERO_MIN_WIDTH);
  const pool = sharpOnes.length ? sharpOnes : photos.length ? photos : list;
  return [...pool].sort((a, b) => b.score - a.score)[0] ?? null;
}

/** Foto do próprio negócio boa o bastante pra abrir o site: foto limpa
    (não panfleto/arte), nítida no desktop, com luz e nota de apelo ≥ 5.
    Sem nenhuma assim, o site abre com o acervo visual do nicho e a melhor
    peça fraca fica só de reserva (usada quando o nicho não tem acervo). */
export function isGoodHero(x: { score: number; kind: MediaKind; qa?: ImgQa | null }): boolean {
  if (x.kind !== "photo" || x.score < 5) return false;
  if (!x.qa) return true;
  return x.qa.width >= HERO_MIN_WIDTH && x.qa.luma >= DARK_LUMA && x.qa.textScore < TEXT_HEAVY;
}

/** Foto que pode entrar na galeria: limpa, com luz e sem ser miniatura. */
export const GALLERY_MIN_WIDTH = 480;
export function isGoodGallery(x: { kind: MediaKind; qa?: ImgQa | null }): boolean {
  if (x.kind !== "photo") return false;
  if (!x.qa) return true;
  return x.qa.width >= GALLERY_MIN_WIDTH && x.qa.luma >= DARK_LUMA;
}

/** Relatório de QA da mídia — vai pro debug do job e pro log. */
export function mediaReport(items: { url: string; kind: MediaKind; qa?: ImgQa | null; usado: "hero" | "galeria" | "fora" }[]): Record<string, unknown> {
  const fora = items.filter((x) => x.usado === "fora");
  const hero = items.find((x) => x.usado === "hero");
  return {
    total: items.length,
    fotosLimpas: items.filter((x) => x.kind === "photo").length,
    descartadas: fora.length,
    motivos: fora.map((x) => ({
      url: x.url.slice(0, 120),
      motivo: x.kind !== "photo" ? `post desenhado (${x.kind})`
        : x.qa && x.qa.luma < DARK_LUMA ? "escura"
        : "duplicada",
    })),
    hero: hero ? {
      url: hero.url.slice(0, 120),
      largura: hero.qa?.width ?? null,
      nitidaParaDesktop: hero.qa ? hero.qa.width >= HERO_MIN_WIDTH : null,
    } : null,
  };
}
