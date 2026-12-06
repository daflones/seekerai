// Logo Engine V2 — núcleo determinístico de análise, extração, variantes,
// posicionamento e validação de logotipos. Tudo local (sharp + buffers),
// sem IA e sem chamadas pagas — testável em fixtures sintéticas.

import sharp from "sharp";

export interface Raster { data: Uint8Array; width: number; height: number; channels: number }
export interface BgModel { color: number[]; uniform: number; variance: number }

const px = (r: Raster, x: number, y: number) => {
  const i = (y * r.width + x) * r.channels;
  return [r.data[i], r.data[i + 1], r.data[i + 2], r.data[i + 3] ?? 255];
};
const dist3 = (a: number[], b: number[]) =>
  Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);
const luma = (c: number[]) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const hex = (c: number[]) => "#" + c.slice(0, 3).map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");

// ── Análise do raster ────────────────────────────────────────

/** Estatísticas da faixa de borda — define o modelo do fundo. */
export function borderStats(r: Raster, bandFrac = 0.07): {
  dominant: number[]; uniform: number; variance: number; colors: number;
} {
  const band = Math.max(2, Math.round(Math.min(r.width, r.height) * bandFrac));
  const buckets = new Map<number, { c: number[]; n: number }>();
  let total = 0;
  for (let y = 0; y < r.height; y += 2) {
    for (let x = 0; x < r.width; x += 2) {
      if (x >= band && x < r.width - band && y >= band && y < r.height - band) continue;
      const [cr, cg, cb, ca] = px(r, x, y);
      if (ca < 30) continue; // já transparente não define cor de fundo
      const key = ((cr >> 4) << 8) | ((cg >> 4) << 4) | (cb >> 4);
      const b = buckets.get(key) ?? { c: [0, 0, 0], n: 0 };
      b.c[0] += cr; b.c[1] += cg; b.c[2] += cb; b.n++; total++;
      buckets.set(key, b);
    }
  }
  if (!total) return { dominant: [255, 255, 255], uniform: 0, variance: 0, colors: 0 };
  const top = [...buckets.values()].sort((a, b) => b.n - a.n);
  const dom = top[0].c.map((v) => v / top[0].n);
  // uniformidade: quanto da borda está perto da cor dominante
  let ok = 0, dev = 0;
  for (let y = 0; y < r.height; y += 2) {
    for (let x = 0; x < r.width; x += 2) {
      if (x >= band && x < r.width - band && y >= band && y < r.height - band) continue;
      const p = px(r, x, y);
      if (p[3] < 30) { total--; continue; }
      const d = dist3(p, dom);
      if (d <= 40) ok++;
      dev += d;
    }
  }
  return {
    dominant: dom,
    uniform: total ? ok / total : 0,
    variance: total ? dev / total : 0,
    colors: buckets.size,
  };
}

/** Alpha real vs. falso: quantifica pixels translúcidos na borda E no
 * interior (o "quadrado branco dentro da marca" só aparece no interior). */
export function alphaStats(r: Raster): {
  borderAlpha: number; interiorAlpha: number; opaque: number; real: boolean;
} {
  const band = Math.max(2, Math.round(Math.min(r.width, r.height) * 0.06));
  let bT = 0, bA = 0, iT = 0, iA = 0;
  for (let y = 0; y < r.height; y += 2) {
    for (let x = 0; x < r.width; x += 2) {
      const a = px(r, x, y)[3];
      const border = !(x >= band && x < r.width - band && y >= band && y < r.height - band);
      if (border) { bT++; if (a < 250) bA++; }
      else { iT++; if (a < 250) iA++; }
    }
  }
  return {
    borderAlpha: bT ? bA / bT : 0,
    interiorAlpha: iT ? iA / iT : 0,
    opaque: iT ? (iT - iA) / iT : 1,
    real: (bT ? bA / bT : 0) > 0.02 || (iT ? iA / iT : 0) > 0.02,
  };
}

/** Contagem de cores distintas (quantizada) dos pixels opacos — separa
 * logos planas (poucas cores) de fotos (milhares). */
export function colorCount(r: Raster): { distinct: number; entropy: number } {
  const buckets = new Map<number, number>();
  let opaque = 0;
  for (let i = 0; i + 3 < r.data.length; i += r.channels * 4) {
    if (r.data[i + 3] < 128) continue;
    opaque++;
    const key = ((r.data[i] >> 4) << 8) | ((r.data[i + 1] >> 4) << 4) | (r.data[i + 2] >> 4);
    buckets.set(key, (buckets.get(key) ?? 0) + 1);
  }
  if (!opaque) return { distinct: 0, entropy: 0 };
  let ent = 0;
  for (const n of buckets.values()) { const p = n / opaque; ent -= p * Math.log2(p); }
  return { distinct: buckets.size, entropy: ent };
}

export type LogoKind =
  | "isolada_transparente"   // já tem alpha real → tratar leve
  | "isolada_solido"         // fundo sólido uniforme → floodfill
  | "isolada_gradiente"      // fundo gradiente suave → floodfill tolerância alta
  | "contida"                // dentro de arte/foto → crop + reanálise
  | "complexa";              // sem fundo dominante → não remover a força

export function classifyRaster(r: Raster, border: BgModel, alpha: ReturnType<typeof alphaStats>): LogoKind {
  if (alpha.real && alpha.borderAlpha > 0.05) return "isolada_transparente";
  if (border.uniform >= 0.9 && border.variance <= 24) return "isolada_solido";
  if (border.uniform >= 0.62 && border.variance <= 90) return "isolada_gradiente";
  return "complexa";
}

// ── Extração adaptativa ──────────────────────────────────────

/** Flood-fill 4-vizinhos a partir das bordas: só pixels ALCANÇÁVEIS pela
 * borda dentro da tolerância viram transparentes — regiões internas de
 * cor parecida (texto branco dentro da marca) NUNCA são removidas.
 * Resolve o "quadrado branco" e preserva partes da marca com cor de fundo. */
function floodFillFromBorder(r: Raster, bg: number[], tol: number): Uint8Array {
  const W = r.width, H = r.height, ch = r.channels;
  const filled = new Uint8Array(W * H);
  const queue = new Int32Array(W * H);
  let head = 0, tail = 0;
  const tryPush = (x: number, y: number) => {
    const i = y * W + x;
    if (filled[i]) return;
    const p = px(r, x, y);
    if (p[3] < 20) { filled[i] = 1; queue[tail++] = i; return; } // já transparente: propaga
    if (dist3(p, bg) <= tol) { filled[i] = 1; queue[tail++] = i; }
  };
  for (let x = 0; x < W; x++) { tryPush(x, 0); tryPush(x, H - 1); }
  for (let y = 0; y < H; y++) { tryPush(0, y); tryPush(W - 1, y); }
  while (head < tail) {
    const i = queue[head++];
    const x = i % W, y = (i / W) | 0;
    if (x > 0) tryPush(x - 1, y);
    if (x < W - 1) tryPush(x + 1, y);
    if (y > 0) tryPush(x, y - 1);
    if (y < H - 1) tryPush(x, y + 1);
  }
  return filled;
}

/** Borda suave: pixels não preenchidos adjacentes ao fundo com delta no
 * intervalo (tol, tol+soft] ganham alpha parcial + descontaminação da cor
 * do fundo — elimina serrilhado e halo numa só passada. */
function softenEdges(r: Raster, filled: Uint8Array, bg: number[], tol: number, soft: number): void {
  const W = r.width, H = r.height, ch = r.channels;
  const mark = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H && !filled[y * W + x] && r.data[(y * W + x) * ch + 3] > 20;
  const nearFill = (x: number, y: number) =>
    (x > 0 && filled[y * W + x - 1]) || (x < W - 1 && filled[y * W + x + 1]) ||
    (y > 0 && filled[(y - 1) * W + x]) || (y < H - 1 && filled[(y + 1) * W + x]);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (filled[i] || !nearFill(x, y) || !mark(x, y)) continue;
      const p = px(r, x, y);
      const d = dist3(p, bg);
      if (d <= tol + soft) {
        // alpha parcial proporcional à distância do fundo
        const a = Math.round(255 * Math.min(1, Math.max(0, (d - tol) / soft || (d > tol ? 1 : 0))));
        const idx = i * ch;
        r.data[idx + 3] = Math.min(r.data[idx + 3], Math.max(0, a));
        // despill: remove a contribuição estimada do fundo na borda
        const f = a / 255;
        if (f < 1 && f > 0.05) {
          for (let c = 0; c < 3; c++) {
            r.data[idx + c] = Math.max(0, Math.min(255, Math.round((p[c] - (1 - f) * bg[c]) / Math.max(f, 0.15))));
          }
        }
      }
    }
  }
}

/** Remove microcomponentes isolados (sujeira do recorte) preservando
 * detalhes legítimos — só corta blobs < max(6px, 0.02% do maior blob). */
function despeckle(r: Raster): number {
  const W = r.width, H = r.height, ch = r.channels;
  const comp = new Int32Array(W * H).fill(-1);
  const sizes: number[] = [];
  const stack = new Int32Array(W * H);
  let nc = 0;
  for (let s = 0; s < W * H; s++) {
    if (comp[s] >= 0 || r.data[s * ch + 3] < 30) continue;
    let head = 0, tail = 0; stack[tail++] = s; comp[s] = nc; let n = 0;
    while (head < tail) {
      const i = stack[head++]; n++;
      const x = i % W, y = (i / W) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const j = ny * W + nx;
        if (comp[j] < 0 && r.data[j * ch + 3] >= 30) { comp[j] = nc; stack[tail++] = j; }
      }
    }
    sizes.push(n); nc++;
  }
  if (!nc) return 0;
  const maxC = Math.max(...sizes);
  const minSz = Math.max(6, Math.round(maxC * 0.0002));
  let removed = 0;
  for (let c = 0; c < nc; c++) {
    if (sizes[c] >= minSz) continue;
    for (let i = 0; i < W * H; i++) if (comp[i] === c) { r.data[i * ch + 3] = 0; removed++; }
  }
  return removed;
}

export interface ExtractResult {
  png: Buffer; w: number; h: number;
  method: "alpha_nativo" | "floodfill" | "gradiente" | "crop" | "sem_extracao";
  alphaCoverage: number;   // % transparente real no resultado
  softEdgeRatio: number;   // % de alpha parcial (borda suave)
  holesPreserved: boolean; // regiões internas cor-de-fundo preservadas
  bg: number[]; kind: LogoKind;
  warnings: string[];
}

/** Extração adaptativa: analisa → escolhe estratégia → executa → valida. */
export async function extractAdaptive(
  raw: Buffer,
  opts: { regiao?: { x: number; y: number; w: number; h: number }; maxDim?: number } = {},
): Promise<ExtractResult | null> {
  const maxDim = opts.maxDim ?? 1024;
  let img = sharp(raw, { failOn: "none" }).rotate();
  const meta = await img.metadata();
  if (!meta.width || !meta.height) return null;
  if (opts.regiao) {
    const x = Math.round(meta.width * Math.max(0, opts.regiao.x - 3) / 100);
    const y = Math.round(meta.height * Math.max(0, opts.regiao.y - 3) / 100);
    const w = Math.round(meta.width * Math.min(100, opts.regiao.w + 6) / 100);
    const h = Math.round(meta.height * Math.min(100, opts.regiao.h + 6) / 100);
    if (w > 20 && h > 20) img = img.extract({ left: x, top: y, width: Math.min(w, meta.width - x), height: Math.min(h, meta.height - y) });
  }
  const { data, info } = await img.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const r: Raster = { data, width: info.width, height: info.height, channels: info.channels };
  const warnings: string[] = [];

  const alpha0 = alphaStats(r);
  const border = borderStats(r);
  const kind = classifyRaster(r, { color: border.dominant, uniform: border.uniform, variance: border.variance }, alpha0);

  let method: ExtractResult["method"] = "sem_extracao";
  let holesPreserved = false;

  if (kind === "isolada_transparente") {
    method = "alpha_nativo"; // já transparente — só limpa sujeira
    if (alpha0.opaque > 0.5 && border.uniform >= 0.9) {
      warnings.push("alpha parcial: bordas transparentes mas interior opaco — verificar quadrado interno");
    }
    despeckle(r);
  } else if (kind === "isolada_solido" || kind === "isolada_gradiente") {
    const bg = border.dominant;
    const tol = kind === "isolada_solido" ? 30 : 60;
    const soft = kind === "isolada_solido" ? 40 : 70;
    const filled = floodFillFromBorder(r, bg, tol);
    const fillRatio = filled.reduce((a, b) => a + b, 0) / (r.width * r.height);
    if (fillRatio < 0.03 || fillRatio > 0.97) {
      warnings.push(fillRatio < 0.03 ? "fundo quase ausente — nada a remover" : "remoção cobriria quase tudo — abortada por segurança");
      method = "sem_extracao";
    } else {
      for (let i = 0; i < r.width * r.height; i++) if (filled[i]) r.data[i * 4 + 3] = 0;
      softenEdges(r, filled, bg, tol, soft);
      despeckle(r);
      method = kind === "isolada_solido" ? "floodfill" : "gradiente";
      // regiões internas preservadas = pixels opacos de cor ≈ fundo
      let interiorBg = 0;
      for (let i = 0; i < r.width * r.height; i += 7) {
        if (!filled[i] && dist3(px(r, i % r.width, (i / r.width) | 0), bg) <= tol) interiorBg++;
      }
      holesPreserved = interiorBg > 0;
    }
  } else {
    warnings.push("fundo não-uniforme (cena/foto) — extração automática não confiável; candidata mantida sem remoção");
  }

  const a1 = alphaStats(r);
  // validação: se tentamos remover e não gerou alpha real → reporta
  if (method !== "sem_extracao" && method !== "alpha_nativo" && !a1.real) {
    warnings.push("resultado sem alpha real — recorte falhou");
  }
  // cobertura total de transparência no resultado
  let transparent = 0;
  for (let i = 3; i < r.data.length; i += r.channels) if (r.data[i] < 250) transparent++;
  const totalCoverage = transparent / (r.data.length / r.channels);

  // alpha parcial na borda = suavidade
  let soft = 0, edge = 0;
  for (let i = 0; i + 3 < r.data.length; i += 4 * r.channels) {
    const a = r.data[i + 3];
    if (a > 0 && a < 250) { edge++; soft++; }
  }
  const opaqueCount = r.data.length / r.channels;

  const out = await sharp(Buffer.from(r.data), { raw: { width: r.width, height: r.height, channels: 4 } })
    .trim({ threshold: 8 })
    .resize({ width: maxDim, height: maxDim, fit: "inside", withoutEnlargement: true })
    .png().toBuffer();
  const om = await sharp(out).metadata();

  return {
    png: out, w: om.width ?? 0, h: om.height ?? 0,
    method, kind, bg: border.dominant,
    alphaCoverage: totalCoverage,
    softEdgeRatio: opaqueCount ? soft / opaqueCount : 0,
    holesPreserved, warnings,
  };
}

// ── Variantes ────────────────────────────────────────────────

export interface LogoVariants {
  transparente: Buffer;   // cores originais + alpha real
  branca: Buffer;         // monocromática clara p/ fundos escuros
  preta: Buffer;          // monocromática escura p/ fundos claros
}

/** Gera as 3 variantes derivadas a partir do PNG transparente. */
export async function makeVariants(transparentPng: Buffer): Promise<LogoVariants> {
  const { data, info } = await sharp(transparentPng, { failOn: "none" })
    .ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const mk = async (rgb: [number, number, number]) => {
    const d = Buffer.from(data);
    for (let i = 0; i < d.length; i += info.channels) {
      if (d[i + 3] < 10) continue;
      d[i] = rgb[0]; d[i + 1] = rgb[1]; d[i + 2] = rgb[2];
    }
    return sharp(d, { raw: { width: info.width, height: info.height, channels: 4 } }).png().toBuffer();
  };
  return {
    transparente: transparentPng,
    branca: await mk([255, 255, 255]),
    preta: await mk([17, 17, 17]),
  };
}

// ── Validação determinística ─────────────────────────────────

export interface LogoQC {
  resolucao: { w: number; h: number };
  alphaCoverage: number;
  bboxFill: number;        // marca / bbox
  contrastClaro: number;   // contraste médio sobre fundo claro
  contrastEscuro: number;  // idem sobre fundo escuro
  cores: string[];
  nitidez: number;         // energia de borda normalizada 0-1
  problemas: string[];
  confiancaLocal: number;  // 0-1 agregado (sem IA)
}

export async function qualityCheck(png: Buffer, coresOficiais: string[] = []): Promise<LogoQC> {
  const { data, info } = await sharp(png, { failOn: "none" })
    .ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height, ch = info.channels;
  const problemas: string[] = [];
  if (W < 96 || H < 96) problemas.push("resolução baixa (<96px)");

  // luminância média da marca + contraste estimado
  let sum = 0, n = 0;
  const buckets = new Map<number, { c: number[]; n: number }>();
  for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) {
    const i = (y * W + x) * ch;
    const a = data[i + 3];
    if (a < 128) continue;
    const c = [data[i], data[i + 1], data[i + 2]];
    sum += luma(c); n++;
    const key = ((c[0] >> 4) << 8) | ((c[1] >> 4) << 4) | (c[2] >> 4);
    const b = buckets.get(key) ?? { c: [0, 0, 0], n: 0 };
    b.c[0] += c[0]; b.c[1] += c[1]; b.c[2] += c[2]; b.n++;
    buckets.set(key, b);
  }
  const markLuma = n ? sum / n : 128;
  const contrastClaro = Math.abs(markLuma - 245) / 255;
  const contrastEscuro = Math.abs(markLuma - 20) / 255;
  if (contrastClaro < 0.08 && contrastEscuro < 0.08) problemas.push("baixo contraste sobre fundos claros e escuros");

  // nitidez: energia média de gradiente nos pixels opacos
  let ge = 0, gn = 0;
  for (let y = 1; y < H - 1; y += 2) for (let x = 1; x < W - 1; x += 2) {
    const i = (y * W + x) * ch;
    if (data[i + 3] < 128) continue;
    const dx = Math.abs(data[i] - data[i + ch]) + Math.abs(data[i + 1] - data[i + 1 + ch]) + Math.abs(data[i + 2] - data[i + 2 + ch]);
    const dy = Math.abs(data[i] - data[i + W * ch]) + Math.abs(data[i + 1] - data[i + 1 + W * ch]) + Math.abs(data[i + 2] - data[i + 2 + W * ch]);
    ge += dx + dy; gn++;
  }
  const nitidez = gn ? Math.min(1, (ge / gn) / 60) : 0;
  if (nitidez < 0.15) problemas.push("imagem borrada/baixa definição");

  const cores = [...buckets.values()].sort((a, b) => b.n - a.n).slice(0, 6)
    .map((b) => hex([b.c[0] / b.n, b.c[1] / b.n, b.c[2] / b.n]));
  const alphaCov = alphaStats({ data, width: W, height: H, channels: ch }).borderAlpha;
  const bboxFill = n / (W * H);

  let confianca = 0.4;
  confianca += W >= 256 ? 0.2 : W >= 96 ? 0.1 : 0;
  confianca += Math.min(0.2, nitidez * 0.25);
  confianca += Math.max(contrastClaro, contrastEscuro) > 0.3 ? 0.15 : 0;
  confianca += bboxFill > 0.15 && bboxFill < 0.85 ? 0.05 : 0;
  if (problemas.length) confianca -= 0.1 * problemas.length;

  return {
    resolucao: { w: W, h: H }, alphaCoverage: alphaCov, bboxFill,
    contrastClaro, contrastEscuro, cores, nitidez, problemas,
    confiancaLocal: Math.max(0, Math.min(1, confianca)),
  };
}

// ── Posicionamento inteligente (composição UCF) ──────────────

export interface LogoZone { x: number; y: number; w: number }

/** Escolhe a zona de composição medindo a arte localmente — energia de
 * detalhe baixa + contraste alto com a variante = melhor posição. Sem
 * templates fixos: a zona é decidida pela imagem, não por regra. */
export async function bestLogoZone(
  artBuf: Buffer, logoLuma: number,
  candidates?: LogoZone[],
): Promise<{ zona: LogoZone; score: number; preferBranca: boolean }> {
  const { data, info } = await sharp(artBuf, { failOn: "none" })
    .resize(320, 320, { fit: "inside" }).removeAlpha().raw()
    .toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height, ch = info.channels;
  const zones = candidates ?? [
    { x: 82, y: 86, w: 12 }, { x: 6, y: 86, w: 12 },
    { x: 82, y: 6, w: 12 }, { x: 6, y: 6, w: 12 },
    { x: 44, y: 88, w: 10 }, { x: 44, y: 4, w: 10 },
    { x: 76, y: 44, w: 11 }, { x: 6, y: 44, w: 11 },
  ];
  let best: { zona: LogoZone; score: number; preferBranca: boolean } = { zona: zones[0], score: -1, preferBranca: true };
  for (const z of zones) {
    const x0 = Math.round(W * z.x / 100), y0 = Math.round(H * z.y / 100);
    const zw = Math.max(8, Math.round(W * z.w / 100)), zh = Math.max(8, Math.round(zw * 0.8));
    let ge = 0, lum = 0, n = 0;
    for (let y = y0; y < Math.min(H - 1, y0 + zh); y += 2) {
      for (let x = x0; x < Math.min(W - 1, x0 + zw); x += 2) {
        const i = (y * W + x) * ch;
        const c = [data[i], data[i + 1], data[i + 2]];
        lum += luma(c); n++;
        const dx = Math.abs(data[i] - data[i + ch]) + Math.abs(data[i + 1] - data[i + 1 + ch]) + Math.abs(data[i + 2] - data[i + 2 + ch]);
        ge += dx;
      }
    }
    if (!n) continue;
    const regionLum = lum / n;
    const detail = ge / n / 90;                    // energia de borda normalizada
    const preferBranca = regionLum < 110;          // fundo escuro → logo clara
    const variantLum = preferBranca ? 255 : Math.min(logoLuma, 60);
    const contrast = Math.abs(regionLum - variantLum) / 255;
    const score = contrast * 0.55 + (1 - Math.min(1, detail)) * 0.45;
    if (score > best.score) best = { zona: z, score, preferBranca };
  }
  return best;
}
