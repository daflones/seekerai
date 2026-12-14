const { createClient } = require("@supabase/supabase-js");
const fs = require("fs");

const env = {};
for (const l of fs.readFileSync(".env.local", "utf8").split(/\r?\n/)) {
  const m = l.match(/^([A-Z_0-9]+)=(.*)$/);
  if (m) env[m[1]] = m[2];
}
const sb = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);

(async () => {
  // Tenta pegar colunas diretamente
  const { data: profileData } = await sb
    .from("profiles")
    .select("*")
    .limit(1)
    .single();
  console.log("Keys do profile:", Object.keys(profileData || {}));

  // Verifica se há coluna 'ativo' ou similar
  const { data: sample } = await sb
    .from("profiles")
    .select("id,nome,ativo,bloqueado,disabled,status")
    .eq("id", "276bf0cc-7169-4180-9991-0facf04f6afa")
    .single();
  console.log("Sample com possíveis campos:", sample);

  process.exit(0);
})();
