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
