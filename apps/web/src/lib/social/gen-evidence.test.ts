import { it } from "vitest";
import sharp from "sharp";
import { writeFileSync, mkdirSync } from "fs";
import { createClient } from "@supabase/supabase-js";
import { extractAdaptive, makeVariants, qualityCheck, bestLogoZone } from "./logo-engine";
const OUT = process.cwd() + "/../../evidence/social/logo-engine-v2";

const cases: [string, string][] = [
  ["01-preta-sobre-branco", `<svg xmlns="http://www.w3.org/2000/svg" width="500" height="500"><rect width="500" height="500" fill="#ffffff"/><circle cx="250" cy="250" r="150" fill="none" stroke="#111111" stroke-width="45"/><text x="250" y="270" font-size="64" font-family="serif" text-anchor="middle" fill="#111111">DM</text></svg>`],
  ["02-branca-sobre-preto", `<svg xmlns="http://www.w3.org/2000/svg" width="500" height="500"><rect width="500" height="500" fill="#0d1b2a"/><text x="250" y="285" font-size="110" font-family="serif" text-anchor="middle" fill="#f5f5f0">NOMA</text></svg>`],
  ["03-interior-claro", `<svg xmlns="http://www.w3.org/2000/svg" width="500" height="500"><rect width="500" height="500" fill="#ffffff"/><rect x="110" y="150" width="280" height="200" rx="24" fill="#1b3a5c"/><text x="250" y="268" font-size="76" font-family="sans-serif" text-anchor="middle" fill="#ffffff">MAR</text></svg>`],
  ["04-multicolor", `<svg xmlns="http://www.w3.org/2000/svg" width="500" height="500"><rect width="500" height="500" fill="#f4f4f4"/><circle cx="200" cy="230" r="95" fill="#e63946"/><circle cx="300" cy="230" r="95" fill="#2a9d8f" opacity="0.85"/><text x="250" y="410" font-size="52" font-family="sans-serif" text-anchor="middle" fill="#264653">duo</text></svg>`],
];

async function evidencia(name: string, orig: Buffer, linhas: string[]) {
  writeFileSync(`${OUT}/${name}-orig.png`, orig);
  const r = await extractAdaptive(orig);
  if (!r) { linhas.push(`| ${name} | FALHOU | — | — | — | — | sem saída |`); return null; }
  writeFileSync(`${OUT}/${name}-transparente.png`, r.png);
  const v = await makeVariants(r.png);
  if (v.branca.png) writeFileSync(`${OUT}/${name}-branca.png`, v.branca.png);
  if (v.preta.png) writeFileSync(`${OUT}/${name}-preta.png`, v.preta.png);
  const qc = await qualityCheck(r.png);
  for (const [suf, bg] of [["claro", { r: 220, g: 220, b: 220 }], ["escuro", { r: 15, g: 20, b: 35 }]] as const) {
    const prev = await sharp({ create: { width: r.w, height: r.h, channels: 4, background: bg } })
      .composite([{ input: r.png }]).png().toBuffer();
    writeFileSync(`${OUT}/${name}-sobre-${suf}.png`, prev);
  }
  linhas.push(`| ${name} | ${r.method} | ${r.kind} | ${(r.alphaCoverage * 100).toFixed(0)}% | int:${r.interiorRemoved}/k:${r.interiorKept}/a:${r.interiorAmbiguous} | ${qc.confiancaLocal.toFixed(2)} | branca:${v.branca.status} preta:${v.preta.status} | ${qc.problemas.join(";") || "—"} |`);
  return { r, v };
}

it("evidencias", { timeout: 120_000 }, async () => {
  mkdirSync(OUT, { recursive: true });
  const linhas: string[] = [];
  for (const [name, svg] of cases) await evidencia(name, await sharp(Buffer.from(svg)).png().toBuffer(), linhas);

  // Logos REAIS autorizadas do storage (somente leitura — originais intactos)
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (url && key) {
    const sb = createClient(url, key);
    const { data: assets } = await sb.from("social_assets").select("id,url,nome,workspace_id,meta")
      .eq("tipo", "logo").order("created_at", { ascending: false }).limit(12);
    for (const a of assets ?? []) {
      const res = await fetch(a.url).catch(() => null);
      if (!res?.ok) continue;
      const raw = Buffer.from(await res.arrayBuffer());
      const tag = `real-${String(a.nome ?? a.id).replace(/[^a-z0-9]+/gi, "-").toLowerCase().slice(0, 30)}`;
      await evidencia(tag, raw, linhas);
    }
  }

  // composição UCF sobre arte sintética (sem gerar arte nova)
  const art = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="600" height="750"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c9d8e8"/><stop offset="1" stop-color="#1b3a5c"/></linearGradient></defs><rect width="600" height="750" fill="url(#g)"/><text x="300" y="120" font-size="60" font-family="serif" text-anchor="middle" fill="#ffffff">Arte UCF</text></svg>`)).png().toBuffer();
  const rr = await extractAdaptive(await sharp(Buffer.from(cases[0][1])).png().toBuffer());
  const vv = await makeVariants(rr!.png);
  const { zona, preferBranca } = await bestLogoZone(art, 40);
  const pick = preferBranca ? (vv.branca.png ?? vv.preta.png ?? rr!.png) : (vv.preta.png ?? rr!.png);
  const lw = Math.round(600 * zona.w / 100);
  const comp = await sharp(art).composite([{ input: await sharp(pick).resize({ width: lw }).png().toBuffer(), left: Math.round(600 * zona.x / 100), top: Math.round(750 * zona.y / 100) }]).png().toBuffer();
  writeFileSync(`${OUT}/05-composicao-ucf.png`, comp);
  linhas.push(`\nComposição UCF: zona ${JSON.stringify(zona)}, variante ${preferBranca ? "branca" : "preta"} (DM — anel preservado)`);
  writeFileSync(`${OUT}/RESULTADOS.md`, `# Evidências Logo Engine V2.1\n\n| caso | método | tipo | alpha | interior rem/kept/amb | QC | variantes | problemas |\n|---|---|---|---|---|---|---|---|\n${linhas.join("\n")}\n`);
});
