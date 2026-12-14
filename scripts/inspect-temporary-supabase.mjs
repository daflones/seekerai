// Incident-specific inventory. Never follows the CLI link or prints secrets/rows.
import { readdir } from "node:fs/promises";

const ref = "enhnlektomuoumozjsfp";
const versions = (await readdir(new URL("../supabase/migrations/", import.meta.url)))
  .map(name => /^(\d+)_.*\.sql$/.exec(name)?.[1]).filter(Boolean).sort();
const args = process.argv.slice(2);
console.log(`Destino exclusivo: ${ref}; ${versions.length} migrations locais.`);
if (!args.length) {
  console.log("Sem rede. Para inventário remoto somente leitura: --inspect (SUPABASE_ACCESS_TOKEN no ambiente).");
} else if (args.length === 1 && args[0] === "--inspect") {
  const token = process.env.SUPABASE_ACCESS_TOKEN;
  if (!token) throw new Error("Falta SUPABASE_ACCESS_TOKEN no ambiente.");
  async function select(query) {
    const res = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(20000),
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ query }),
    });
    if (!res.ok) throw new Error(`Management API: HTTP ${res.status}; resposta omitida.`);
    const rows = await res.json();
    if (!Array.isArray(rows)) throw new Error("Resposta inesperada da API.");
    return rows;
  }
  const [inventory] = await select(`select
    (select count(*)::int from auth.users) as usuarios,
    (select count(*)::int from information_schema.tables where table_schema='public' and table_type='BASE TABLE') as tabelas_publicas,
    to_regclass('supabase_migrations.schema_migrations') is not null as tem_historico,
    to_regclass('public.payments') is not null as tem_pagamentos`);
  console.log("Usuários:", inventory.usuarios, "| Tabelas públicas:", inventory.tabelas_publicas);
  if (inventory.tem_pagamentos) {
    const [row] = await select("select count(*)::int as n from public.payments");
    console.log("Pagamentos existentes:", row.n);
  }
  const applied = inventory.tem_historico
    ? (await select("select version from supabase_migrations.schema_migrations")).map(r => r.version) : [];
  console.log("Migrations locais pendentes:", versions.filter(v => !applied.includes(v)).length);
  console.log("Versões remotas ausentes no checkout:", applied.filter(v => !versions.includes(v)).length);
  console.log("Inventário concluído; não valida Auth nem autoriza cobrança ou troca de tráfego.");
} else {
  throw new Error("Opção não suportada. Use sem argumentos ou --inspect.");
}
