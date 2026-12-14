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
console.log("Referencias:", refs.length);
console.log("Refs:", refs);

(async () => {
  const { data: pays, error } = await sb
    .from("payments")
    .select("id,user_id,amount_cents,currency,provider_ref,created_at,status")
    .in("provider_ref", refs);
  console.log("Pagamentos encontrados:", pays?.length);
  console.log("Erro pagamentos:", error);
  if (pays?.length) {
    console.log("Amostra pagamento:", JSON.stringify(pays[0], null, 2));
  }

  const userIds = [...new Set(pays?.map((p) => p.user_id) || [])];
  console.log("UserIds:", userIds);

  const { data: profiles } = await sb
    .from("profiles")
    .select("id,nome,email,created_at")
    .in("id", userIds);
  console.log("Profiles encontrados:", profiles?.length);

  process.exit(0);
})();
