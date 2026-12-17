import { Activity, KeyRound } from "lucide-react";
import { requireSession } from "@/lib/auth/session";
import { IntegrationsEditor } from "@/components/integrations-editor";
import { MetaCapiPanel } from "@/components/meta-capi-panel";
import { edgeSecretNames, secretsStatus } from "@/lib/admin/edge-secrets";

const FONTE_LABEL: Record<string, string> = {
  supabase: "Supabase (edge secrets)",
  painel: "Painel (banco criptografado)",
  ausente: "Não configurada",
};

export default async function IntegrationsAdminPage() {
  const { supabase } = await requireSession("/admin/integracoes", { admin: true });
  const [secrets, settings, runs, edge, capiLog] = await Promise.all([
    supabase.rpc("list_integration_secrets"),
    supabase.from("app_settings").select("key,value"),
    supabase.rpc("list_search_runs"),
    edgeSecretNames(),
    supabase.rpc("list_meta_capi_log", { p_limit: 60 }),
  ]);
  const provider = (settings.data ?? []).find((s) => s.key === "search_provider");
  const replay = (settings.data ?? []).find((s) => s.key === "search_replay");
  const status = secretsStatus(edge, (secrets.data ?? []).map((s: { nome: string }) => s.nome));
  const metaStatus = status.filter((x) => x.nome.startsWith("META_"));
  const capiOn = (settings.data ?? []).find((s) => s.key === "meta_capi")?.value !== "off";
  const capiAllow = String((settings.data ?? []).find((s) => s.key === "meta_capi_events")?.value ?? "")
    .split(",").map((x) => x.trim()).filter(Boolean);
  const capiRows = (capiLog.data ?? []) as {
    id: number; event_name: string; source: string; ok: boolean;
    http_status: number | null; created_at: string;
  }[];

  const configured = status.filter((s) => s.fonte !== "ausente").length;
  return <>
    <header className="adm-pagehead">
      <div className="adm-pagehead-main">
        <span className="eyebrow">INTEGRAÇÕES</span>
        <h1>Chaves e provedores<span className="gradient-text">.</span></h1>
        <p className="private-intro">Chaves ficam criptografadas no banco ou como secrets das Edge Functions — nunca vão para o servidor web nem para o navegador.</p>
      </div>
      <div className="adm-pagehead-side">
        <span className={`adm-pill ${status.length - configured ? "adm-pill-warn" : "adm-pill-ok"}`}>
          <KeyRound size={12} /> {configured}/{status.length} chaves configuradas
        </span>
      </div>
    </header>

    <section className="dash-panel secrets-status">
      <h2><KeyRound size={16} /> Onde cada chave está configurada</h2>
      <p className="dash-hint">
        {edge === null
          ? "Leitura do Supabase indisponível: defina SUPABASE_ACCESS_TOKEN no servidor para detectar os edge secrets. Enquanto isso, só o painel é verificado."
          : "Verificação ao vivo dos secrets do projeto Supabase combinada com o que está salvo no painel."}
      </p>
      <ul className="secrets-list">
        {status.map((s) => (
          <li key={s.nome}>
            <code>{s.nome}</code>
            <span className={`secret-fonte secret-${s.fonte}`}>{FONTE_LABEL[s.fonte]}</span>
          </li>
        ))}
      </ul>
    </section>

    <section className="dash-panel meta-capi">
      <h2><Activity size={16} /> Meta Pixel + Conversions API</h2>
      <p className="dash-hint">
        Eventos de meio de funil vão pelo pixel do navegador E pelo servidor
        (deduplicados pelo event_id). Comprar/Assinar chegam só pelo servidor,
        confirmados pelos webhooks de pagamento.
      </p>
      <ul className="secrets-list">
        {metaStatus.map((x) => (
          <li key={x.nome}>
            <code>{x.nome}</code>
            <span className={`secret-fonte secret-${x.fonte}`}>{FONTE_LABEL[x.fonte]}</span>
          </li>
        ))}
      </ul>
      <MetaCapiPanel enabled={capiOn} allowlist={capiAllow} />
      <h3 style={{ marginTop: 16 }}>Últimos eventos enviados ao Meta</h3>
      {capiRows.length === 0
        ? <p className="dash-hint">Nenhum evento CAPI registrado ainda — os envios aparecem aqui com status HTTP do Graph.</p>
        : (
          <table className="meta-capi-log">
            <thead>
              <tr><th>Quando</th><th>Evento</th><th>Origem</th><th>Status</th></tr>
            </thead>
            <tbody>
              {capiRows.map((r) => (
                <tr key={r.id}>
                  <td>{new Date(r.created_at).toLocaleString("pt-BR")}</td>
                  <td><code>{r.event_name}</code></td>
                  <td>{r.source === "webhook" ? "webhook" : "pixel→CAPI"}</td>
                  <td>{r.ok ? `✓ ${r.http_status ?? ""}` : `✗ ${r.http_status ?? "sem resposta"}`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
    </section>

    {secrets.error ? <p role="alert" className="auth-error">Não foi possível carregar as integrações.</p> : (
      <IntegrationsEditor
        initialSecrets={secrets.data ?? []}
        initialProvider={provider?.value === "apify" ? "apify" : "google_places"}
        initialReplay={replay?.value === "on"}
        initialRuns={runs.data ?? []}
      />
    )}
  </>;
}
