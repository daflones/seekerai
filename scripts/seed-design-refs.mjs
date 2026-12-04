#!/usr/bin/env node
// Seed da Creative Reference Library: envia imagens de design-refs/
// para o bucket site-assets (design-lib/) e registra a catalogação.
//
// Uso:
//   1. Coloque as imagens em design-refs/ (png/jpg/jpeg/webp).
//   2. (Opcional) crie design-refs/refs.json:
//      { "arquivo.png": { "nome": "...", "nichos": ["gastronomia"], ... } }
//      — campos iguais às colunas de social_design_refs.
//   3. node scripts/seed-design-refs.mjs [--approve]
//      --approve  marca status='aprovada' (default: 'pendente')
//      --negative marca polaridade='negativa'
//
// Imagens já cadastradas (mesmo arquivo no storage) são atualizadas,
// não duplicadas. Nenhuma API paga é consumida.

import { createClient } from "@supabase/supabase-js";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join, basename, extname } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const env = readFileSync(join(root, ".env"), "utf8");
const get = (k) => env.match(new RegExp(`^${k}=(.*)$`, "m"))?.[1]?.trim();
const url = get("NEXT_PUBLIC_SUPABASE_URL");
const key = get("SUPABASE_SERVICE_ROLE_KEY") || get("SUPABASE_SECRET_KEY");
if (!url || !key) { console.error("Faltam NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY no .env"); process.exit(1); }
const sb = createClient(url, key);

const args = process.argv.slice(2);
const approve = args.includes("--approve");
const negative = args.includes("--negative");
const dir = join(root, "design-refs");
const META_PATH = join(dir, "refs.json");
const meta = existsSync(META_PATH) ? JSON.parse(readFileSync(META_PATH, "utf8")) : {};

const MIME = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp" };
const files = readdirSync(dir).filter((f) => MIME[extname(f).toLowerCase()]);
if (!files.length) { console.log("Nenhuma imagem em design-refs/"); process.exit(0); }

const META_STR = ["nome", "origem", "composicao", "tipografia", "fotografia", "cromatica", "nota_interna",
  "densidade_texto", "intensidade_grafica", "humanizacao", "cta"];
const META_ARR = ["nichos", "linguagem", "personalidade", "tipo_conteudo", "formato",
  "elementos", "pontos_fortes", "principios", "evitar"];

let ok = 0, skip = 0;
for (const f of files) {
  const ext = extname(f).toLowerCase();
  const m = meta[f] ?? {};
  const row = {
    nome: m.nome || f.replace(ext, "").replace(/[-_]/g, " "),
    origem: m.origem || "curadoria_interna",
    status: m.status || (approve ? "aprovada" : "pendente"),
    polaridade: m.polaridade || (negative ? "negativa" : "positiva"),
  };
  for (const k of META_STR) if (m[k] != null) row[k] = String(m[k]).slice(0, 800);
  for (const k of META_ARR) if (Array.isArray(m[k])) row[k] = m[k].map((x) => String(x).slice(0, 80)).slice(0, 20);

  // Storage rejeita não-ASCII na key (acentos); espaços passam. Slug só quando necessário.
  const key = /[^\x20-\x7e]/.test(f)
    ? f.normalize("NFD").replace(/[̀-ͯ]/g, "")
        .replace(/[^A-Za-z0-9._-]+/g, "-").replace(/-{2,}/g, "-").replace(/^-|-$/g, "").toLowerCase()
    : f;
  const path = `design-lib/${key}`;
  const buf = readFileSync(join(dir, f));
  const up = await sb.storage.from("site-assets").upload(path, buf, { contentType: MIME[ext], upsert: true });
  if (up.error) { console.log(`${f}: upload falhou — ${up.error.message}`); skip++; continue; }
  const publicUrl = sb.storage.from("site-assets").getPublicUrl(path).data.publicUrl;

  // Upsert por arquivo (não duplica quem já foi cadastrado).
  const { data: existing } = await sb.from("social_design_refs")
    .select("id").eq("arquivo", publicUrl).maybeSingle();
  if (existing) {
    await sb.from("social_design_refs").update(row).eq("id", existing.id);
    console.log(`${f}: atualizado (${existing.id.slice(0, 8)})`);
  } else {
    const { data, error } = await sb.from("social_design_refs").insert({ ...row, arquivo: publicUrl }).select("id").single();
    if (error) { console.log(`${f}: insert falhou — ${error.message}`); skip++; continue; }
    console.log(`${f}: criado (${data.id.slice(0, 8)}) [${row.status}/${row.polaridade}]`);
  }
  ok++;
}
console.log(`\n${ok} referência(s) sincronizadas, ${skip} ignorada(s).`);
