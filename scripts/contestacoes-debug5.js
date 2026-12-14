const { createClient } = require("@supabase/supabase-js");
const fs = require("fs");

const env = {};
for (const l of fs.readFileSync(".env.local", "utf8").split(/\r?\n/)) {
  const m = l.match(/^([A-Z_0-9]+)=(.*)$/);
  if (m) env[m[1]] = m[2];
}
const sb = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);

(async () => {
  // Verifica estrutura da tabela credit_operations
  const { data: sampleOp, error: opErr } = await sb
    .from("credit_operations")
    .select("*")
    .limit(1);
  console.log("Amostra credit_operations:", JSON.stringify(sampleOp, null, 2));
  console.log("Erro:", opErr);

  // Lista tabelas com credit
  const { data: tables } = await sb
    .from("information_schema.tables")
    .select("table_name")
    .eq("table_schema", "public")
    .like("table_name", "%credit%");
  console.log("Tabelas com credit:", tables);

  process.exit(0);
})();
