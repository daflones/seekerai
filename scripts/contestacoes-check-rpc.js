const { createClient } = require("@supabase/supabase-js");
const fs = require("fs");

const env = {};
for (const l of fs.readFileSync(".env.local", "utf8").split(/\r?\n/)) {
  const m = l.match(/^([A-Z_0-9]+)=(.*)$/);
  if (m) env[m[1]] = m[2];
}
const sb = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);

(async () => {
  // Verifica funções RPC disponíveis
  const { data: functions } = await sb
    .from("pg_proc")
    .select("proname")
    .eq("pronamespace", "public");
  console.log("Funções RPC:", functions?.map(f => f.proname));

  // Verifica se há função para deletar/bloquear usuário
  const { data: userFunctions } = await sb
    .from("pg_proc")
    .select("proname")
    .like("proname", "%user%");
  console.log("Funções com user:", userFunctions?.map(f => f.proname));

  process.exit(0);
})();
