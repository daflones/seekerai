"use client";

import { useState } from "react";
import { CheckCircle2, Loader2, QrCode, Save } from "lucide-react";

export function AdminPixProvider({ initialProvider }: { initialProvider: string }) {
  const [provider, setProvider] = useState<"stripe" | "mercosulpay">(
    initialProvider === "mercosulpay" ? "mercosulpay" : "stripe",
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function save() {
    setBusy(true);
    setError("");
    setNotice("");
    const res = await fetch("/api/admin/pix-provider", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider }),
    }).catch(() => null);
    const body = res ? await res.json().catch(() => null) : null;
    setBusy(false);
    if (!res?.ok) { setError(body?.error ?? "Não foi possível salvar."); return; }
    setNotice(body?.message ?? "Salvo.");
  }

  return (
    <section className="dash-panel">
      <h2><QrCode size={16} /> Pagamento via PIX (Brasil)</h2>
      <p className="dash-hint">
        Define quem processa o PIX — planos, créditos avulsos e domínios. Com Stripe, o QR
        aparece na página de checkout e planos usam <strong>Pix Automático</strong>: a
        assinatura renova sozinha a cada ciclo (o banco avisa o cliente 3 dias antes de
        debitar). Se a API do Stripe falhar, o pedido cai pro MercosulPay (QR avulso).
      </p>
      <div className="editor-fields">
        <div className="editor-checks" role="radiogroup" aria-label="Provedor de PIX">
          <label>
            <input type="radio" name="pix-provider" checked={provider === "stripe"}
              onChange={() => setProvider("stripe")} />
            Stripe (Pix Automático)
          </label>
          <label>
            <input type="radio" name="pix-provider" checked={provider === "mercosulpay"}
              onChange={() => setProvider("mercosulpay")} />
            MercosulPay
          </label>
        </div>
        <button type="button" className="button button-primary" disabled={busy} onClick={() => void save()}>
          {busy ? <Loader2 size={15} className="spin" /> : <Save size={15} />}
          {busy ? "Salvando…" : "Salvar provedor"}
        </button>
      </div>
      {error && <p role="alert" className="auth-error">{error}</p>}
      {notice && <p role="status" className="editor-saved"><CheckCircle2 size={15} />{notice}</p>}
      <p className="dash-hint">
        Status: {provider === "stripe"
          ? "Stripe — assinatura via Pix Automático (MercosulPay só como fallback)"
          : "MercosulPay — cobrança avulsa a cada ciclo"}
      </p>
    </section>
  );
}
