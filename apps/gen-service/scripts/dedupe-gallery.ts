/* Dedup perceptual das galerias publicadas — slides de carrossel do IG
   chegam quase idênticos (mesma foto, outro texto/overlay) e a galeria
   mostra a "mesma" foto repetida. aHash 8×8 + hamming ≤ 8 agrupa as
   cópias; fica a primeira ocorrência.

   Uso (a partir da raiz do repo):
     npx tsx --env-file=.env.local apps/gen-service/scripts/dedupe-gallery.ts [--dry] [--slug=teste-%] */

import { createClient } from "@supabase/supabase-js";
import { isRecord } from "../src/common.ts";

const args = process.argv.slice(2);
const DRY = args.includes("--dry");
const slugLike = args.find((a) => a.startsWith("--slug="))?.slice(7);

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Faltam NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY no env.");
  process.exit(1);
}
const sb = createClient(url, key, { auth: { persistSession: false } });

const hamming = (a: bigint, b: bigint): number => {
  let x = a ^ b, n = 0;
  while (x) { n += Number(x & 1n); x >>= 1n; }
  return n;
};

const ahashOf = async (u: string): Promise<bigint | null> => {
  try {
    const res = await fetch(u, { signal: AbortSignal.timeout(15_000) });
    if (!res.ok) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 400) return null;
    const sharp = (await import("sharp")).default;
    const tiny = await sharp(buf).greyscale().resize(8, 8, { fit: "fill" }).raw().toBuffer();
    const avg = tiny.reduce((a, v) => a + v, 0) / tiny.length;
    let h = 0n;
    for (let i = 0; i < 64; i++) if (tiny[i] > avg) h |= 1n << BigInt(i);
    return h;
  } catch { return null; }
};

const dedupe = (urls: string[], hashes: Map<string, bigint | null>): string[] => {
  const kept: bigint[] = [];
  return urls.filter((u) => {
    const h = hashes.get(u);
    if (h == null) return true;
    if (kept.some((k) => hamming(k, h) <= 8)) return false;
    kept.push(h);
    return true;
  });
};

async function main() {
  let q = sb.from("sites").select("slug,config").eq("publicado", true).order("slug");
  if (slugLike) q = q.like("slug", slugLike);
  const { data, error } = await q;
  if (error) throw error;

  let touched = 0;
  for (const r of (data ?? []) as { slug: string; config: Record<string, unknown> }[]) {
    const cfg = isRecord(r.config) ? r.config : null;
    const fotos = cfg && isRecord(cfg.fotos) ? cfg.fotos as { hero?: unknown; galeria?: unknown } : null;
    if (!fotos) continue;
    const galeria = Array.isArray(fotos.galeria) ? fotos.galeria.filter((u): u is string => typeof u === "string") : [];
    const hero = typeof fotos.hero === "string" ? fotos.hero : null;
    const urls = [...(hero ? [hero] : []), ...galeria];
    if (urls.length < 2) continue;

    const hashes = new Map<string, bigint | null>();
    await Promise.all([...new Set(urls)].map(async (u) => hashes.set(u, await ahashOf(u))));

    // hero conta primeiro — duplicata do hero na galeria sai
    const all = dedupe(urls, hashes);
    if (all.length === urls.length) continue;
    touched++;
    const removidas = urls.length - all.length;
    console.log(`  ${r.slug}: -${removidas} duplicata(s) ${DRY ? "[dry]" : ""}`);
    if (DRY) continue;
    const galNew = hero && all[0] === hero ? all.slice(1) : all.filter((u) => u !== hero);
    const cfgNew = { ...cfg, fotos: { ...fotos, galeria: galNew } };
    const { error: upErr } = await sb.from("sites").update({ config: cfgNew }).eq("slug", r.slug);
    if (upErr) console.error(`  ✗ ${r.slug}: ${upErr.message}`);
  }
  console.log(`\n${touched} sites com galeria deduplicada ${DRY ? "(dry)" : ""}.`);
}

main().catch((e) => { console.error(e); process.exit(1); });
