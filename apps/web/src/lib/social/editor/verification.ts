import "server-only";

// Verificação determinística de reconstrução — análoga ao integrity/
// coverage check do ReDesign: compara a arte renderizada com a
// original por diferença média de pixels (sharp raw buffers, mesma
// resolução). Não usa modelo — é barata e reproduzível.
import sharp from "sharp";

export interface ReconCheck {
  score: number;          // 0..1 — 1 = idêntica
  mean_abs_diff: number;  // 0..255
  dims_ok: boolean;
}

const SIZE = 256; // amostragem fixa — rápida e suficiente p/ divergência

export async function compareArtwork(a: Buffer, b: Buffer): Promise<ReconCheck | null> {
  try {
    const [ra, rb] = await Promise.all([
      sharp(a).resize(SIZE, SIZE, { fit: "fill" }).removeAlpha().raw().toBuffer(),
      sharp(b).resize(SIZE, SIZE, { fit: "fill" }).removeAlpha().raw().toBuffer(),
    ]);
    if (ra.length !== rb.length || ra.length === 0) return null;
    let sum = 0;
    for (let i = 0; i < ra.length; i += 16) sum += Math.abs(ra[i] - rb[i]); // amostra 1/16
    const mad = sum / (ra.length / 16);
    return { score: Math.max(0, 1 - mad / 255), mean_abs_diff: Math.round(mad * 10) / 10, dims_ok: true };
  } catch {
    return null;
  }
}

export interface RegionCheck {
  inside_mad: number;   // mudança média DENTRO das regiões removidas
  outside_mad: number;  // mudança média FORA (fidelidade do resto)
  removed: boolean;     // a região realmente mudou (texto saiu)
  catastrophic: boolean; // divergência global — não usar como base
}

/** Verificação por região (§9): score global não prova que o texto
 * saiu — compara a região dos elementos removidos (deve ter mudado)
 * com o resto da arte (deve ter sido preservada). */
export async function regionCheck(
  orig: Buffer, gen: Buffer,
  boxes: { x: number; y: number; w: number; h: number }[],
): Promise<RegionCheck | null> {
  try {
    const [ra, rb] = await Promise.all([
      sharp(orig).resize(SIZE, SIZE, { fit: "fill" }).removeAlpha().raw().toBuffer(),
      sharp(gen).resize(SIZE, SIZE, { fit: "fill" }).removeAlpha().raw().toBuffer(),
    ]);
    if (ra.length !== rb.length || ra.length === 0) return null;
    // Máscara das regiões (bbox % → px @256).
    const mask = new Uint8Array(SIZE * SIZE);
    for (const b of boxes) {
      const x0 = Math.max(0, Math.round(b.x * SIZE / 100)), y0 = Math.max(0, Math.round(b.y * SIZE / 100));
      const x1 = Math.min(SIZE, Math.round((b.x + b.w) * SIZE / 100)), y1 = Math.min(SIZE, Math.round((b.y + b.h) * SIZE / 100));
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) mask[y * SIZE + x] = 1;
    }
    let inSum = 0, inN = 0, outSum = 0, outN = 0;
    for (let i = 0; i < ra.length; i += 3) {
      const px = i / 3, d = Math.abs(ra[i] - rb[i]);
      if (mask[px]) { inSum += d; inN++; } else { outSum += d; outN++; }
    }
    const inside = inN ? inSum / inN : 0;
    const outside = outN ? outSum / outN : 0;
    return {
      inside_mad: Math.round(inside * 10) / 10,
      outside_mad: Math.round(outside * 10) / 10,
      removed: inside >= 4,          // região mudou de verdade
      catastrophic: outside > 45,    // regenerou a arte inteira
    };
  } catch {
    return null;
  }
}
