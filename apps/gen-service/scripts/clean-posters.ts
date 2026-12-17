/* Limpa panfletos/anúncios das mídias salvas de sites já gerados.
   Sites antigos guardaram pôsters do IG na galeria/igFeed antes do
   filtro KIND:ad|graphic existir — a visão reclassifica cada imagem
   e reescreve o config sem elas.

   Uso (raiz do repo):
     npx tsx --env-file=.env.local apps/gen-service/scripts/clean-posters.ts [--slug=teste-%] [--dry]
*/

import { createClient } from "@supabase/supabase-js";
import { describeReferenceImage } from "../src/generate.ts";
import { isRecord } from "../src/common.ts";

const args = process.argv.slice(2);
const DRY = args.includes("--dry");
const slugLike = args.find((a) => a.startsWith("--slug="))?.slice(7) ?? "teste-%";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) { console.error("Faltam SUPABASE envs"); process.exit(1); }
const sb = createClient(url, key, { auth: { persistSession: false } });

const OR_KEY = process.env.OPENROUTER_API_KEY ?? null;
const verdict = new Map<string, "photo" | "ad" | "graphic" | "?">();

async function kindOf(u: string): Promise<string> {
  const hit = verdict.get(u);
  if (hit) return hit;
  const v = await describeReferenceImage(OR_KEY, u).catch(() => null);
  const k = v?.kind ?? "?";
  verdict.set(u, k);
  return k;
}

async function main() {
  const { data, error } = await sb.from("sites").select("slug,config").like("slug", slugLike);
  if (error) throw error;
  for (const s of data ?? []) {
    const cfg = isRecord(s.config) ? s.config : {};
    const fotos = isRecord(cfg.fotos) ? cfg.fotos : {};
    const gal = Array.isArray(fotos.galeria) ? fotos.galeria.filter((x): x is string => typeof x === "string") : [];
    const feed = Array.isArray(cfg.igFeed) ? cfg.igFeed.filter((x): x is string => typeof x === "string") : [];
    const urls = [...new Set([...(typeof fotos.hero === "string" ? [fotos.hero] : []), ...gal, ...feed])];
    if (!urls.length) { console.log(`${s.slug}: sem mídia`); continue; }

    const drop = new Set<string>();
    for (const u of urls) {
      const k = await kindOf(u);
      if (k === "ad" || k === "graphic") { drop.add(u); console.log(`   ${k.padEnd(7)} ${u.slice(-70)}`); continue; }
      if (k === "?") {
        // "?" = provider não processou — geralmente blob morto no S3.
        // Confirma com GET range: 4xx → poda (img quebrada no site).
        const dead = await fetch(u, { headers: { Range: "bytes=0-1" }, signal: AbortSignal.timeout(12_000) })
          .then((r) => !r.ok)
          .catch(() => true);
        if (dead) { drop.add(u); console.log(`   dead    ${u.slice(-70)}`); }
        else console.log(`   ?       ${u.slice(-70)}`);
        continue;
      }
      console.log(`   ${k.padEnd(7)} ${u.slice(-70)}`);
    }
    if (!drop.size) { console.log(`${s.slug}: limpo (${urls.length} ok)`); continue; }

    const keep = (arr: string[]) => arr.filter((u) => !drop.has(u));
    const novo = {
      ...fotos,
      hero: typeof fotos.hero === "string" && drop.has(fotos.hero)
        ? keep(gal)[0] ?? null : fotos.hero,
      galeria: keep(gal),
    };
    const novoFeed = keep(feed);
    console.log(`${s.slug}: -${drop.size} pôsters → galeria ${gal.length}→${novo.galeria.length}, igFeed ${feed.length}→${novoFeed.length}`);
    if (DRY) continue;
    await sb.from("sites").update({
      config: { ...cfg, fotos: novo, igFeed: novoFeed },
      updated_at: new Date().toISOString(),
    }).eq("slug", s.slug);
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
