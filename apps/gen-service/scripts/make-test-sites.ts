/* Sites de teste por nicho — clona o site publicado mais rico de cada
   paleta para um slug `teste-<paleta>` (sem custo de IA: copia o config
   real, recompõe só o layout). Serve pra QA visual por nicho:
   iterar elementos/CSS contra dados de verdade.

   Uso (a partir da raiz do repo):
     npx tsx --env-file=.env.local apps/gen-service/scripts/make-test-sites.ts [paleta] [--dry]
*/

import { createClient } from "@supabase/supabase-js";
import { composeSiteLayout } from "../src/generate.ts";
import { isRecord } from "../src/common.ts";

const args = process.argv.slice(2);
const paletaArg = args.find((a) => !a.startsWith("--"));
const DRY = args.includes("--dry");

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Faltam NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY no env.");
  process.exit(1);
}
const sb = createClient(url, key, { auth: { persistSession: false } });

type Row = {
  slug: string; tipo: string; nome: string; config: Record<string, unknown>;
  publicado: boolean;
};

const paletaOf = (cfg: Record<string, unknown>): string => {
  const tema = isRecord(cfg.tema) ? cfg.tema : {};
  return typeof tema.paleta === "string" && tema.paleta ? tema.paleta : "generico";
};
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

/** Quão "rica" é a config pra avaliação visual: mídia pesa mais. */
function richness(cfg: Record<string, unknown>): number {
  const fotos = isRecord(cfg.fotos) ? cfg.fotos : {};
  const aval = isRecord(cfg.avaliacoes) ? cfg.avaliacoes : {};
  let s = 0;
  s += arr(fotos.galeria).length * 3;
  s += arr(cfg.videos).length * 2;
  s += arr(cfg.igFeed).length;
  s += arr(cfg.servicos).length;
  s += arr(aval.itens).length;
  s += arr(cfg.diferenciais).length;
  s += arr(cfg.ofertas).length * 2;
  s += arr(cfg.profissionais).length * 2;
  if (isRecord(cfg.compare)) s += 4;
  if (fotos.hero) s += 1;
  return s;
}

async function main() {
  // Configs são grandes — pagina pra não estourar o statement timeout.
  const rows: Row[] = [];
  for (let from = 0; ; from += 80) {
    const { data, error } = await sb.from("sites")
      .select("slug,tipo,nome,config,publicado")
      .eq("publicado", true)
      .not("slug", "like", "teste-%")
      .order("slug")
      .range(from, from + 79);
    if (error) throw error;
    rows.push(...((data ?? []) as Row[]));
    if (!data || data.length < 80) break;
  }

  // Top-5 candidatos por paleta (por riqueza) — depois filtra por
  // mídia viva: site com catálogo órfão (S3 sem bytes) renderiza slots
  // vazios e não serve pra QA visual.
  const cand = new Map<string, { row: Row; score: number }[]>();
  for (const r of rows) {
    const cfg = isRecord(r.config) ? r.config : {};
    const paleta = paletaOf(cfg);
    if (paletaArg && paleta !== paletaArg) continue;
    const list = cand.get(paleta) ?? [];
    list.push({ row: r, score: richness(cfg) });
    list.sort((a, b) => b.score - a.score);
    if (list.length > 12) list.length = 12;
    cand.set(paleta, list);
  }

  const urlsOf = (cfg: Record<string, unknown>): string[] => {
    const fotos = isRecord(cfg.fotos) ? cfg.fotos : {};
    return [fotos.hero, ...arr(fotos.galeria)].filter((u): u is string => typeof u === "string" && Boolean(u));
  };
  const isLive = async (cfg: Record<string, unknown>): Promise<boolean> => {
    const urls = urlsOf(cfg);
    if (!urls.length) return true; // sem mídia não dá pra testar — não é "morto"
    for (const u of urls.slice(0, 3)) {
      try {
        const res = await fetch(u, { method: "GET", headers: { Range: "bytes=0-10" }, signal: AbortSignal.timeout(8000) });
        res.body?.cancel();
        if (res.ok || res.status === 206) return true;
      } catch { /* host morto */ }
    }
    return false;
  };

  const best = new Map<string, { row: Row; score: number; live: boolean }>();
  await Promise.all([...cand.entries()].map(async ([paleta, list]) => {
    for (const c of list) {
      if (await isLive(c.row.config ?? {})) { best.set(paleta, { ...c, live: true }); return; }
    }
    const c = list[0];
    if (c) best.set(paleta, { ...c, live: false });
  }));

  console.log(`${best.size} nichos com candidato${DRY ? " [dry-run]" : ""}`);
  for (const [paleta, { row, score, live }] of [...best.entries()].sort()) {
    const slug = `teste-${paleta}`;
    const cfg = structuredClone(isRecord(row.config) ? row.config : {}) as Record<string, unknown>;
    cfg.layout = composeSiteLayout(cfg, paleta, (Date.now() + paleta.length * 7919) >>> 0);
    console.log(`  ${paleta.padEnd(12)} ← ${row.slug} (score ${score}${live ? "" : ", MÍDIA MORTA"}) → ${slug}`);
    console.log(`    layout: ${JSON.stringify(cfg.layout).slice(0, 150)}`);
    if (DRY) continue;
    await sb.from("sites").delete().eq("slug", slug);
    const { error: insErr } = await sb.from("sites").insert({
      slug,
      tipo: row.tipo,
      nome: `Teste ${paleta} — ${row.nome}`,
      lead_id: null,
      owner_id: null,
      publicado: true,
      sem_expiracao: true,
      config: cfg,
    });
    if (insErr) console.error(`    ✗ ${slug}: ${insErr.message}`);
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
