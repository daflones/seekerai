import { it } from "vitest";
import sharp from "sharp";
import { writeFileSync, mkdirSync, rmSync, existsSync, readFileSync } from "fs";
import { createClient } from "@supabase/supabase-js";
import { extractAdaptive, makeVariants, qualityCheck, bestLogoZone, haloPixels, type ExtractResult } from "./logo-engine";

type EvidOut = { r: ExtractResult; v: Awaited<ReturnType<typeof makeVariants>> };
const OUT = process.cwd() + "/../../evidence/social/logo-engine-v2";

const cases: [string, string][] = [
  ["01-preta-sobre-branco", `<svg xmlns="http://www.w3.org/2000/svg" width="500" height="500"><rect width="500" height="500" fill="#ffffff"/><circle cx="250" cy="250" r="150" fill="none" stroke="#111111" stroke-width="45"/><text x="250" y="270" font-size="64" font-family="serif" text-anchor="middle" fill="#111111">DM</text></svg>`],
  ["02-branca-sobre-preto", `<svg xmlns="http://www.w3.org/2000/svg" width="500" height="500"><rect width="500" height="500" fill="#0d1b2a"/><text x="250" y="285" font-size="110" font-family="serif" text-anchor="middle" fill="#f5f5f0">NOMA</text></svg>`],
  ["03-interior-claro", `<svg xmlns="http://www.w3.org/2000/svg" width="500" height="500"><rect width="500" height="500" fill="#ffffff"/><rect x="110" y="150" width="280" height="200" rx="24" fill="#1b3a5c"/><text x="250" y="268" font-size="76" font-family="sans-serif" text-anchor="middle" fill="#ffffff">MAR</text></svg>`],
  ["04-multicolor", `<svg xmlns="http://www.w3.org/2000/svg" width="500" height="500"><rect width="500" height="500" fill="#f4f4f4"/><circle cx="200" cy="230" r="95" fill="#e63946"/><circle cx="300" cy="230" r="95" fill="#2a9d8f" opacity="0.85"/><text x="250" y="410" font-size="52" font-family="sans-serif" text-anchor="middle" fill="#264653">duo</text></svg>`],
];

async function evidencia(name: string, orig: Buffer, linhas: string[]) {
  writeFileSync(`${OUT}/originais/${name}.png`, orig);
  const r = await extractAdaptive(orig);
  if (!r) { linhas.push(`| ${name} | FALHOU | — | — | — | — | — |`); return null; }
  const pasta = r.alphaCoverage > 0.02 ? "aprovadas" : "rejeitados";
  writeFileSync(`${OUT}/${pasta}/${name}-transparente.png`, r.png);
  const v = await makeVariants(r.png);
  if (v.branca.png) writeFileSync(`${OUT}/${v.branca.status === "aprovada" ? "aprovadas" : "revisao"}/${name}-branca.png`, v.branca.png);
  if (v.preta.png) writeFileSync(`${OUT}/${v.preta.status === "aprovada" ? "aprovadas" : "revisao"}/${name}-preta.png`, v.preta.png);
  const qc = await qualityCheck(r.png);
  for (const [suf, bg] of [["claro", { r: 220, g: 220, b: 220 }], ["escuro", { r: 15, g: 20, b: 35 }]] as const) {
    writeFileSync(`${OUT}/${pasta}/${name}-sobre-${suf}.png`,
      await sharp({ create: { width: r.w, height: r.h, channels: 4, background: bg } })
        .composite([{ input: r.png }]).png().toBuffer());
  }
  // quadriculado clássico de transparência (xadrez cinza) — evidência
  // visual direta do alpha real, em resolução integral.
  const cell = Math.max(10, Math.round(Math.min(r.w, r.h) / 24));
  const sq = Buffer.alloc(cell * cell * 4);
  for (let i = 0; i < cell * cell; i++) { sq[i * 4] = sq[i * 4 + 1] = sq[i * 4 + 2] = 210; sq[i * 4 + 3] = 255; }
  const checker = await sharp({
    create: { width: r.w, height: r.h, channels: 4, background: { r: 245, g: 245, b: 245 } },
  }).composite([{ input: await sharp(sq, { raw: { width: cell, height: cell, channels: 4 } })
      .png().toBuffer(), tile: true }, { input: r.png }]).png().toBuffer();
  writeFileSync(`${OUT}/${pasta}/${name}-quadriculado.png`, checker);
  const halo = await haloPixels(r.png, r.bg);
  linhas.push(`| ${name} | ${r.method} | ${(r.alphaCoverage * 100).toFixed(0)}% | ${r.interiorRemoved}/${r.interiorKept}/${r.interiorAmbiguous} | ${qc.confiancaLocal.toFixed(2)} | halo:${halo}px | branca:${v.branca.status} preta:${v.preta.status} | ${[...qc.problemas, ...r.warnings].join(";") || "—"} |`);
  return { r, v };
}

// vitest não carrega .env automaticamente — precisamos das credenciais
// Supabase para processar logos reais do storage (só leitura).
function loadEnv() {
  for (const p of [`${process.cwd()}/../../.env`, `${process.cwd()}/.env.local`, `${process.cwd()}/.env`]) {
    if (!existsSync(p)) continue;
    for (const line of readFileSync(p, "utf8").split("\n")) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
  }
}

it("evidencias", { timeout: 180_000 }, async () => {
  loadEnv();
  // limpa só as pastas de imagem — documentos (.md) e propostas são preservados
  for (const d of ["originais", "aprovadas", "revisao", "rejeitados", "composicao"]) {
    rmSync(`${OUT}/${d}`, { recursive: true, force: true });
    mkdirSync(`${OUT}/${d}`, { recursive: true });
  }
  const linhas: string[] = [];
  const logos: ({ name: string } & EvidOut)[] = [];
  for (const [name, svg] of cases) {
    const res = await evidencia(name, await sharp(Buffer.from(svg)).png().toBuffer(), linhas);
    if (res) logos.push({ name, ...res });
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (url && key) {
    const sb = createClient(url, key);
    const { data: assets } = await sb.from("social_assets").select("id,url,nome,workspace_id,meta")
      .eq("tipo", "logo").order("created_at", { ascending: false }).limit(14);
    const seen = new Set<string>();
    const byWs = new Map<string, { name: string } & EvidOut>();
    for (const a of assets ?? []) {
      const tag = `real-${String(a.nome ?? a.id).replace(/[^a-z0-9]+/gi, "-").toLowerCase().slice(0, 34)}`;
      if (seen.has(tag)) continue; seen.add(tag);
      const res = await fetch(a.url).catch(() => null);
      if (!res?.ok) continue;
      const out = await evidencia(tag, Buffer.from(await res.arrayBuffer()), linhas);
      if (out) { logos.push({ name: tag, ...out }); byWs.set(String(a.workspace_id), { name: tag, ...out }); }
    }

    // Composição em ARTE REAL aprovada — a logo do MESMO workspace da arte
    // (como o UCF fará em produção), nunca um par misturado.
    const { data: posts } = await sb.from("social_posts")
      .select("id,images,workspace_id,meta").not("images", "is", null)
      .order("created_at", { ascending: false }).limit(60);
    let comps = 0;
    for (const p of posts ?? []) {
      if (comps >= 5) break;
      const artUrl = Array.isArray(p.images) ? p.images[0] : null;
      const logo = byWs.get(String(p.workspace_id));
      if (!artUrl || !logo) continue;
      const artRes = await fetch(artUrl).catch(() => null);
      if (!artRes?.ok) continue;
      const art = Buffer.from(await artRes.arrayBuffer());
      const { zona, preferBranca } = await bestLogoZone(art, 40);
      const pick = preferBranca ? (logo.v.branca.png ?? logo.r.png) : (logo.v.preta.png ?? logo.r.png);
      const am = await sharp(art).metadata();
      const lw = Math.round((am.width ?? 1000) * zona.w / 100);
      const comp = await sharp(art).composite([{
        input: await sharp(pick).resize({ width: lw }).png().toBuffer(),
        left: Math.round((am.width ?? 1000) * zona.x / 100),
        top: Math.round((am.height ?? 1000) * zona.y / 100),
      }]).png().toBuffer();
      writeFileSync(`${OUT}/composicao/arte-real-${comps + 1}-${logo.name.slice(0, 20)}.png`, comp);
      linhas.push(`Composição arte real ${comps + 1}: ${logo.name} → zona ${JSON.stringify(zona)} variante=${preferBranca ? "branca" : "preta"}`);
      comps++;
    }
  }

  writeFileSync(`${OUT}/RESULTADOS.md`, `# Evidências Logo Engine V2.2\n\nOrganização: originais/ · aprovadas/ · revisao/ · rejeitados/ · composicao/\n\n| caso | método | alpha | interior rem/kept/amb | QC | halo | variantes | notas |\n|---|---|---|---|---|---|---|---|\n${linhas.join("\n")}\n`);
});
