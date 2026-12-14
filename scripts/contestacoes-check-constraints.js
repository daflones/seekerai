const { createClient } = require("@supabase/supabase-js");
const fs = require("fs");

const env = {};
for (const l of fs.readFileSync(".env.local", "utf8").split(/\r?\n/)) {
  const m = l.match(/^([A-Z_0-9]+)=(.*)$/);
  if (m) env[m[1]] = m[2];
}
const sb = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);

(async () => {
  // Verifica constraints das tabelas
  const { data: constraints } = await sb
    .from("pg_constraint")
    .select("conname, pg_get_constraintdef(oid) as def")
    .eq("conrelid", "sites")
    .like("conname", "%desativado%");
  console.log("Constraints sites:", constraints);

  const { data: constraints2 } = await sb
    .from("pg_constraint")
    .select("conname, pg_get_constraintdef(oid) as def")
    .eq("conrelid", "subscriptions")
    .like("conname", "%status%");
  console.log("Constraints subscriptions:", constraints2);

  const { data: constraints3 } = await sb
    .from("pg_constraint")
    .select("conname, pg_get_constraintdef(oid) as def")
    .eq("conrelid", "payments")
    .like("conname", "%status%");
  console.log("Constraints payments:", constraints3);

  process.exit(0);
})();
