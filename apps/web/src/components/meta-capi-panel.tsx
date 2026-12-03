"use client";

import { useState } from "react";

// Painel de controle do Meta Pixel / Conversions API no admin.
// Master on/off + allowlist por evento (CSV em app_settings) —
// os emissores (rota web + edge functions) leem a cada envio.

const EVENTS: { key: string; label: string; origem: string }[] = [
  { key: "Search", label: "Pesquisar", origem: "pixel + CAPI" },
  { key: "ViewContent", label: "Ver conteúdo", origem: "pixel + CAPI" },
  { key: "AddToCart", label: "Adicionar ao carrinho", origem: "pixel + CAPI" },
  { key: "InitiateCheckout", label: "Iniciar finalização", origem: "pixel + CAPI" },
  { key: "AddPaymentInfo", label: "Info. de pagamento", origem: "pixel + CAPI" },
  { key: "CompleteRegistration", label: "Concluir inscrição", origem: "pixel + CAPI" },
  { key: "StartTrial", label: "Iniciar avaliação", origem: "pixel + CAPI" },
  { key: "Purchase", label: "Comprar", origem: "CAPI (webhooks)" },
  { key: "Subscribe", label: "Assinar", origem: "CAPI (webhooks)" },
];

export function MetaCapiPanel(props: {
  enabled: boolean;
  allowlist: string[]; // vazio = todos habilitados
}) {
  const [master, setMaster] = useState(props.enabled);
  const [allow, setAllow] = useState<string[]>(props.allowlist);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function save(chave: "meta_capi" | "meta_capi_events", valor: string) {
    setBusy(true); setMsg(null);
    const res = await fetch("/api/admin/integrations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ acao: "definir-setting", chave, valor, motivo: "Ajuste do Meta CAPI pelo painel." }),
    }).catch(() => null);
    const data = res ? await res.json().catch(() => null) : null;
    setMsg(res?.ok ? "Salvo." : (data?.error ?? "Falha ao salvar."));
    setBusy(false);
  }

  const isOn = (k: string) => allow.length === 0 || allow.includes(k);

  function toggle(ev: string) {
    // Se allowlist vazia, começa de "todos" e remove o clicado.
    let next = allow.length === 0 ? EVENTS.map((e) => e.key) : [...allow];
    next = next.includes(ev) ? next.filter((x) => x !== ev) : [...next, ev];
    // Todos marcados = volta a lista vazia (semântica "todos").
    const csv = next.length === EVENTS.length ? "" : next.join(",");
    setAllow(next);
    void save("meta_capi_events", csv);
  }

  return (
    <div className="meta-capi-controls">
      <label className="meta-capi-master">
        <input
          type="checkbox"
          checked={master}
          disabled={busy}
          onChange={(e) => {
            setMaster(e.target.checked);
            void save("meta_capi", e.target.checked ? "on" : "off");
          }}
        />
        <strong>Conversions API ativa</strong>
        <span className="dash-hint">desliga todos os envios server-side (pixel do navegador continua)</span>
      </label>
      <table className="meta-capi-events">
        <thead>
          <tr><th>Evento CAPI</th><th>Canal</th><th>Enviar</th></tr>
        </thead>
        <tbody>
          {EVENTS.map((e) => (
            <tr key={e.key}>
              <td><code>{e.key}</code> — {e.label}</td>
              <td>{e.origem}</td>
              <td>
                <input type="checkbox" disabled={busy || !master}
                  checked={isOn(e.key)} onChange={() => toggle(e.key)} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {msg ? <p className="dash-hint">{msg}</p> : null}
    </div>
  );
}
