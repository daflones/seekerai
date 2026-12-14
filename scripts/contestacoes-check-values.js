const { createClient } = require("@supabase/supabase-js");
const fs = require("fs");

const env = {};
for (const l of fs.readFileSync(".env.local", "utf8").split(/\r?\n/)) {
  const m = l.match(/^([A-Z_0-9]+)=(.*)$/);
  if (m) env[m[1]] = m[2];
}
const sb = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);

(async () => {
  // Tenta pegar valores válidos de status das tabelas
  const { data: siteStatus } = await sb
    .from("sites")
    .select("desativado_motivo")
    .not("desativado_motivo", "is", null)
    .limit(5);
  console.log("Sites desativado_motivo válidos:", siteStatus);

  const { data: subStatus } = await sb
    .from("subscriptions")
    .select("status")
    .limit(10);
  console.log("Subscriptions status válidos:", [...new Set(subStatus?.map(s => s.status))]);

  const { data: payStatus } = await sb
    .from("payments")
    .select("status")
    .limit(10);
  console.log("Payments status válidos:", [...new Set(payStatus?.map(p => p.status))]);

  process.exit(0);
})();
