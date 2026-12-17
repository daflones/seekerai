"use client";

import { useCallback, useEffect, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import { CheckCircle2, FileSignature, Link2, Loader2, Plus, Printer, Search, Trash2, X } from "lucide-react";
import type { Messages } from "@/lib/i18n/messages";
import type { LeadRow } from "@/lib/app-client";
import { ContractDoc, fmtMoney, type ContractData } from "@/components/contract-doc";

type T = Messages["contract"];

interface Perfil { nome: string; documento: string | null; razao_social: string | null; servicos: { id: string; nome: string; valor: number }[]; }

interface Item { key: string; nome: string; valor: number | string; qtd: number; sel: boolean; custom?: boolean; recorrente: boolean; }

// Presets quando o perfil ainda não tem serviços cadastrados.
const PRESETS: Record<string, { nome: string; valor: number }[]> = {
  pt: [
    { nome: "Criação de site institucional", valor: 1500 },
    { nome: "Pacote de posts para redes sociais", valor: 600 },
    { nome: "Gestão mensal de redes sociais", valor: 900 },
    { nome: "Brand Kit / identidade visual", valor: 800 },
    { nome: "Hospedagem e manutenção do site", valor: 150 },
  ],
  en: [
    { nome: "Institutional website build", valor: 1500 },
    { nome: "Social media post pack", valor: 600 },
    { nome: "Monthly social media management", valor: 900 },
    { nome: "Brand Kit / visual identity", valor: 800 },
    { nome: "Website hosting & maintenance", valor: 150 },
  ],
};

const uid = () => Math.random().toString(36).slice(2, 10);

function maskDoc(v: string) {
  const d = v.replace(/\D/g, "").slice(0, 14);
  if (d.length <= 11) {
    return d.replace(/(\d{3})(\d{3})(\d{3})(\d{0,2})/, "$1.$2.$3-$4").replace(/[\-.]$/, "");
  }
  return d.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{0,2})/, "$1.$2.$3/$4-$5").replace(/[\-./]$/, "");
}

export function ContractBuilder({ lead, t, lang, onClose, existingId }: {
  lead: LeadRow; t: T; lang: string; onClose: () => void; existingId?: string;
}) {
  const [perfil, setPerfil] = useState<Perfil | null>(null);
  const [phase, setPhase] = useState<"form" | "doc">("form");
  const [party, setParty] = useState({
    nome: lead.nome ?? "",
    documento: "",
    endereco: [lead.endereco, lead.cidade, lead.uf].filter(Boolean).join(", "),
    cidade: lead.cidade ?? "", uf: lead.uf ?? "",
  });
  const [items, setItems] = useState<Item[]>([]);
  const [modelo, setModelo] = useState<"avulso" | "recorrente">("avulso");
  const [meses, setMeses] = useState(12);
  const [diaVenc, setDiaVenc] = useState(10);
  const [inicio, setInicio] = useState(() => new Date().toISOString().slice(0, 10));
  const [foro, setForo] = useState([lead.cidade, lead.uf].filter(Boolean).join("/"));
  const [obs, setObs] = useState("");
  const [lookupBusy, setLookupBusy] = useState(false);
  const [lookupRes, setLookupRes] = useState<{ cnpj: string; razao_social?: string | null; nome_fantasia?: string | null; cidade?: string | null; uf?: string | null }[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [created, setCreated] = useState<ContractData | null>(null);
  const [copied, setCopied] = useState(false);

  // Assinatura
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const hasStroke = useRef(false);
  const [signName, setSignName] = useState("");
  const [signBusy, setSignBusy] = useState(false);

  useEffect(() => {
    fetch("/api/contratos").then((r) => r.json()).then((d) => {
      const p = d?.perfil as Perfil | null;
      setPerfil(p);
      setSignName(p?.nome ?? "");
      const src = (p?.servicos?.length ? p.servicos : (PRESETS[lang] ?? PRESETS.pt));
      setItems(src.map((s) => ({ key: (s as { id?: string }).id ?? uid(), nome: s.nome, valor: s.valor, qtd: 1, sel: true, recorrente: true })));
    }).catch(() => setPerfil({ nome: "", documento: null, razao_social: null, servicos: [] }));
    // Contrato já existente (ex.: contratante assinou pelo link e falta a
    // parte do dono) — pula o formulário e vai direto pro documento.
    if (existingId) {
      fetch(`/api/contratos/${existingId}`).then((r) => r.json()).then((d) => {
        if (d?.contrato) { setCreated(d.contrato as ContractData); setPhase("doc"); }
      }).catch(() => null);
    }
  }, [lang, existingId]);

  const selItems = items.filter((i) => i.sel && i.nome.trim() && Number(i.valor) > 0);
  const total = selItems.reduce((a, i) => a + Number(i.valor) * i.qtd, 0);
  // Recorrente misto: parte entra na mensalidade, parte é pagamento único.
  const mensal = selItems.filter((i) => i.recorrente).reduce((a, i) => a + Number(i.valor) * i.qtd, 0);
  const unico = total - mensal;

  async function lookupCnpj() {
    setLookupBusy(true); setLookupRes(null); setError("");
    const r = await fetch(`/api/cnpj?q=${encodeURIComponent(party.nome)}&cidade=${encodeURIComponent(party.cidade)}`)
      .then((x) => x.json()).catch(() => null);
    setLookupBusy(false);
    setLookupRes(r?.resultados ?? []);
  }

  async function fillByDoc(doc: string) {
    const digits = doc.replace(/\D/g, "");
    if (digits.length !== 14) return;
    const r = await fetch(`/api/cnpj?doc=${digits}`).then((x) => x.json()).catch(() => null);
    if (r?.ok) {
      setParty((p) => ({ ...p,
        nome: r.nome_fantasia || r.razao_social || p.nome,
        endereco: r.endereco || p.endereco,
        cidade: r.cidade || p.cidade, uf: r.uf || p.uf }));
      if (!foro && r.cidade) setForo([r.cidade, r.uf].filter(Boolean).join("/"));
    }
  }

  async function create() {
    if (busy) return;
    setError("");
    if (!perfil?.documento) { setError(t.needDoc); return; }
    if (!selItems.length) { setError(t.needItems); return; }
    setBusy(true);
    const r = await fetch("/api/contratos", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        lead_id: lead.id,
        contratante: { nome: party.nome, documento: party.documento.replace(/\D/g, ""), endereco: party.endereco, cidade: party.cidade, uf: party.uf },
        modelo, itens: selItems.map((i) => ({ nome: i.nome, valor: Number(i.valor), qtd: i.qtd, recorrente: i.recorrente })),
        recorrencia_meses: modelo === "recorrente" ? meses : undefined,
        dia_vencimento: modelo === "recorrente" ? diaVenc : undefined,
        inicio, foro: foro || undefined, observacoes: obs || undefined,
      }),
    }).then((x) => x.json()).catch(() => null);
    if (!r?.ok) { setBusy(false); setError(r?.error ?? t.errGeneric); return; }
    const full = await fetch(`/api/contratos/${r.contrato.id}`).then((x) => x.json()).catch(() => null);
    setBusy(false);
    if (full?.contrato) { setCreated(full.contrato as ContractData); setPhase("doc"); }
    else setError(t.errGeneric);
  }

  const draw = useCallback((e: RPointerEvent<HTMLCanvasElement>) => {
    const cv = canvasRef.current;
    if (!cv || !drawing.current) return;
    const ctx = cv.getContext("2d")!;
    const rect = cv.getBoundingClientRect();
    ctx.lineWidth = 2.4; ctx.lineCap = "round"; ctx.strokeStyle = "#1a1630";
    ctx.lineTo(e.clientX - rect.left, e.clientY - rect.top);
    ctx.stroke();
    hasStroke.current = true;
  }, []);

  async function sign() {
    if (signBusy || !created || signName.trim().length < 3) return;
    const cv = canvasRef.current;
    setSignBusy(true);
    const img = hasStroke.current && cv ? cv.toDataURL("image/png") : "data:image/png;base64,";
    const r = await fetch(`/api/contratos/${created.id}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ assinatura_nome: signName.trim(), assinatura_img: img }),
    }).then((x) => x.json()).catch(() => null);
    setSignBusy(false);
    if (r?.ok) {
      // Quando a contratante já tinha assinado pelo link, o PATCH devolve
      // status "vigente" — reflete no documento na hora.
      setCreated((c) => c ? { ...c, status: r.contrato?.status ?? "assinado", assinatura_nome: signName.trim(), assinatura_img: img !== "data:image/png;base64," ? img : c.assinatura_img, assinatura_em: new Date().toISOString() } : c);
    } else setError(r?.error ?? t.errGeneric);
  }

  const shareUrl = created ? `${typeof window !== "undefined" ? window.location.origin : ""}/contrato/${created.share_token}` : "";

  return (
    <div className="pix-overlay ctr-overlay" role="dialog" aria-modal="true" onClick={onClose}>
      <section className="pix-panel ctr-panel" onClick={(e) => e.stopPropagation()}>
        <div className="ctr-panel-head">
          <h3><FileSignature size={17} /> {t.builderT}</h3>
          <button type="button" className="ctr-close" onClick={onClose} aria-label="fechar"><X size={16} /></button>
        </div>

        {phase === "form" ? <>
          <p className="ctr-sub">{t.builderSub}</p>

          <div className="ctr-block">
            <div className="ctr-block-head"><b>{t.estabT}</b>
              <button type="button" className="button button-glass button-small" disabled={lookupBusy} onClick={() => void lookupCnpj()}>
                {lookupBusy ? <Loader2 size={13} className="spin" /> : <Search size={13} />} {lookupBusy ? t.lookupBusy : t.lookupDoc}
              </button>
            </div>
            {lookupRes && (lookupRes.length ? (
              <div className="ctr-lookup">
                <small>{t.lookupFound}</small>
                {lookupRes.map((r) => (
                  <button key={r.cnpj} type="button" className="ctr-lookup-row" onClick={() => {
                    setParty((p) => ({ ...p, nome: r.nome_fantasia || r.razao_social || p.nome, documento: maskDoc(r.cnpj) }));
                    void fillByDoc(r.cnpj);
                    setLookupRes(null);
                  }}>
                    <b>{r.nome_fantasia || r.razao_social}</b>
                    <span>{maskDoc(r.cnpj)} · {[r.cidade, r.uf].filter(Boolean).join("/")}</span>
                  </button>
                ))}
              </div>
            ) : <small className="ctr-hint">{t.lookupNone}</small>)}
            <div className="ctr-grid2">
              <input value={party.nome} maxLength={160} placeholder={t.namePh}
                onChange={(e) => setParty({ ...party, nome: e.target.value })} />
              <input value={party.documento} maxLength={20} placeholder={t.docManualPh}
                onChange={(e) => setParty({ ...party, documento: maskDoc(e.target.value) })}
                onBlur={() => void fillByDoc(party.documento)} />
              <input className="ctr-span2" value={party.endereco} maxLength={300} placeholder={t.addrPh}
                onChange={(e) => setParty({ ...party, endereco: e.target.value })} />
            </div>
          </div>

          <div className="ctr-block">
            <div className="ctr-block-head"><b>{t.servicesT}</b><small>{t.servicesSub}</small></div>
            <div className="ctr-items">
              {items.map((i) => (
                <div key={i.key} className={`ctr-item${i.sel ? " on" : ""}`}>
                  <input type="checkbox" checked={i.sel}
                    onChange={(e) => setItems(items.map((x) => x.key === i.key ? { ...x, sel: e.target.checked } : x))} />
                  <input className="ctr-item-name" value={i.nome} placeholder={t.itemNamePh}
                    onChange={(e) => setItems(items.map((x) => x.key === i.key ? { ...x, nome: e.target.value } : x))} />
                  <input className="ctr-item-qty" type="number" min={1} max={999} value={i.qtd}
                    onChange={(e) => setItems(items.map((x) => x.key === i.key ? { ...x, qtd: Math.max(1, Number(e.target.value) || 1) } : x))} />
                  <input className="ctr-item-val" type="number" min={0} step="0.01" value={i.valor}
                    onChange={(e) => setItems(items.map((x) => x.key === i.key ? { ...x, valor: e.target.value as unknown as number } : x))} />
                  {modelo === "recorrente" ? (
                    <button type="button" className={`ctr-item-rec${i.recorrente ? " on" : ""}`}
                      title={i.recorrente ? t.itemMonthly : t.itemOnce}
                      onClick={() => setItems(items.map((x) => x.key === i.key ? { ...x, recorrente: !x.recorrente } : x))}>
                      {i.recorrente ? t.itemMonthly : t.itemOnce}
                    </button>
                  ) : null}
                  {i.custom ? <button type="button" className="ctr-item-del" onClick={() => setItems(items.filter((x) => x.key !== i.key))}><Trash2 size={13} /></button> : null}
                </div>
              ))}
            </div>
            <button type="button" className="button button-glass button-small"
              onClick={() => setItems([...items, { key: uid(), nome: "", valor: 0, qtd: 1, sel: true, custom: true, recorrente: true }])}>
              <Plus size={13} /> {t.addItem}
            </button>
          </div>

          <div className="ctr-block">
            <div className="ctr-block-head"><b>{t.modeloT}</b></div>
            <div className="ctr-modelo">
              <label className={modelo === "avulso" ? "on" : ""}>
                <input type="radio" name="modelo" checked={modelo === "avulso"} onChange={() => setModelo("avulso")} /> {t.mAvulso}
              </label>
              <label className={modelo === "recorrente" ? "on" : ""}>
                <input type="radio" name="modelo" checked={modelo === "recorrente"} onChange={() => setModelo("recorrente")} /> {t.mRec}
              </label>
            </div>
            <div className="ctr-grid2">
              <label className="ctr-field">{t.startL}
                <input type="date" value={inicio} onChange={(e) => setInicio(e.target.value)} />
              </label>
              {modelo === "recorrente" ? <>
                <label className="ctr-field">{t.monthsL}
                  <input type="number" min={1} max={120} value={meses} onChange={(e) => setMeses(Math.max(1, Number(e.target.value) || 1))} />
                </label>
                <label className="ctr-field">{t.dueDayL}
                  <input type="number" min={1} max={28} value={diaVenc} onChange={(e) => setDiaVenc(Math.min(28, Math.max(1, Number(e.target.value) || 10)))} />
                </label>
              </> : null}
              <label className="ctr-field">{t.forumL}
                <input value={foro} maxLength={80} placeholder={t.forumPh} onChange={(e) => setForo(e.target.value)} />
              </label>
              <label className="ctr-field ctr-span2">{t.notesL}
                <textarea value={obs} maxLength={2000} rows={2} onChange={(e) => setObs(e.target.value)} />
              </label>
            </div>
          </div>

          <div className="ctr-foot">
            <div className="ctr-total">
              <span>{t.totalL}</span>
              <b>{modelo === "recorrente"
                ? `${fmtMoney(mensal)}${t.perMonth} × ${meses}${unico > 0 ? ` + ${fmtMoney(unico)} ${t.totOnce}` : ""} = ${fmtMoney(mensal * meses + unico)}`
                : fmtMoney(total)}</b>
            </div>
            {modelo === "recorrente" && selItems.length > 0 && mensal <= 0 ? (
              <small className="ctr-warn">{t.needMonthly}</small>
            ) : null}
            {perfil && !perfil.documento ? <small className="ctr-warn">{t.needDoc} <a href="/app/conta">→</a></small> : null}
            {error ? <p role="alert" className="auth-error">{error}</p> : null}
            <button type="button" className="button button-primary" disabled={busy || !selItems.length}
              onClick={() => void create()}>
              {busy ? <Loader2 size={15} className="spin" /> : <FileSignature size={15} />} {busy ? t.creating : t.create}
            </button>
          </div>
        </> : created ? <>
          <div className="ctr-doc-wrap">
            <ContractDoc c={created} t={t} lang={lang} />
          </div>

          {!created.assinatura_em ? <div className="ctr-block">
            <div className="ctr-block-head"><b>{t.signNow}</b><small>{t.signHint}</small></div>
            <canvas ref={canvasRef} className="ctr-signpad" width={520} height={120}
              onPointerDown={(e) => { drawing.current = true; const cv = canvasRef.current!; const ctx = cv.getContext("2d")!; const r = cv.getBoundingClientRect(); ctx.beginPath(); ctx.moveTo(e.clientX - r.left, e.clientY - r.top); (e.target as HTMLElement).setPointerCapture(e.pointerId); }}
              onPointerMove={draw}
              onPointerUp={() => { drawing.current = false; }} />
            <input value={signName} maxLength={120} placeholder={t.signNamePh}
              onChange={(e) => setSignName(e.target.value)} />
            {error ? <p role="alert" className="auth-error">{error}</p> : null}
            <button type="button" className="button button-primary" disabled={signBusy || signName.trim().length < 3}
              onClick={() => void sign()}>
              {signBusy ? <Loader2 size={15} className="spin" /> : <CheckCircle2 size={15} />} {t.signConfirm}
            </button>
          </div> : <p className="notice-ok"><CheckCircle2 size={15} /> {t.signed}</p>}

          <div className="ctr-actions-row">
            <a className="button button-primary button-small" href={`/contrato/${created.share_token}`} target="_blank" rel="noopener noreferrer">
              <Printer size={14} /> {t.printBtn}
            </a>
            <button type="button" className="button button-glass button-small"
              onClick={() => { navigator.clipboard.writeText(shareUrl).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); }).catch(() => null); }}>
              <Link2 size={14} /> {copied ? t.copied : t.shareBtn}
            </button>
          </div>
        </> : null}
      </section>
    </div>
  );
}
