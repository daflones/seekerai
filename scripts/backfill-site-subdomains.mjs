// Backfill: anexa <slug>.seekerai.com.br (+ .digital) ao site-renderer
// no Easypanel para todos os sites publicados (domínios criados antes
// do attach automático do publish). Uso:
//   node --env-file=apps/gen-service/.env scripts/backfill-site-subdomains.mjs
const epUrl = process.env.EASYPANEL_URL?.trim().replace(/\/+$/, "");
const epTok = process.env.EASYPANEL_API_TOKEN?.trim();
const sbUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const sbKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
const project = process.env.EASYPANEL_SITES_PROJECT?.trim() || "sites";
const service = process.env.EASYPANEL_SITES_SERVICE?.trim() || "site-renderer";
if (!epUrl || !epTok || !sbUrl || !sbKey) { console.error("Faltam EASYPANEL_*/SUPABASE_* no env"); process.exit(1); }

const epQ = async (proc, input) =>
  fetch(`${epUrl}/api/trpc/${proc}?input=${encodeURIComponent(JSON.stringify({ json: input }))}`,
    { headers: { Authorization: `Bearer ${epTok}` }, signal: AbortSignal.timeout(15_000) }).then((r) => r.json());
const epM = async (proc, input) =>
  fetch(`${epUrl}/api/trpc/${proc}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${epTok}`, "Content-Type": "application/json" },
    signal: AbortSignal.timeout(15_000),
    body: JSON.stringify({ json: input }),
  }).then((r) => r.json());
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Slugs publicados (pagina de 1000 — PostgREST max-rows)
const slugs = [];
for (let from = 0; ; from += 1000) {
  const rows = await fetch(`${sbUrl}/rest/v1/sites?select=slug&publicado=eq.true&offset=${from}&limit=1000`,
    { headers: { apikey: sbKey, Authorization: `Bearer ${sbKey}` } }).then((r) => r.json());
  if (!Array.isArray(rows) || !rows.length) break;
  slugs.push(...rows.map((r) => r.slug));
  if (rows.length < 1000) break;
}
console.log(`${slugs.length} sites publicados`);

const existing = new Set(
  ((await epQ("domains.listDomains", { projectName: project, serviceName: service })).json ?? []).map((d) => d.host),
);
console.log(`${existing.size} hosts já anexados no renderer`);

let created = 0, failed = 0;
for (const slug of slugs) {
  for (const host of [`${slug}.seekerai.com.br`, `${slug}.seekerai.digital`]) {
    if (existing.has(host)) continue;
    const id = `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 16)}`;
    const res = await epM("domains.createDomain", {
      id, destinationType: "service", host, https: true, certificateResolver: "",
      middlewares: [], path: "/", wildcard: false,
      serviceDestination: { projectName: project, serviceName: service, port: 3000, protocol: "http", path: "/" },
    }).catch(() => null);
    if (res && !res.json?.code && !res.error) created++; else { failed++; console.log("falha:", host, JSON.stringify(res).slice(0, 120)); }
    await sleep(400);
  }
  if ((created + failed) % 40 === 0) console.log(`...${created} criados, ${failed} falhas`);
}
console.log(`Pronto: ${created} domínios criados, ${failed} falhas.`);
