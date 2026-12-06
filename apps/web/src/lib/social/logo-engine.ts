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

/** Estatísticas da faixa de borda — define o modelo do fundo.
 * Retorna TAMBÉM os candidatos alternativos de cor de fundo (uma marca
 * que encosta nas bordas polui a faixa — a cor real do fundo pode ser
 * a 2ª ou 3ª mais frequente). */
export function borderStats(r: Raster, bandFrac = 0.07): {
  dominant: number[]; uniform: number; variance: number; colors: number;
  candidates: { color: number[]; share: number }[];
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
  if (!total) return { dominant: [255, 255, 255], uniform: 0, variance: 0, colors: 0, candidates: [] };
  const top = [...buckets.values()].sort((a, b) => b.n - a.n);
  const dom = top[0].c.map((v) => v / top[0].n);
  const candidates = top.slice(0, 5).map((g) => ({
    color: g.c.map((v) => v / g.n), share: g.n / total,
  }));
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
    colors: buckets.size, candidates,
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

/** α mínimo para o qual ainda existe cor de 1º plano válida no modelo
 * C = α·F + (1−α)·B — o "defringe" clássico: se um pixel de fronteira é
 * mistura de marca e fundo, esta é a cobertura máxima de fundo possível.
 * Usado quando não há pixel de interior próximo para estimar F (traços
 * finos de 1–2px onde tudo é fronteira). */
function alphaMinBlend(C: number[], B: number[]): number {
  let a = 0;
  for (let c = 0; c < 3; c++) {
    if (B[c] > C[c]) a = Math.max(a, 1 - C[c] / B[c]);
    else if (B[c] < C[c]) a = Math.max(a, 1 - (255 - C[c]) / (255 - B[c]));
  }
  return Math.min(1, a);
}

/** DECONTAMINAÇÃO DE BORDA (alpha matting local) — substitui a rampa de
 * distância: resolve C = α·F + (1−α)·B por projeção de mínimos quadrados.
 *
 * Para cada pixel opaco encostado em transparência (anel 1) e depois no
 * anel seguinte (anel 2, para smear JPEG mais espesso):
 *   1. F̂ = mediana dos vizinhos de INTERIOR (opacos, sem transparente ao
 *      redor) num raio de 2 — a cor real da marca naquele ponto.
 *   2. α = proj(C−B, F̂−B) — quanto do pixel é marca vs. fundo.
 *   3. RGB := F = (C − (1−α)·B)/α  → recupera a cor PROFUNDA da marca,
 *      não um cinza esbranquiçado — elimina o halo branco sobre fundo
 *      escuro (o caso NOMO/Barr Burger).
 *
 * Casos tratados:
 *   - F̂ ≈ B (contorno branco legítimo sobre fundo claro, ex.: filete
 *     branco da Barr Burger): indistinguível de halo → PRESERVA e conta
 *     como ambíguo (revisão), não destrói elemento da identidade.
 *   - Sem interior próximo (traço fino): usa alphaMinBlend — cobertura
 *     máxima de fundo possível, mantendo F no gamut.
 *   - α ≥ 0.97 → contaminação desprezível, pixel intacto.
 *   - α ≤ 0.04 → era fundo puro → alpha 0.
 * Retorna quantos pixels de contorno claro restaram ambíguos. */
function decontaminateEdges(r: Raster, bg: number[]): number {
  const W = r.width, H = r.height, ch = r.channels;
  const a = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < W && y < H ? r.data[(y * W + x) * ch + 3] : -1;
  const hasTransp = (x: number, y: number, lim: number) =>
    a(x - 1, y) >= 0 && a(x - 1, y) < lim || a(x + 1, y) >= 0 && a(x + 1, y) < lim ||
    a(x, y - 1) >= 0 && a(x, y - 1) < lim || a(x, y + 1) >= 0 && a(x, y + 1) < lim;
  // F̂ = mediana dos vizinhos de INTERIOR (opacos, sem transparente ao
  // redor) num raio dado. Em borda borrada (JPEG) o raio 2 só acha o
  // cinza da transição — parece marca clara mas é smear; o raio 4 alcança
  // a marca profunda real.
  const localFg = (x: number, y: number, rad: number): number[] | null => {
    const rs: number[] = [], gs: number[] = [], bs: number[] = [];
    for (let dy = -rad; dy <= rad; dy++) for (let dx = -rad; dx <= rad; dx++) {
      const nx = x + dx, ny = y + dy, na = a(nx, ny);
      if (na < 250 || hasTransp(nx, ny, 250)) continue;
      const ni = (ny * W + nx) * ch;
      rs.push(r.data[ni]); gs.push(r.data[ni + 1]); bs.push(r.data[ni + 2]);
    }
    if (!rs.length) return null;
    rs.sort(); gs.sort(); bs.sort();
    const m = rs.length >> 1;
    return [rs[m], gs[m], bs[m]];
  };
  let ambiguousLight = 0;
  for (let pass = 0; pass < 3; pass++) {
    // pixels elegíveis: opacos encostados em (semi)transparência
    const ring: number[] = [];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (r.data[i * ch + 3] < 250) continue;
      if (hasTransp(x, y, 250)) ring.push(i);
    }
    if (!ring.length) break;
    const edits: [number, number, number, number, number][] = [];
    for (const i of ring) {
      const x = i % W, y = (i / W) | 0, idx = i * ch;
      const C = [r.data[idx], r.data[idx + 1], r.data[idx + 2]];
      let F = localFg(x, y, 2);
      if (F && dist3(F, bg) <= 120) {
        // interior local claro demais — pode ser elemento claro legítimo
        // OU smear de borda: procura marca profunda mais adentro antes
        // de declarar ambíguo.
        const deep = localFg(x, y, 4);
        if (deep && dist3(deep, bg) > 120) F = deep;
      }
      let alpha: number;
      if (F && dist3(F, bg) > 25) {
        // projeção LS de (C−B) sobre (F̂−B)
        let num = 0, den = 0;
        for (let c = 0; c < 3; c++) { num += (C[c] - bg[c]) * (F[c] - bg[c]); den += (F[c] - bg[c]) * (F[c] - bg[c]); }
        alpha = Math.min(1, Math.max(0, num / Math.max(1e-6, den)));
      } else if (F && dist3(F, bg) <= 25) {
        // borda clara sobre fundo claro: legítimo ou halo — ambíguo
        ambiguousLight++;
        continue;
      } else {
        alpha = alphaMinBlend(C, bg); // traço fino sem interior próximo
      }
      if (alpha >= 0.97) continue;           // sem contaminação relevante
      if (alpha <= 0.04) { edits.push([idx, 0, 0, 0, 0]); continue; }
      // recupera a cor profunda da marca: F = (C − (1−α)·B)/α
      const frgb = [0, 0, 0];
      for (let c = 0; c < 3; c++) frgb[c] = Math.max(0, Math.min(255, Math.round((C[c] - (1 - alpha) * bg[c]) / alpha)));
      edits.push([idx, frgb[0], frgb[1], frgb[2], Math.round(alpha * 255)]);
    }
    for (const [idx, R, G, B, A] of edits) {
      r.data[idx] = R; r.data[idx + 1] = G; r.data[idx + 2] = B; r.data[idx + 3] = A;
    }
    if (!edits.length) break;
  }
  return ambiguousLight;
}

/** Métrica de HALO: pixels claros e opacos encostados em transparência —
 * o defeito relatado na reprovação visual. Serve ao QC e aos testes de
 * contaminação: um recorte profissional tem ~0. `bg` é a cor do fundo
 * removido; o pixel só conta se for "claro tipo fundo" (não qualquer
 * elemento claro da marca — para isso exigimos dist ao bg < limiar). */
function haloResidue(r: Raster, bg: number[], limiar = 40): number {
  const W = r.width, H = r.height, ch = r.channels;
  const alphaAt = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < W && y < H ? r.data[(y * W + x) * ch + 3] : 255;
  let n = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const idx = (y * W + x) * ch;
    if (r.data[idx + 3] < 250) continue;
    const nearT = alphaAt(x - 1, y) < 40 || alphaAt(x + 1, y) < 40 ||
      alphaAt(x, y - 1) < 40 || alphaAt(x, y + 1) < 40;
    if (!nearT) continue;
    if (dist3([r.data[idx], r.data[idx + 1], r.data[idx + 2]], bg) <= limiar) n++;
  }
  return n;
}

/** Estima a cor do fundo original removido pela cor DOMINANTE dos pixels
 * opacos encostados na transparência — usado para decontaminar halos
 * herdados (alpha_nativo) e no pós-processamento adaptativo do lab.
 * Retorna null quando nenhuma cor domina a borda (logo já limpa). */
export function estimateEdgeBg(r: Raster, minShare = 0.3): number[] | null {
  const W = r.width, H = r.height, ch = r.channels;
  const a = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < W && y < H ? r.data[(y * W + x) * ch + 3] : 255;
  const buckets = new Map<number, { c: number[]; n: number }>();
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const idx = (y * W + x) * ch;
    if (r.data[idx + 3] < 250) continue;
    if (a(x - 1, y) > 40 && a(x + 1, y) > 40 && a(x, y - 1) > 40 && a(x, y + 1) > 40) continue;
    const key = ((r.data[idx] >> 4) << 8) | ((r.data[idx + 1] >> 4) << 4) | (r.data[idx + 2] >> 4);
    const b = buckets.get(key) ?? { c: [0, 0, 0], n: 0 };
    b.c[0] += r.data[idx]; b.c[1] += r.data[idx + 1]; b.c[2] += r.data[idx + 2]; b.n++;
    buckets.set(key, b);
  }
  const total = [...buckets.values()].reduce((s, b) => s + b.n, 0);
  const top = [...buckets.values()].sort((p, q) => q.n - p.n)[0];
  if (!top || !total || top.n / total < minShare) return null;
  return top.c.map((v) => v / top.n);
}

/** Cor mediana do INTERIOR da marca (pixels opacos sem transparência ao
 * redor) — o discriminador que impede tratar a própria cor da marca como
 * "resíduo de fundo": numa logo limpa a borda É a cor da marca; num halo
 * a borda é a cor do FUNDO antigo, diferente do interior. */
function interiorMedian(r: Raster): number[] | null {
  const W = r.width, H = r.height, ch = r.channels;
  const a = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < W && y < H ? r.data[(y * W + x) * ch + 3] : 255;
  const rs: number[] = [], gs: number[] = [], bs: number[] = [];
  for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) {
    const idx = (y * W + x) * ch;
    if (r.data[idx + 3] < 250) continue;
    if (a(x - 1, y) < 250 || a(x + 1, y) < 250 || a(x, y - 1) < 250 || a(x, y + 1) < 250) continue;
    rs.push(r.data[idx]); gs.push(r.data[idx + 1]); bs.push(r.data[idx + 2]);
  }
  if (rs.length < 20) return null;
  rs.sort(); gs.sort(); bs.sort();
  const m = rs.length >> 1;
  return [rs[m], gs[m], bs[m]];
}

/** Preenche com alpha=0 regiões opacas COR-DE-FUNDO contíguas à
 * transparência (resíduo espesso de recorte anterior — ex.: anel branco
 * de vários pixels que o matting por camadas demoraria demais). Tol
 * baixo para preservar pixels de transição (esses vão para o matting). */
function exteriorFill(r: Raster, bg: number[], tol = 30): number {
  const W = r.width, H = r.height, ch = r.channels;
  const nearBg = (i: number) => dist3([r.data[i * ch], r.data[i * ch + 1], r.data[i * ch + 2]], bg) <= tol;
  const queue: number[] = [];
  const seen = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    if (r.data[i * ch + 3] < 250 || !nearBg(i)) continue;
    const ax = x > 0 ? r.data[(i - 1) * ch + 3] : 0;
    const bx = x < W - 1 ? r.data[(i + 1) * ch + 3] : 0;
    const ay = y > 0 ? r.data[(i - W) * ch + 3] : 0;
    const by = y < H - 1 ? r.data[(i + W) * ch + 3] : 0;
    if (ax < 40 || bx < 40 || ay < 40 || by < 40) { queue.push(i); seen[i] = 1; }
  }
  let n = 0;
  while (queue.length) {
    const i = queue.pop()!;
    if (r.data[i * ch + 3] < 40) continue;
    r.data[i * ch + 3] = 0; n++;
    const x = i % W, y = (i / W) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = x + dx, ny = y + dy, ni = ny * W + nx;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H || seen[ni]) continue;
      if (r.data[ni * ch + 3] >= 250 && nearBg(ni)) { seen[ni] = 1; queue.push(ni); }
    }
  }
  return n;
}

/** true se o buffer tem alpha real — decide entre "só refinar" vs
 * "precisa extrair fundo" no pós-processamento adaptativo. */
export async function hasRealAlpha(png: Buffer): Promise<boolean> {
  const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let i = 3; i < data.length; i += info.channels * 4) if (data[i] < 250) return true;
  return false;
}

/** PÓS-PROCESSAMENTO ADAPTATIVO (V3) — o engine como auxiliar, não como
 * segunda extração cega. Decide por evidência:
 *  - saída JÁ transparente e limpa → não toca (proteção §7: não destruir
 *    um bom resultado tentando melhorá-lo);
 *  - transparente mas com halo residual → só decontaminação de borda;
 *  - opaca (modelo sem alpha nativo / fundo controlado) → extração
 *    adaptativa completa, opcionalmente com a cor de fundo conhecida.
 * Retorna o master + a lista de operações realmente executadas. */
export async function refineAlpha(
  png: Buffer,
  opts: { bgHint?: number[] } = {},
): Promise<{
  png: Buffer; ops: string[]; haloBefore: number; haloAfter: number; metodo: string;
  /** PNG do estágio intermediário (já transparente, antes da decontaminação)
   * — só presente quando o refine realmente alterou pixels; serve à
   * inspeção por etapas do lab (§10.4). */
  antesContorno?: Buffer;
}> {
  const ops: string[] = [];
  if (!(await hasRealAlpha(png))) {
    const r = await extractAdaptive(png);
    if (!r || r.method === "sem_extracao") {
      return { png, ops: ["sem_extracao — fundo não removível"], haloBefore: 0, haloAfter: 0, metodo: "falhou" };
    }
    ops.push(`extractAdaptive:${r.method}`);
    return { png: r.png, ops, haloBefore: 0, haloAfter: await haloPixels(r.png, r.bg), metodo: r.method };
  }
  const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const r: Raster = { data, width: info.width, height: info.height, channels: info.channels };
  // Discriminador (§7): a cor dominante da borda só é RESÍDUO se difere
  // do interior da marca — se for a própria cor da marca, a saída já está
  // limpa e qualquer decontaminação erodiria o contorno real.
  const bgEst = opts.bgHint ?? estimateEdgeBg(r);
  const interior = interiorMedian(r);
  const bg = bgEst && (!interior || dist3(bgEst, interior) > 60) ? bgEst : null;
  const haloBefore = bg ? haloResidue(r, bg) : 0;
  const antesContorno = bg && haloBefore > 40
    ? await sharp(Buffer.from(r.data), { raw: { width: r.width, height: r.height, channels: 4 } }).png().toBuffer()
    : undefined;
  if (bg && haloBefore > 40) {
    const filled = exteriorFill(r, bg, 30);
    if (filled) ops.push(`exteriorFill:${filled}px cor-de-fundo`);
    if (haloResidue(r, bg) > 40) {
      decontaminateEdges(r, bg);
      ops.push(`decontaminateEdges(bg≈${hex(bg)})`);
    }
  }
  despeckle(r);
  if (ops.length) ops.push("despeckle");
  const haloAfter = bg ? haloResidue(r, bg) : 0;
  const out = await sharp(Buffer.from(r.data), { raw: { width: r.width, height: r.height, channels: 4 } })
    .png().toBuffer();
  return { png: out, ops: ops.length ? ops : ["nenhuma — saída já limpa"], haloBefore, haloAfter, metodo: "alpha_nativo", antesContorno };
}

/** Métrica de halo para testes/lab: decodifica o PNG final e conta
 * pixels opacos cor-de-fundo encostados em transparência (resíduo de
 * recorte). bg = cor do fundo removido (o ExtractResult expõe `bg`). */
export async function haloPixels(png: Buffer, bg: number[], limiar = 40): Promise<number> {
  const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return haloResidue({ data, width: info.width, height: info.height, channels: info.channels }, bg, limiar);
}

/** Detecta pequenos componentes isolados fora da massa principal —
 * resíduo de recorte OU detalhe intencional disperso. Não remove
 * automaticamente; apenas conta para sinalização de revisão. */
function countOrphanDetails(r: Raster): number {
  const { comps } = labelComponents(r.width, r.height,
    (i) => r.data[i * r.channels + 3] >= 60);
  if (comps.length < 2) return 0;
  const sizes = comps.map((c) => c.area);
  const maxI = sizes.indexOf(Math.max(...sizes));
  const M = comps[maxI];
  const pad = Math.max(8, (M.x1 - M.x0) * 0.08);
  let orphans = 0;
  for (let i = 0; i < comps.length; i++) {
    if (i === maxI) continue;
    const c = comps[i];
    const inside = c.cx >= M.x0 - pad && c.cx <= M.x1 + pad && c.cy >= M.y0 - pad && c.cy <= M.y1 + pad;
    if (!inside && c.area < Math.max(150, M.area * 0.01)) orphans++;
  }
  return orphans;
}

/** Rotulação genérica de componentes conectados (4-viz) sob um predicado.
 * Retorna o mapa de labels e as estatísticas de cada componente. */
function labelComponents(
  W: number, H: number, ok: (i: number) => boolean,
): { labels: Int32Array; comps: { area: number; x0: number; y0: number; x1: number; y1: number; cx: number; cy: number }[] } {
  const labels = new Int32Array(W * H).fill(-1);
  const comps: { area: number; x0: number; y0: number; x1: number; y1: number; cx: number; cy: number }[] = [];
  const stack = new Int32Array(W * H);
  for (let s = 0; s < W * H; s++) {
    if (labels[s] >= 0 || !ok(s)) continue;
    const id = comps.length;
    let head = 0, tail = 0; stack[tail++] = s; labels[s] = id;
    const c = { area: 0, x0: W, y0: H, x1: 0, y1: 0, cx: 0, cy: 0 };
    while (head < tail) {
      const i = stack[head++]; c.area++;
      const x = i % W, y = (i / W) | 0;
      if (x < c.x0) c.x0 = x; if (x > c.x1) c.x1 = x;
      if (y < c.y0) c.y0 = y; if (y > c.y1) c.y1 = y;
      c.cx += x; c.cy += y;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const j = ny * W + nx;
        if (labels[j] < 0 && ok(j)) { labels[j] = id; stack[tail++] = j; }
      }
    }
    c.cx /= c.area; c.cy /= c.area;
    comps.push(c);
  }
  return { labels, comps };
}

/** Remove microcomponentes isolados (sujeira do recorte) preservando
 * detalhes legítimos — só corta blobs < max(6px, 0.02% do maior blob). */
function despeckle(r: Raster): number {
  const { labels, comps } = labelComponents(r.width, r.height,
    (i) => r.data[i * r.channels + 3] >= 30);
  if (!comps.length) return 0;
  const maxC = Math.max(...comps.map((c) => c.area));
  const minSz = Math.max(6, Math.round(maxC * 0.0002));
  let removed = 0;
  for (let c = 0; c < comps.length; c++) {
    if (comps[c].area >= minSz) continue;
    for (let i = 0; i < labels.length; i++) if (labels[i] === c) { r.data[i * r.channels + 3] = 0; removed++; }
  }
  return removed;
}

/** Análise topológica de regiões internas — o que o flood-fill não alcança.
 *
 * Regiões internas "cor de fundo" (dist <= tol do fundo, cercadas pela
 * marca) são classificadas por topologia, não por cor:
 *
 *  - FUNDO: a região interna CONTÉM componentes da marca dentro de si
 *    (ex.: letras "DM" soltas no miolo de um anel) → o branco é papel, não
 *    conteúdo → remove.
 *  - FUNDO: a região é cercada por um componente fino/anelar (fillRatio
 *    do componente < 0.80 — interior da letra O, de um anel, de um furo
 *    numa forma) → é espaço negativo → remove.
 *  - CONTEÚDO: a região está dentro de um componente sólido (fillRatio
 *    alto — texto branco sobre placa azul) → pertence à marca → preserva.
 *  - INSEGURO (componentes adjacentes de cores múltiplas): preserva e
 *    sinaliza para revisão — nunca decide pela cor sozinho.
 *
 * Retorna quantas regiões viraram alpha=0 e quantas foram sinalizadas. */
function analyzeInterior(
  r: Raster, bg: number[], tol: number,
): { removed: number; kept: number; ambiguous: number } {
  const W = r.width, H = r.height, ch = r.channels;
  const isMark = (i: number) => r.data[i * ch + 3] >= 30;
  const isBgInside = (i: number) => !isMark(i) ||
    dist3([r.data[i * ch], r.data[i * ch + 1], r.data[i * ch + 2]], bg) <= tol;
  // Regiões internas = pixels cor-de-fundo NÃO preenchidos pelo floodfill.
  const { labels: bLabels, comps: bComps } = labelComponents(W, H,
    (i) => r.data[i * ch + 3] >= 30 && isBgInside(i));
  if (!bComps.length) return { removed: 0, kept: 0, ambiguous: 0 };
  const { labels: mLabels, comps: mComps } = labelComponents(W, H, isMark);
  const markFill = mComps.map((c) => c.area / Math.max(1, (c.x1 - c.x0 + 1) * (c.y1 - c.y0 + 1)));

  // Componentes de marca cujo centroide cai dentro de uma região interna
  // → a região é "mãe" desses componentes = fundo.
  const containsMark = new Set<number>();
  for (let m = 0; m < mComps.length; m++) {
    const c = mComps[m];
    const bi = Math.round(c.cy) * W + Math.round(c.cx);
    if (bLabels[bi] >= 0) containsMark.add(bLabels[bi]);
  }

  let removed = 0, kept = 0, ambiguous = 0;
  const toClear: number[] = [];
  for (let b = 0; b < bComps.length; b++) {
    const reg = bComps[b];
    if (reg.area < 12) { toClear.push(b); continue; } // microfuro = ruído
    if (containsMark.has(b)) {
      // Contém marca → fundo SÓ se enclausurada (miolo do anel DM:
      // perímetro 100% cercado pelo aro). Se a fronteira da região olha
      // para o exterior transparente, ela é a SUPERFÍCIE da marca —
      // placa clara com texto — não um bolso de papel. Remove-la aqui
      // apagaria a marca inteira (bug da placa #f0f0f0).
      let exposed = 0, perimeter = 0;
      for (let y = reg.y0; y <= reg.y1; y++) {
        for (let x = reg.x0; x <= reg.x1; x++) {
          const i = y * W + x;
          if (bLabels[i] !== b) continue;
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
            const nx = x + dx, ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= W || ny >= H) { exposed++; perimeter++; continue; }
            const ni = ny * W + nx;
            if (bLabels[ni] === b) continue; // vizinho da própria região
            perimeter++;
            if (r.data[ni * ch + 3] < 30) exposed++;
          }
        }
      }
      if (perimeter && exposed / perimeter > 0.05) { kept++; continue; } // face externa → é a marca
      toClear.push(b); continue; // bolso enclausurado → papel
    }
    // componentes de marca adjacentes (fronteira 8-viz da região)
    const adj = new Set<number>();
    for (let y = reg.y0; y <= reg.y1; y++) {
      for (let x = reg.x0; x <= reg.x1; x++) {
        const i = y * W + x;
        if (bLabels[i] !== b) continue;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]] as const) {
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
          const m = mLabels[ny * W + nx];
          if (m >= 0) adj.add(m);
        }
      }
    }
    const enclosing = [...adj].sort((a, z) => mComps[z].area - mComps[a].area);
    if (!enclosing.length) { ambiguous++; continue; }
    if (enclosing.length > 1 &&
        mComps[enclosing[0]].area / Math.max(1, reg.area + mComps[enclosing[0]].area) < 0.8 &&
        markFill[enclosing[0]] < 0.9) {
      // fronteira compartilhada entre componentes distintos sem dominância
      // clara → ambíguo: preserva e sinaliza.
      ambiguous++; continue;
    }
    const M = enclosing[0];
    if (markFill[M] < 0.80) { toClear.push(b); continue; } // anel/traço fino → espaço negativo
    kept++; // dentro de massa sólida → conteúdo intencional
  }
  for (const b of toClear) {
    for (let i = 0; i < bLabels.length; i++) {
      if (bLabels[i] === b) { r.data[i * ch + 3] = 0; removed++; }
    }
  }
  return { removed, kept, ambiguous };
}

export interface ExtractResult {
  png: Buffer; w: number; h: number;
  method: "alpha_nativo" | "floodfill" | "gradiente" | "crop" | "sem_extracao";
  alphaCoverage: number;   // % transparente real no resultado
  softEdgeRatio: number;   // % de alpha parcial (borda suave)
  holesPreserved: boolean; // regiões internas cor-de-fundo preservadas
  interiorRemoved: number; // pixels internos removidos por análise topológica
  interiorKept: number;    // regiões internas preservadas como conteúdo
  interiorAmbiguous: number; // regiões inseguras → preservadas p/ revisão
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
  let interior = { removed: 0, kept: 0, ambiguous: 0 };

  if (kind === "isolada_transparente") {
    method = "alpha_nativo"; // já transparente — só limpa sujeira
    if (alpha0.opaque > 0.5 && border.uniform >= 0.9) {
      warnings.push("alpha parcial: bordas transparentes mas interior opaco — verificar quadrado interno");
    }
    // Halo herdado de um recorte anterior (PNG "transparente" baixado com
    // franja branca): estima a cor do fundo original pela cor DOMINANTE
    // dos pixels opacos encostados na transparência — se uma cor de fundo
    // dominar a borda, era o fundo removido → decontamina igual.
    // Discriminador: a cor só é resíduo se DIFERE do interior da marca —
    // numa logo limpa a borda dominante é a própria cor da marca e
    // decontaminar contra ela erodiria o contorno real.
    {
      const estBg = estimateEdgeBg(r);
      const interior = interiorMedian(r);
      if (estBg && (!interior || dist3(estBg, interior) > 60)) {
        exteriorFill(r, estBg, 30);
        decontaminateEdges(r, estBg);
        const halo = haloResidue(r, estBg);
        if (halo > 40) warnings.push(`${halo} pixel(s) claros residuais na borda — possível halo de recorte anterior`);
      }
    }
    despeckle(r);
  } else {
    // V2.2 — tentativa-e-validação em vez de gate de uniformidade:
    // uma marca encostando na borda polui a faixa amostral; por isso
    // testamos cada CANDIDATO de cor de fundo (top 5 da borda) ×
    // tolerância crescente, e aceitamos o primeiro preenchimento que
    // cobre uma fração contígua e sã da imagem. Funciona igual para
    // marca colada na borda, fundo gradiente e borda poluída.
    let filled: Uint8Array | null = null;
    let bg = border.dominant, tol = 30, soft = 45;
    for (const cand of border.candidates) {
      if (cand.share < 0.10) break; // cor rara na borda → não é fundo
      for (const [t, s] of [[30, 45], [55, 80], [95, 125]] as const) {
        const f = floodFillFromBorder(r, cand.color, t);
        const n = f.reduce((a, b) => a + b, 0);
        const ratio = n / (r.width * r.height);
        // aceita se removeu uma fatia contígua significativa sem devorar tudo
        if (ratio >= 0.05 && ratio <= 0.975) {
          filled = f; bg = cand.color; tol = t; soft = s; break;
        }
      }
      if (filled) break;
    }
    if (!filled) {
      method = "sem_extracao";
      warnings.push("nenhuma cor de borda formou fundo contíguo removível — imagem complexa/foto; candidata mantida sem remoção");
    } else {
      for (let i = 0; i < r.width * r.height; i++) if (filled[i]) r.data[i * 4 + 3] = 0;
      // análise topológica: decide região interna por ESTRUTURA, não por
      // cor — espaços negativos (miolo de O, anel) saem; conteúdo claro
      // dentro de massa sólida (texto em placa) permanece.
      interior = analyzeInterior(r, bg, tol + soft);
      if (interior.ambiguous) {
        warnings.push(`${interior.ambiguous} região(ões) interna(s) ambígua(s) preservada(s) — revisar manualmente`);
      }
      // decontaminação de borda (alpha matting local): resolve C = αF+(1−α)B
      // e reescreve o pixel com a COR DA MARCA + alpha real — elimina o
      // halo claro sobre fundos escuros sem erodir a geometria.
      const ambLight = decontaminateEdges(r, bg);
      if (ambLight) warnings.push(`${ambLight} pixel(s) de contorno claro sobre fundo claro — halo ou elemento legítimo? Revisar.`);
      despeckle(r);
      const orphan = countOrphanDetails(r);
      if (orphan) warnings.push(`${orphan} elemento(s) isolado(s) pequeno(s) fora da massa principal — parte da identidade ou resíduo? Revisar.`);
      const halo = haloResidue(r, bg);
      if (halo > 40) warnings.push(`${halo} pixel(s) claros residuais na borda — possível halo do fundo removido`);
      method = border.variance > 30 ? "gradiente" : "floodfill";
      holesPreserved = interior.kept > 0;
    }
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
    holesPreserved,
    interiorRemoved: interior.removed, interiorKept: interior.kept,
    interiorAmbiguous: interior.ambiguous,
    warnings,
  };
}

// ── Variantes ────────────────────────────────────────────────

export type VariantStatus = "aprovada" | "revisao" | "indisponivel";
export interface VariantResult { png: Buffer | null; status: VariantStatus; motivo: string }
export interface LogoVariants {
  transparente: Buffer;
  branca: VariantResult;
  preta: VariantResult;
}

/** Conversão monocromática ESTRUTURAL — não pinta tudo de uma cor.
 *
 * Regra profissional de versão 1-cor: a massa dominante da marca recebe
 * a cor alvo; os grupos de cor subordinados (detalhes contrastantes —
 * ex.: texto claro dentro de placa escura) viram KNOCKOUT (alpha=0),
 * preservando letras e separações como espaço vazado. É o inverso do
 * erro anterior: a estrutura aparece por subtração, não por tinta.
 *
 * Gate de fidelidade: se o knockout elimina fração grande da marca ou
 * a marca tem múltiplas cores de peso semelhante (DUO), a conversão
 * descaracteriza → status "revisao"/"indisponivel" em vez de entregar
 * uma variante defeituosa. */
export async function makeVariants(transparentPng: Buffer): Promise<LogoVariants> {
  const { data, info } = await sharp(transparentPng, { failOn: "none" })
    .ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height, ch = info.channels;

  // Agrupa pixels opacos por cor quantizada → grupos ordenados por área.
  const groups = new Map<number, { c: number[]; n: number }>();
  let opaqueN = 0;
  for (let i = 0; i + 3 < data.length; i += ch) {
    const a = data[i + 3];
    if (a < 30) continue;
    opaqueN++;
    const key = ((data[i] >> 4) << 8) | ((data[i + 1] >> 4) << 4) | (data[i + 2] >> 4);
    const g = groups.get(key) ?? { c: [0, 0, 0], n: 0 };
    g.c[0] += data[i]; g.c[1] += data[i + 1]; g.c[2] += data[i + 2]; g.n++;
    groups.set(key, g);
  }
  const sorted = [...groups.entries()]
    .map(([k, g]) => ({ k, c: g.c.map((v) => v / g.n), n: g.n }))
    .sort((a, b) => b.n - a.n);
  const dom = sorted[0];
  const domShare = opaqueN ? dom.n / opaqueN : 1;
  // grupos com peso visual relevante (>8% dos pixels opacos)
  const substantial = sorted.filter((g) => g.n / Math.max(1, opaqueN) > 0.08);
  const multicolorEqual = substantial.length >= 2 &&
    substantial[1].n / Math.max(1, dom.n) > 0.45; // segunda cor quase tão grande

  const groupOf = (i: number) =>
    ((data[i] >> 4) << 8) | ((data[i + 1] >> 4) << 4) | (data[i + 2] >> 4);

  const mk = async (rgb: [number, number, number]): Promise<VariantResult> => {
    if (!opaqueN) return { png: null, status: "indisponivel", motivo: "sem pixels opacos" };
    if (multicolorEqual && substantial.length >= 3) {
      return { png: null, status: "indisponivel",
        motivo: `${substantial.length} cores de peso semelhante — conversão mono descaracterizaria a marca; envie a versão monocromática oficial` };
    }
    const d = Buffer.from(data);
    const domKey = dom.k;
    // knockout: grupos subordinados relevantes viram alpha=0 (letra/detalhe
    // contrastante vaza o fundo — estrutura preservada por subtração).
    let knockout = 0, painted = 0;
    for (let i = 0; i + 3 < d.length; i += ch) {
      if (d[i + 3] < 30) continue;
      if (groupOf(i) === domKey || groups.get(groupOf(i))!.n / opaqueN <= 0.02) {
        d[i] = rgb[0]; d[i + 1] = rgb[1]; d[i + 2] = rgb[2]; painted++;
      } else {
        d[i + 3] = 0; knockout++;
      }
    }
    const koFrac = knockout / opaqueN;
    // Gate de fidelidade estrutural
    if (koFrac > 0.55 || (multicolorEqual && koFrac > 0.35)) {
      return { png: null, status: "indisponivel",
        motivo: `conversão removeria ${Math.round(koFrac * 100)}% da marca — estrutura se perderia; envie a versão oficial` };
    }
    const png = await sharp(d, { raw: { width: W, height: H, channels: 4 } }).png().toBuffer();
    // qualquer knockout real → marca multicolorida derivada → revisar;
    // 1-cor pura → direto.
    const status: VariantStatus = koFrac > 0.01 || substantial.length >= 2 ? "revisao" : "aprovada";
    return { png, status, motivo: status === "revisao"
      ? "marca multicolorida — variante derivada por knockout; confira antes de aprovar"
      : "conversão 1-cor direta" };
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
