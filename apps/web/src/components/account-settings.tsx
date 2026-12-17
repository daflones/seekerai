"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Bell, CheckCircle2, FileSignature, Headset, LifeBuoy, Loader2, Mail, Phone,
  Plus, Save, ShieldAlert, Trash2, UserRound,
} from "lucide-react";
import type { Messages } from "@/lib/i18n/messages";

type T = Messages["account"];
type TC = Messages["contract"];

interface Servico { id: string; nome: string; valor: number; }

const newId = () => Math.random().toString(36).slice(2, 10);

function maskDoc(v: string) {
  const d = v.replace(/\D/g, "").slice(0, 14);
  if (d.length <= 11) return d.replace(/(\d{3})(\d{3})(\d{3})(\d{0,2})/, "$1.$2.$3-$4").replace(/[\-.]$/, "");
  return d.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{0,2})/, "$1.$2.$3/$4-$5").replace(/[\-./]$/, "");
}

export function AccountSettings({ nome, email, telefone, documento, razaoSocial, servicos, tc, t }: {
  nome: string; email: string; telefone: string | null;
  documento: string | null; razaoSocial: string | null; servicos: Servico[];
  tc: TC; t: T;
}) {
  const [name, setName] = useState(nome);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState("");
  const [error, setError] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [delError, setDelError] = useState("");

  // Dados de contrato: CPF/CNPJ + razão social + catálogo de serviços.
  const [doc, setDoc] = useState(maskDoc(documento ?? ""));
  const [razao, setRazao] = useState(razaoSocial ?? "");
  const [svcs, setSvcs] = useState<Servico[]>(servicos);
  const [docBusy, setDocBusy] = useState(false);
  const [docMsg, setDocMsg] = useState("");
  const [docErr, setDocErr] = useState("");

  async function saveContractData() {
    if (docBusy) return;
    setDocErr(""); setDocMsg("");
    const digits = doc.replace(/\D/g, "");
    if (digits && digits.length !== 11 && digits.length !== 14) {
      setDocErr(tc.docInvalid); return;
    }
    const clean = svcs.filter((s) => s.nome.trim().length >= 2)
      .map((s) => ({ id: s.id, nome: s.nome.trim().slice(0, 120), valor: Math.max(0, Number(s.valor) || 0) }));
    setDocBusy(true);
    const res = await fetch("/api/account", {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ documento: digits || null, razao_social: razao.trim() || null, servicos: clean }),
    }).catch(() => null);
    setDocBusy(false);
    if (!res?.ok) { setDocErr(t.errSave); return; }
    setSvcs(clean);
    setDocMsg(tc.docSaved);
  }

  const dirty = name.trim() !== nome.trim() && name.trim().length >= 2;

  async function saveName() {
    if (!dirty || saving) return;
    setSaving(true);
    setError("");
    setSaved("");
    const res = await fetch("/api/account", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nome: name.trim() }),
    }).catch(() => null);
    setSaving(false);
    if (!res?.ok) {
      const data = res ? (await res.json().catch(() => null)) as { error?: string } | null : null;
      setError(data?.error ?? t.errSave);
      return;
    }
    setSaved(t.nameSaved);
  }

  async function deleteAccount() {
    if (deleting) return;
    setDeleting(true);
    setDelError("");
    const res = await fetch("/api/account", { method: "DELETE" }).catch(() => null);
    if (!res?.ok) {
      setDeleting(false);
      setDelError(t.errDelete);
      return;
    }
    // Limpa o cookie de sessão e manda pro login — a conta já não existe.
    await fetch("/api/auth/logout", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: "{}",
    }).catch(() => null);
    window.location.replace("/login");
  }

  return <div className="acct-grid">
    <section className="dash-panel acct-panel">
      <h2 className="acct-title"><UserRound size={17} /> {t.dataT}</h2>

      <label className="acct-label">{t.nameLabel}</label>
      <div className="acct-name-row">
        <input value={name} maxLength={60} placeholder={t.namePh}
          onChange={(e) => { setName(e.target.value); setSaved(""); }} />
        <button type="button" className="button button-primary button-small"
          disabled={!dirty || saving} onClick={() => void saveName()}>
          {saving ? <Loader2 size={14} className="spin" /> : <Save size={14} />}
          {saving ? t.nameSaving : t.nameSave}
        </button>
      </div>
      {saved && <p role="status" className="notice-ok"><CheckCircle2 size={14} />{saved}</p>}
      {error && <p role="alert" className="auth-error">{error}</p>}

      <div className="acct-row">
        <span className="acct-key"><Mail size={14} /> {t.emailLabel}</span>
        <strong>{email}</strong>
      </div>
      <div className="acct-row">
        <span className="acct-key"><Phone size={14} /> {t.phoneLabel}</span>
        <strong>{telefone || t.phoneEmpty}</strong>
      </div>

      <p className="acct-hint">
        {t.changeHint}{" "}
        <Link href="/app/suporte" className="acct-support-link">
          <Headset size={13} /> {t.changeLink}
        </Link>
      </p>
    </section>

    <section className="dash-panel acct-panel">
      <h2 className="acct-title"><LifeBuoy size={17} /> {t.supportT}</h2>
      <p className="acct-sub">{t.supportP}</p>
      <div className="acct-help">
        <Link href="/app/suporte" className="acct-help-card">
          <span className="acct-help-icon"><Headset size={18} /></span>
          <span><strong>{t.supportCard}</strong><small>{t.supportCardP}</small></span>
        </Link>
        <Link href="/app/suporte" className="acct-help-card">
          <span className="acct-help-icon"><Bell size={18} /></span>
          <span><strong>{t.feedbackCard}</strong><small>{t.feedbackCardP}</small></span>
        </Link>
      </div>
    </section>

    <section className="dash-panel acct-panel">
      <h2 className="acct-title"><FileSignature size={17} /> {tc.docT}</h2>
      <p className="acct-sub">{tc.docSub}</p>

      <label className="acct-label">{tc.docLabel}</label>
      <input value={doc} maxLength={20} placeholder={tc.docPh}
        onChange={(e) => { setDoc(maskDoc(e.target.value)); setDocMsg(""); }} />
      <label className="acct-label">{tc.razaoLabel}</label>
      <input value={razao} maxLength={160} placeholder={tc.razaoPh}
        onChange={(e) => { setRazao(e.target.value); setDocMsg(""); }} />

      <label className="acct-label" style={{ marginTop: 14 }}>{tc.servT}</label>
      <p className="acct-sub">{tc.servSub}</p>
      <div className="svc-list">
        {svcs.length === 0 && (
          <button type="button" className="svc-empty" onClick={() => setSvcs([{ id: newId(), nome: "", valor: 0 }])}>
            <Plus size={14} /> {tc.servEmpty}
          </button>
        )}
        {svcs.length > 0 && (
          <div className="svc-head" aria-hidden="true">
            <span>{tc.servName}</span><span>{tc.servPrice}</span><span />
          </div>
        )}
        {svcs.map((s) => (
          <div key={s.id} className="svc-row">
            <input className="svc-name" value={s.nome} placeholder={tc.servNamePh} maxLength={120}
              aria-label={tc.servName}
              onChange={(e) => setSvcs(svcs.map((x) => x.id === s.id ? { ...x, nome: e.target.value } : x))} />
            <label className="svc-price">
              <span aria-hidden="true">R$</span>
              <input className="svc-val" type="number" min={0} step="0.01" value={s.valor} placeholder={tc.servPricePh}
                aria-label={tc.servPrice}
                onChange={(e) => setSvcs(svcs.map((x) => x.id === s.id ? { ...x, valor: Number(e.target.value) || 0 } : x))} />
            </label>
            <button type="button" className="svc-del" aria-label={tc.servDel} title={tc.servDel}
              onClick={() => setSvcs(svcs.filter((x) => x.id !== s.id))}>
              <Trash2 size={14} />
            </button>
          </div>
        ))}
      </div>
      <div className="svc-actions">
        <button type="button" className="button button-glass button-small"
          onClick={() => setSvcs([...svcs, { id: newId(), nome: "", valor: 0 }])}>
          <Plus size={13} /> {tc.servAdd}
        </button>
        <button type="button" className="button button-primary button-small" disabled={docBusy}
          onClick={() => void saveContractData()}>
          {docBusy ? <Loader2 size={14} className="spin" /> : <Save size={14} />}
          {docBusy ? tc.docSaving : tc.saveDoc}
        </button>
      </div>
      {docMsg && <p role="status" className="notice-ok"><CheckCircle2 size={14} />{docMsg}</p>}
      {docErr && <p role="alert" className="auth-error">{docErr}</p>}
    </section>

    <section className="dash-panel acct-panel acct-danger">
      <h2 className="acct-title acct-danger-title"><ShieldAlert size={17} /> {t.dangerT}</h2>
      <div className="acct-danger-row">
        <span className="acct-danger-icon"><Trash2 size={16} /></span>
        <div className="acct-danger-text">
          <strong>{t.deleteT}</strong>
          <p>{t.deleteP}</p>
        </div>
        {!confirming
          ? <button type="button" className="button acct-del-btn"
              onClick={() => { setConfirming(true); setDelError(""); }}>
              {t.deleteBtn}
            </button>
          : <div className="acct-confirm">
              <strong>{t.confirmT}</strong>
              <p>{t.confirmP}</p>
              <div className="acct-confirm-btns">
                <button type="button" className="button acct-del-btn" disabled={deleting}
                  onClick={() => void deleteAccount()}>
                  {deleting ? <Loader2 size={14} className="spin" /> : <Trash2 size={14} />}
                  {deleting ? t.deleting : t.confirmYes}
                </button>
                <button type="button" className="button button-glass" disabled={deleting}
                  onClick={() => setConfirming(false)}>
                  {t.confirmNo}
                </button>
              </div>
              {delError && <p role="alert" className="auth-error">{delError}</p>}
            </div>}
      </div>
    </section>
  </div>;
}
