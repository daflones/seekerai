// Purga a mídia scrapeada re-hospedada no bucket site-assets — os sites
// agora servem vídeos/fotos pela URL remota (CDN do Instagram/Google).
//   video-*   ~9MB cada — O vilão do egress (autoplay em ~50% dos sites)
//   real-*/maps-*  fotos scrapeadas (~200KB cada)
//   ai-*      NUNCA apaga: são imagens GERADAS (não têm URL remota).
// Uso:  node scripts/purge-site-media.mjs            → só video-*
//       node scripts/purge-site-media.mjs --images   → video+real+maps
//       node scripts/purge-site-media.mjs --dry-run  → só mede, não apaga

import { readFileSync } from "node:fs";

const env = Object.fromEntries(
  readFileSync(new URL("../.env.local", import.meta.url), "utf8")
    .split("\n").filter((l) => /^[A-Z_]+=/.test(l))
    .map((l) => { const i = l.indexOf("="); return [l.slice(0, i), l.slice(i + 1).trim()]; }),
);
const SB = env.SUPABASE_URL ?? env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = env.SUPABASE_SECRET_KEY ?? env.SUPABASE_SERVICE_ROLE_KEY;
const BUCKET = "site-assets";
const WITH_IMAGES = process.argv.includes("--images");
const DRY = process.argv.includes("--dry-run");
const MATCH = WITH_IMAGES ? /^(video|real|maps)-/ : /^video-/;

const H = { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" };
const list = (prefix) => fetch(`${SB}/storage/v1/object/list/${BUCKET}`, {
  method: "POST", headers: H, body: JSON.stringify({ prefix, limit: 1000 }),
  signal: AbortSignal.timeout(30_000),
}).then((r) => (r.ok ? r.json() : [])).catch(() => []);

const root = await list("");
const folders = root.filter((f) => !f.metadata?.size).map((f) => f.name);
console.log(`${folders.length} pastas de site — modo ${DRY ? "dry-run" : WITH_IMAGES ? "videos+imagens" : "videos"}`);

let files = 0, bytes = 0, deleted = 0, errs = 0;
for (const dir of folders) {
  const items = (await list(dir)).filter((f) => f.metadata?.size && MATCH.test(f.name));
  const paths = items.map((f) => `${dir}/${f.name}`);
  files += paths.length;
  bytes += items.reduce((t, f) => t + f.metadata.size, 0);
  if (DRY || !paths.length) continue;
  // DELETE /object/{bucket} com body {prefixes:[...]} — remove em lote.
  for (let i = 0; i < paths.length; i += 50) {
    const batch = paths.slice(i, i + 50);
    const r = await fetch(`${SB}/storage/v1/object/${BUCKET}`, {
      method: "DELETE", headers: H, body: JSON.stringify({ prefixes: batch }),
      signal: AbortSignal.timeout(30_000),
    }).catch(() => null);
    if (r?.ok) deleted += batch.length;
    else { errs++; console.log(`  FAIL delete ${dir} (${r?.status})`); }
  }
  await new Promise((r) => setTimeout(r, 60));
}
console.log(`\n${files} arquivos = ${(bytes / 1073741824).toFixed(2)} GB ${DRY ? "encontrados" : `— ${deleted} apagados, ${errs} erros`}`);
