const { createClient } = require("@supabase/supabase-js");
const fs = require("fs");

const env = {};
for (const l of fs.readFileSync(".env.local", "utf8").split(/\r?\n/)) {
  const m = l.match(/^([A-Z_0-9]+)=(.*)$/);
  if (m) env[m[1]] = m[2];
}
const sb = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  db: { schema: "public" },
});

(async () => {
  const { data: profiles, error } = await sb
    .from("profiles")
    .select("id,nome,email,created_at")
    .eq("id", "bc9ef326-5758-4cb3-9b14-032df6e82a7b");
  console.log("Profile direto:", JSON.stringify(profiles, null, 2));
  console.log("Erro:", error);

  const { data: allProfiles } = await sb
    .from("profiles")
    .select("id,nome,email")
    .limit(5);
  console.log("Amostra profiles:", JSON.stringify(allProfiles, null, 2));

  process.exit(0);
})();
