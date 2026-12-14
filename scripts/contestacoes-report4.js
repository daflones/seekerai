const { createClient } = require("@supabase/supabase-js");
const fs = require("fs");

const env = {};
for (const l of fs.readFileSync(".env.local", "utf8").split(/\r?\n/)) {
  const m = l.match(/^([A-Z_0-9]+)=(.*)$/);
  if (m) env[m[1]] = m[2];
}
const sb = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);

const csv = fs.readFileSync("C:/Users/Eduardo Daflon/Downloads/contestacoes-pix.csv", "utf8");
const refs = [];
const lines = csv.split(/\r?\n/);
for (let i = 1; i < lines.length; i++) {
  const parts = lines[i].split(";");
  if (parts[1]) {
    refs.push(parts[1].replace(/"/g, "").trim());
  }
}

(async () => {
  const { data: pays } = await sb
    .from("payments")
    .select("id,user_id,amount_cents,currency,provider_ref,created_at,status")
    .in("provider_ref", refs);

  const userIds = [...new Set(pays?.map((p) => p.user_id) || [])];

  const { data: profiles } = await sb
    .from("profiles")
    .select("id,nome,created_at")
    .in("id", userIds);

  const { data: subs } = await sb
    .from("subscriptions")
    .select("id,user_id,slug,created_at,currency")
    .in("user_id", userIds);

  const { data: sites } = await sb
    .from("sites")
    .select("id,lead_id,slug,created_at")
    .in("lead_id", userIds.map((u) => `lead-${u}`));

  const { data: leads } = await sb
    .from("leads")
    .select("id,user_id,nome,created_at")
    .in("user_id", userIds);

  const { data: ops } = await sb
    .from("credit_operations")
    .select("user_id,action,cost,status,created_at")
    .in("user_id", userIds);

  const { data: aiJobs } = await sb
    .from("ai_jobs")
    .select("id,user_id,tipo,status,created_at")
    .in("user_id", userIds);

  const { data: searchJobs } = await sb
    .from("search_jobs")
    .select("id,user_id,status,created_at")
    .in("user_id", userIds);

  const report =
    profiles?.map((p) => {
      const pay = pays?.filter((x) => x.user_id === p.id) || [];
      const sub = subs?.filter((x) => x.user_id === p.id) || [];
      const siteCount =
        sites?.filter(
          (x) => x.lead_id?.startsWith(p.id) || x.lead_id === p.id
        )?.length || 0;
      const leadCount = leads?.filter((x) => x.user_id === p.id)?.length || 0;
      const opsUser = ops?.filter((x) => x.user_id === p.id) || [];
      const completedOps = opsUser.filter((x) => x.status === "completed");
      const refundedOps = opsUser.filter((x) => x.status === "refunded");
      const totalCost = completedOps.reduce((a, x) => a + (x.cost || 0), 0);
      const aiJobCount = aiJobs?.filter((x) => x.user_id === p.id)?.length || 0;
      const searchJobCount = searchJobs?.filter((x) => x.user_id === p.id)?.length || 0;
      return {
        id: p.id,
        nome: p.nome,
        created_at: p.created_at,
        pagamentos: pay.length,
        valor_pago: pay.reduce((a, x) => a + (x.amount_cents || 0), 0) / 100,
        assinaturas: sub.length,
        sites: siteCount,
        leads: leadCount,
        creditos_consumidos: totalCost,
        ops_completas: completedOps.length,
        ops_reembolsadas: refundedOps.length,
        ai_jobs: aiJobCount,
        search_jobs: searchJobCount,
      };
    }) || [];

  console.log(JSON.stringify(report, null, 2));
  process.exit(0);
})();
