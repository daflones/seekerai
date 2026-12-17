/* Remove imagens quase pretas dos sites publicados — frames de reel
   escuros e scans sem luz (média de luminância < 18) quebram hero e
   galeria. Baixa cada URL referenciada em config.fotos, mede com sharp
   e troca o hero por uma foto clara / filtra a galeria.

   Uso (a partir da raiz do repo):
     npx tsx --env-file=.env.local apps/gen-service/scripts/prune-dark-images.ts [--dry] [--slug=teste-%] */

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

const lumaOf = async (u: string): Promise<number | null> => {
  try {
    const res = await fetch(u, { signal: AbortSignal.timeout(15_000) });
    if (!res.ok) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 400) return null;
    const sharp = (await import("sharp")).default;
    const stats = await sharp(buf).stats();
    return stats.channels.slice(0, 3).reduce((a, c) => a + c.mean, 0) / Math.min(3, stats.channels.length);
  } catch { return null; }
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
    const urls = [typeof fotos.hero === "string" ? fotos.hero : null, ...galeria].filter((u): u is string => Boolean(u));
    if (!urls.length) continue;

    // mede todas em paralelo (pool pequeno por site)
    const lumas = new Map<string, number | null>();
    await Promise.all([...new Set(urls)].map(async (u) => lumas.set(u, await lumaOf(u))));
    const dark = (u: string) => { const l = lumas.get(u); return l !== null && l !== undefined && l < 18; };

    const heroDark = typeof fotos.hero === "string" && dark(fotos.hero);
    const galDark = galeria.filter(dark);
    if (!heroDark && !galDark.length) continue;
    touched++;
    console.log(`  ${r.slug}: hero=${heroDark ? "escuro" : "ok"} galeria=${galDark.length} escuras ${DRY ? "[dry]" : ""}`);
    if (DRY) continue;

    const galNew = galeria.filter((u) => !dark(u));
    const cfgNew = { ...cfg, fotos: { ...fotos, galeria: galNew } };
    if (heroDark) {
      // hero escuro: promove a primeira foto clara da galeria
      (cfgNew.fotos as { hero?: unknown }).hero = galNew[0] ?? fotos.hero;
      (cfgNew.fotos as { galeria?: unknown }).galeria = galNew.slice(1);
    }
    const { error: upErr } = await sb.from("sites").update({ config: cfgNew }).eq("slug", r.slug);
    if (upErr) console.error(`  ✗ ${r.slug}: ${upErr.message}`);
  }
  console.log(`\n${touched} sites com imagem escura ${DRY ? "(dry)" : "corrigidos"}.`);
}

main().catch((e) => { console.error(e); process.exit(1); });
