/* Dedup servicos[].foto nos sites publicados — quando a IA apontou o
   mesmo índice pra dois serviços, a vitrine mostra a MESMA foto duas
   vezes lado a lado. O segundo card volta pra texto (foto=null).

   Uso (a partir da raiz do repo):
     npx tsx --env-file=.env.local apps/gen-service/scripts/dedupe-service-photos.ts [--dry] [--slug=teste-%] */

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

async function main() {
  let q = sb.from("sites").select("slug,config").eq("publicado", true).order("slug");
  if (slugLike) q = q.like("slug", slugLike);
  const { data, error } = await q;
  if (error) throw error;

  let touched = 0;
  for (const r of (data ?? []) as { slug: string; config: Record<string, unknown> }[]) {
    const cfg = isRecord(r.config) ? r.config : null;
    const svc = cfg && Array.isArray(cfg.servicos) ? (cfg.servicos as Record<string, unknown>[]) : null;
    if (!svc) continue;
    const seen = new Set<string>();
    let dup = false;
    for (const s of svc) {
      if (typeof s.foto !== "string" || !s.foto) continue;
      if (seen.has(s.foto)) { s.foto = null; dup = true; } else seen.add(s.foto);
    }
    if (!dup) continue;
    touched++;
    console.log(`  ${r.slug} ${DRY ? "[dry]" : "→ foto duplicada removida"}`);
    if (DRY) continue;
    const { error: upErr } = await sb.from("sites").update({ config: cfg }).eq("slug", r.slug);
    if (upErr) console.error(`  ✗ ${r.slug}: ${upErr.message}`);
  }
  console.log(`\n${touched} sites com foto de serviço duplicada ${DRY ? "(dry)" : "corrigidos"}.`);
}

main().catch((e) => { console.error(e); process.exit(1); });
