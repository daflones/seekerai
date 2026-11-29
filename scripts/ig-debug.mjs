// Diagnóstico pontual: o que o ig_cache tem pro handle e o que a API
// ScrapeCreators devolve hoje. Rode: node --env-file=.env scripts/ig-debug.mjs <handle>
import { createRequire } from "node:module";
import { createDecipheriv } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(path.join(root, "apps/web/package.json"));
const { createClient } = require("@supabase/supabase-js");

const handle = (process.argv[2] || "quiosquedumare").replace(/^@/, "");
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
const admin = createClient(url, key, { auth: { persistSession: false } });

function decrypt(envelope, context) {
  const [, iv, tag, data] = envelope.split(".");
  const d = createDecipheriv("aes-256-gcm", Buffer.from(process.env.APP_ENCRYPTION_KEY, "base64"), Buffer.from(iv, "base64"));
  d.setAAD(Buffer.from(context, "utf8"));
  d.setAuthTag(Buffer.from(tag, "base64"));
  return Buffer.concat([d.update(Buffer.from(data, "base64")), d.final()]).toString("utf8");
}

// 1 — cache
const { data: hit } = await admin.from("ig_cache").select("perfil,media,perfil_at,media_at").eq("handle", handle).maybeSingle();
console.log("=== ig_cache ===");
if (!hit) console.log("sem linha");
else {
  console.log("perfil_at:", hit.perfil_at, "| media_at:", hit.media_at);
  const m = hit.media;
  console.log("media.images:", Array.isArray(m?.images) ? m.images.length : JSON.stringify(m)?.slice(0, 200));
  console.log("media.captions:", Array.isArray(m?.captions) ? m.captions.length : 0);
}

// 2 — chaves ScrapeCreators em integration_secrets
const { data: secrets } = await admin.from("integration_secrets").select("nome,valor_criptografado").eq("provedor", "edge");
const keys = ["SCRAPECREATORS_API_KEY", "SCRAPECREATORS_API_KEY_2"]
  .filter((n) => process.env[n])
  .map((n) => ({ nome: `${n} (env)`, key: process.env[n] }));
keys.push(...(secrets ?? []).filter((s) => /^SCRAPECREATORS/.test(s.nome)).map((s) => {
  try { return { nome: s.nome, key: decrypt(String(s.valor_criptografado), `edge:${s.nome}`) }; }
  catch { return { nome: s.nome, key: null }; }
}));
console.log("=== chaves ===", keys.map((k) => `${k.nome}: ${k.key ? "ok" : "SEM DESCRIPTOGRAFAR"}`).join(" | ") || "nenhuma");

// 3 — chamadas reais
for (const { nome, key } of keys.filter((k) => k.key).slice(0, 1)) {
  for (const endpoint of ["/v1/instagram/profile", "/v1/instagram/user/posts"]) {
    const res = await fetch(`https://api.scrapecreators.com${endpoint}?handle=${encodeURIComponent(handle)}`, {
      headers: { "x-api-key": key, accept: "application/json" },
    }).catch((e) => null);
    if (!res) { console.log(endpoint, "→ fetch falhou"); continue; }
    const d = await res.json().catch(() => null);
    console.log(`\n=== ${endpoint} (${nome}) HTTP ${res.status} ===`);
    const s = JSON.stringify(d);
    console.log(s.length > 1200 ? s.slice(0, 1200) + "…" : s);
    if (Array.isArray(d?.posts)) {
      const nodes = d.posts.map((p) => p?.node ?? p).filter(Boolean);
      console.log("posts:", d.posts.length, "| com display_url:", nodes.filter((n) => n.display_url || n.thumbnail_src).length);
      console.log("primeiro node keys:", nodes[0] ? Object.keys(nodes[0]).slice(0, 20).join(",") : "—");
    }
  }
}
