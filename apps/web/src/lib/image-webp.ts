import "server-only";

// Conversão de imagens raster pra WebP (máx 2048px, q82) — uploads de
// referência/logo/arte ficam ~60-80% mais leves. SVG e GIF animado
// passam intactos. Nunca quebra o upload: falha na conversão devolve
// null e o chamador sobe o arquivo original.
export type OptimizedImage = { body: Buffer; contentType: string; ext: string };

export async function optimizeUploadImage(bytes: Buffer, contentType: string): Promise<OptimizedImage | null> {
  if (contentType !== "image/jpeg" && contentType !== "image/png" && contentType !== "image/webp") {
    return null;
  }
  try {
    const sharp = (await import("sharp")).default;
    const body = await sharp(bytes)
      .rotate() // respeita orientação EXIF de fotos de celular
      .resize({ width: 2048, height: 2048, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer();
    return { body, contentType: "image/webp", ext: "webp" };
  } catch {
    return null;
  }
}
