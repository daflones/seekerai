const { createClient } = require("@supabase/supabase-js");
const fs = require("fs");

const env = {};
for (const l of fs.readFileSync(".env.local", "utf8").split(/\r?\n/)) {
  const m = l.match(/^([A-Z_0-9]+)=(.*)$/);
  if (m) env[m[1]] = m[2];
}
const sb = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);

(async () => {
  // Verifica se há função de desativar usuário
  const { data: functions } = await sb
    .from("pg_proc")
    .select("proname")
    .like("proname", "%disable%");
  console.log("Funções disable:", functions);

  const { data: functions2 } = await sb
    .from("pg_proc")
    .select("proname")
    .like("proname", "%deactivate%");
  console.log("Funções deactivate:", functions2);

  // Verifica colunas de profiles
  const { data: profileColumns } = await sb
    .from("information_schema.columns")
    .select("column_name")
    .eq("table_name", "profiles")
    .eq("table_schema", "public");
  console.log("Colunas profiles:", profileColumns?.map(c => c.column_name));

  process.exit(0);
})();
