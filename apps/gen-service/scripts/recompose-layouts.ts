/* Recompõe config.layout dos sites publicados — "regeneração" estrutural
   sem custo de IA: re-roleta serviços/avaliações/galeria/contato/extras
   sobre os dados reais já salvos, respeitando o pool do nicho
   (config.tema.paleta) e o que cada site realmente tem de mídia.

   Uso (a partir da raiz do repo):
     npx tsx --env-file=.env.local apps/gen-service/scripts/recompose-layouts.ts [paleta] [--dry]
   Ex.:  ... recompose-layouts.ts trattoria --dry   (só mostra o que faria)
         ... recompose-layouts.ts                  (todos os nichos) */

import { createClient } from "@supabase/supabase-js";
import { composeSiteLayout } from "../src/generate.ts";
import { isRecord } from "../src/common.ts";

const args = process.argv.slice(2);
const paletaArg = args.find((a) => !a.startsWith("--"));
const DRY = args.includes("--dry");
const slugLike = args.find((a) => a.startsWith("--slug="))?.slice(7);

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Faltam NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY no env.");
  process.exit(1);
}
const sb = createClient(url, key, { auth: { persistSession: false } });

type Row = { slug: string; tipo: string; config: Record<string, unknown> };

const paletaOf = (cfg: Record<string, unknown>): string => {
  const tema = isRecord(cfg.tema) ? cfg.tema : {};
  return typeof tema.paleta === "string" && tema.paleta ? tema.paleta : "generico";
};

async function main() {
  let q = sb.from("sites")
    .select("slug,tipo,config")
    .eq("publicado", true)
    .order("slug");
  if (slugLike) q = q.like("slug", slugLike);
  const { data, error } = await q;
  if (error) throw error;
  const rows = (data ?? []) as Row[];
  const alvo = paletaArg ? rows.filter((r) => paletaOf(r.config ?? {}) === paletaArg) : rows;
  console.log(`${alvo.length} sites ${paletaArg ? `(nicho ${paletaArg})` : ""} ${DRY ? "[dry-run]" : ""}`);

  const porNicho = new Map<string, number>();
  let mudados = 0;
  for (const [i, r] of alvo.entries()) {
    const cfg = isRecord(r.config) ? r.config : {};
    const paleta = paletaOf(cfg);
    porNicho.set(paleta, (porNicho.get(paleta) ?? 0) + 1);
    // seed nova por site+instante → estrutura diferente da anterior e entre sites
    const seed = (Date.now() + i * 7919) >>> 0;
    const layout = composeSiteLayout(cfg, paleta, seed);
    const antes = JSON.stringify(isRecord(cfg.layout) ? cfg.layout : null);
    const depois = JSON.stringify(layout);
    if (antes === depois) continue;
    mudados++;
    if (DRY) {
      console.log(`  ${r.slug} [${paleta}] → ${depois.slice(0, 140)}`);
      continue;
    }
    const { error: upErr } = await sb.from("sites")
      .update({ config: { ...cfg, layout } })
      .eq("slug", r.slug);
    if (upErr) console.error(`  ✗ ${r.slug}: ${upErr.message}`);
  }
  console.log(`\n${mudados} sites recom-postos${DRY ? " (dry)" : ""}.`);
  console.log("Nichos:", [...porNicho.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}:${v}`).join("  "));
}

main().catch((e) => { console.error(e); process.exit(1); });
