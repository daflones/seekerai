import "server-only";

// Upload de assets gerados pelo Intelligent Layer Engine (recortes,
// fundos recuperados, camadas regeneradas) — mesmo bucket e convenção
// da rota layerize; MIME real pelos magic bytes.
import type { SupabaseClient } from "@supabase/supabase-js";
import { sniffImageMime } from "../layers";

const BUCKET = "site-assets";

export async function uploadEditorAsset(
  admin: SupabaseClient,
  userId: string,
  postId: string,
  data: Buffer | string, // Buffer ou base64
  tag: string,
): Promise<string | null> {
  const buf = typeof data === "string" ? Buffer.from(data, "base64") : data;
  const mime = sniffImageMime(buf) ?? "image/png";
  const ext = mime === "image/jpeg" ? "jpg" : mime === "image/webp" ? "webp" : "png";
  const path = `social/${userId}/editor/${postId}-${tag}.${ext}`;
  const { error } = await admin.storage.from(BUCKET)
    .upload(path, buf, { contentType: mime, upsert: true });
  return error ? null : admin.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
}

/** Baixa bytes de uma imagem (URL pública ou data URL). */
export async function fetchImageBytes(src: string): Promise<Buffer | null> {
  if (src.startsWith("data:")) {
    const sep = src.indexOf(";base64,");
    return sep > 0 ? Buffer.from(src.slice(sep + 8), "base64") : null;
  }
  const res = await fetch(src, { signal: AbortSignal.timeout(20_000) }).catch(() => null);
  if (!res?.ok) return null;
  return Buffer.from(await res.arrayBuffer());
}
