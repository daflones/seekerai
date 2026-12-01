// Hash perceptual leve (aHash 16x16 → 256 bits) para detecção de
// repetição visual entre artes. Sem chamadas de IA — só sharp local.

/** aHash 16x16 → 256 bits em hex. Comparação por distância de Hamming. */
export async function aHashPng(buf: Buffer): Promise<string | null> {
  try {
    const sharp = (await import("sharp")).default;
    const { data, info } = await sharp(buf)
      .resize(16, 16, { fit: "fill" }).grayscale().raw().toBuffer({ resolveWithObject: true });
    const px = data.slice(0, info.width * info.height);
    const avg = px.reduce((a, b) => a + b, 0) / px.length;
    let bits = "";
    for (let i = 0; i < px.length; i += 8) {
      let byte = 0;
      for (let j = 0; j < 8; j++) byte = (byte << 1) | (px[i + j] > avg ? 1 : 0);
      bits += byte.toString(16).padStart(2, "0");
    }
    return bits;
  } catch { return null; }
}

/** Distância de Hamming entre dois hashes hex de mesmo tamanho. */
export function hammingHex(a: string, b: string): number {
  if (a.length !== b.length) return 999;
  let d = 0;
  for (let i = 0; i < a.length; i++) {
    let x = parseInt(a[i], 16) ^ parseInt(b[i], 16);
    while (x) { d += x & 1; x >>= 1; }
  }
  return d;
}
