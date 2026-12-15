"use client";
/* eslint-disable @next/next/no-img-element */
/* Imagens são data URLs enviadas pelo usuário — next/image não as otimiza. */

import { useCallback, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Check, ExternalLink, Globe, ImagePlus, Images, Loader2, Lock, MessageCircle, Sparkles, Star, X } from "lucide-react";
import { getMessages, type Messages } from "@/lib/i18n/messages";
import type { Lang } from "@/lib/i18n/shared";
import { toE164 } from "@/lib/phone";

interface Trabalho { nome: string; descricao: string; resultado: string; foto: string | null; url: string; origem: "manual" | "site" | "post" }
interface SeekerWork { id: string; nome?: string; url: string; legenda?: string; createdAt: string }
export interface PortfolioData {
  slug?: string;
  nome: string;
  profissao: string;
  audiencia: string;
  diferencial: string;
  whatsapp: string;
  instagram: string;
  foto_url: string | null;
  trabalhos: Trabalho[];
  prova: { clientes: string; anos: string; nota: string; depoimento: string; autor: string };
  tema: "padrao" | "tecnologico" | "bento";
  cor?: "violeta" | "cyan" | "ambar" | "rosa" | "verde";
  publicado: boolean;
}

type PfT = Messages["portfolio"];

const TEMAS: { id: PortfolioData["tema"]; pro: boolean }[] = [
  { id: "padrao", pro: false },
  { id: "tecnologico", pro: true },
  { id: "bento", pro: true },
];

const ACCENTS: Record<NonNullable<PortfolioData["cor"]>, string> = {
  violeta: "#9667ff",
  cyan: "#4fd8c4",
  ambar: "#f4c779",
  rosa: "#f472b6",
  verde: "#6fe3b3",
};

const STEP_COUNT = 9;

function readImage(file: File): Promise<string | null> {
  return new Promise((resolve) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const canvas = document.createElement("canvas");
      const scale = Math.min(1, 480 / Math.max(img.width, img.height));
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext("2d")?.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      const out = canvas.toDataURL("image/jpeg", 0.82);
      resolve(out.length < 400_000 ? out : null);
    };
    img.onerror = () => { URL.revokeObjectURL(url); resolve(null); };
    img.src = url;
  });
}

const MAX_WORKS = 6;

export function PortfolioBuilder({ initial, pro, appUrl, lang = "pt", t }: { initial: PortfolioData | null; pro: boolean; appUrl: string; lang?: Lang; t?: PfT }) {
  const tt = t ?? getMessages("pt").portfolio;
  const normalizeWork = useCallback((w: Partial<Trabalho> | undefined): Trabalho => ({
    nome: w?.nome ?? "", descricao: w?.descricao ?? "", resultado: w?.resultado ?? "",
    foto: w?.foto ?? null, url: w?.url ?? "", origem: w?.origem ?? "manual",
  }), []);
  const [data, setData] = useState<PortfolioData>(initial
    ? { ...initial, trabalhos: (initial.trabalhos ?? []).map(normalizeWork) }
    : {
      nome: "", profissao: "", audiencia: "", diferencial: "", whatsapp: "", instagram: "",
      foto_url: null, trabalhos: [], prova: { clientes: "", anos: "", nota: "", depoimento: "", autor: "" },
      tema: "padrao", publicado: false,
    });
  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  // Quem já tem portfólio vê o resumo dele primeiro — o wizard só abre ao editar.
  const [editing, setEditing] = useState(!initial);
  const [importOpen, setImportOpen] = useState(false);
  const [seekerWorks, setSeekerWorks] = useState<{ sites: SeekerWork[]; arts: SeekerWork[] } | null>(null);
  const [importBusy, setImportBusy] = useState(false);
  const [aiBusy, setAiBusy] = useState<string | null>(null);
  const [importedIds, setImportedIds] = useState<Set<string>>(new Set(
    (initial?.trabalhos ?? []).filter((w) => w.origem && w.origem !== "manual" && w.url).map((w) => w.url as string),
  ));

  const set = <K extends keyof PortfolioData>(key: K, value: PortfolioData[K]) => setData((d) => ({ ...d, [key]: value }));
  const initials = data.nome.trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase() || "S";
  const publicUrl = data.slug ? `${appUrl}/p/${data.slug}` : "";
  const optional = [2, 3, 4, 7].includes(step);
  const canContinue = step === 0 ? data.nome.trim().length >= 2 : true;

  const preview = useMemo(() => <PortfolioPreview data={data} initials={initials} t={tt} />, [data, initials, tt]);

  async function save(publicado: boolean) {
    if (saving) return;
    setSaving(true);
    setError("");
    try {
      const res = await fetch("/api/portfolio", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...data, publicado }),
      });
      const out = (await res.json().catch(() => null)) as { slug?: string; error?: string } | null;
      if (!res.ok) { setError(out?.error ?? tt.errSave); setSaving(false); return; }
      setData((d) => ({ ...d, slug: out?.slug ?? d.slug, publicado }));
      setDone(true);
      setEditing(false);
    } catch {
      setError(tt.errNet);
    }
    setSaving(false);
  }

  async function pickImage(file: File | undefined, target: "foto" | number) {
    if (!file) return;
    const base64 = await readImage(file);
    if (!base64) { setError(tt.errImg); return; }
    if (target === "foto") set("foto_url", base64);
    else set("trabalhos", data.trabalhos.map((tr, i) => (i === target ? { ...tr, foto: base64 } : tr)));
  }

  // ── IA: melhorar campo / preencher / descrever trabalho importado ──
  async function aiCall(payload: Record<string, unknown>): Promise<Record<string, string> | null> {
    const res = await fetch("/api/portfolio/ai", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lang, nome: data.nome, profissao: data.profissao, audiencia: data.audiencia, ...payload }),
    }).catch(() => null);
    const out = (await res?.json().catch(() => null)) as Record<string, string> | null;
    return res?.ok ? out : null;
  }

  async function aiRewrite(field: "diferencial" | "descricao" | "depoimento", idx?: number) {
    const key = idx == null ? field : `${field}:${idx}`;
    if (aiBusy) return;
    const current = idx == null
      ? (field === "depoimento" ? data.prova.depoimento : data[field as "diferencial"])
      : data.trabalhos[idx]?.descricao ?? "";
    if (!current.trim()) return;
    setAiBusy(key);
    const out = await aiCall({ mode: "rewrite", field, text: current });
    if (out?.text) {
      if (idx != null) set("trabalhos", data.trabalhos.map((tr, i) => (i === idx ? { ...tr, descricao: out.text } : tr)));
      else if (field === "depoimento") set("prova", { ...data.prova, depoimento: out.text });
      else if (field === "diferencial") set("diferencial", out.text);
    } else setError(tt.aiFail);
    setAiBusy(null);
  }

  async function aiFill() {
    if (aiBusy) return;
    setAiBusy("fill");
    const out = await aiCall({ mode: "suggest" });
    if (out) {
      setData((d) => ({
        ...d,
        audiencia: d.audiencia || out.audiencia || "",
        diferencial: d.diferencial || out.diferencial || "",
        prova: { ...d.prova, depoimento: d.prova.depoimento || out.depoimento || "" },
      }));
    } else setError(tt.aiFail);
    setAiBusy(null);
  }

  // ── Importar trabalhos do SeekerAi (sites + artes do social) ──
  async function openImport() {
    setImportOpen(true);
    if (seekerWorks) return;
    setImportBusy(true);
    const res = await fetch("/api/portfolio/works").catch(() => null);
    const out = (await res?.json().catch(() => null)) as { sites?: SeekerWork[]; arts?: SeekerWork[] } | null;
    setSeekerWorks({ sites: out?.sites ?? [], arts: out?.arts ?? [] });
    setImportBusy(false);
  }

  async function importWork(kind: "site" | "post", item: SeekerWork) {
    if (data.trabalhos.length >= MAX_WORKS || importedIds.has(item.url)) return;
    const base: Trabalho = {
      nome: (kind === "site" ? item.nome : item.legenda?.slice(0, 80)) || (kind === "site" ? "Site" : "Arte"),
      descricao: "", resultado: "", foto: kind === "post" ? item.url : null,
      url: kind === "site" ? item.url : "", origem: kind,
    };
    set("trabalhos", [...data.trabalhos, base]);
    setImportedIds((s) => new Set(s).add(item.url));
    // Descreve o item com IA em background — caption da arte ou nome do site.
    setAiBusy(`describe:${item.url}`);
    const out = await aiCall({ mode: "describe", kind, work: base.nome, source: item.legenda ?? "" });
    setAiBusy(null);
    if (out?.text) {
      setData((d) => ({
        ...d,
        trabalhos: d.trabalhos.map((tr) => (tr.url === item.url && tr.origem === kind && !tr.descricao ? { ...tr, descricao: out.text } : tr)),
      }));
    }
  }

  if (done) return <div className="pf-done">
    <Check size={30} />
    <h2>{tt.doneT1} {data.publicado ? tt.doneLive : tt.doneSaved}<span className="gradient-text">.</span></h2>
    <p>{data.publicado ? tt.doneP1 : tt.doneP2}</p>
    {data.publicado && publicUrl && <code className="pf-url">{publicUrl}</code>}
    <div className="pf-done-actions">
      {data.publicado && publicUrl && <Link className="button button-primary" href={`/p/${data.slug}`} target="_blank">{tt.open} <ExternalLink size={14} /></Link>}
      <button className="button button-glass" onClick={() => { setDone(false); setEditing(true); setStep(8); }}>{tt.edit}</button>
      {!data.publicado && <button className="button button-primary" onClick={() => void save(true)}>{tt.publishNow}</button>}
      <Link className="text-link" href="/app">{tt.backDash}</Link>
    </div>
  </div>;

  const next = () => setStep((s) => Math.min(s + 1, STEP_COUNT - 1));
  const back = () => setStep((s) => Math.max(s - 1, 0));

  // Portfólio já criado: mostra o card dele com status, link e ações.
  if (!editing) return <div className="pf-existing">
    <div className="pf-existing-head">
      <span className="pf-photo-avatar">{data.foto_url ? <img loading="lazy" decoding="async" src={data.foto_url} alt="" /> : initials}</span>
      <div>
        <h2>{data.nome || tt.yourPf}</h2>
        <p className="pf-hint">{data.profissao || tt.noDesc}</p>
        <span className={`pf-status ${data.publicado ? "pf-status-on" : ""}`}>
          {data.publicado ? tt.pub : tt.draft}
        </span>
      </div>
    </div>
    {data.publicado && publicUrl && <code className="pf-url">{publicUrl}</code>}
    <div className="pf-existing-preview">{preview}</div>
    <div className="pf-done-actions">
      {data.publicado && publicUrl && <Link className="button button-primary" href={`/p/${data.slug}`} target="_blank">{tt.open} <ExternalLink size={14} /></Link>}
      <button className="button button-glass" onClick={() => { setEditing(true); setStep(0); }}>{tt.editPf}</button>
      {!data.publicado && <button className="button button-primary" onClick={() => void save(true)} disabled={saving}>
        {saving ? tt.publishing : tt.publishNow}
      </button>}
    </div>
  </div>;

  return <div className="pf-wizard">
    {initial && (
      <button type="button" className="text-link pf-back" onClick={() => setEditing(false)}>{tt.viewMine}</button>
    )}
    <div className="pf-wizard-head">
      <div className="pf-progress"><i style={{ width: `${((step + 1) / STEP_COUNT) * 100}%` }} /><span>{step + 1} / {STEP_COUNT}</span></div>
      <button type="button" className="pf-ai-btn" title={tt.copilotHelp}
        onClick={() => window.dispatchEvent(new CustomEvent("seeker:open-copilot"))}>
        <Sparkles size={13} /> {tt.copilotHelp}
      </button>
    </div>

    {step < 8 ? <div className="pf-step">
      {step === 0 && <>
        <h2>{tt.s0t}</h2>
        <p className="pf-hint">{tt.s0h}</p>
        <input className="pf-input" value={data.nome} onChange={(e) => set("nome", e.target.value)} maxLength={120} autoFocus placeholder={tt.s0ph} />
      </>}
      {step === 1 && <>
        <h2>{tt.s1t}</h2>
        <p className="pf-hint">{tt.s1h}</p>
        <input className="pf-input" value={data.profissao} onChange={(e) => set("profissao", e.target.value)} maxLength={140} placeholder={tt.s1ph} />
        <div className="pf-chips">{tt.profissoes.map((p) => <button key={p} type="button" className={data.profissao === p ? "selected" : ""} onClick={() => set("profissao", p)}>{p}</button>)}</div>
      </>}
      {step === 2 && <>
        <h2>{tt.s2t}</h2>
        <p className="pf-hint">{tt.s2h}</p>
        <input className="pf-input" value={data.audiencia} onChange={(e) => set("audiencia", e.target.value)} maxLength={140} placeholder={tt.s2ph} />
        <div className="pf-chips">{tt.audiencias.map((a) => <button key={a} type="button" className={data.audiencia === a ? "selected" : ""} onClick={() => set("audiencia", a)}>{a}</button>)}</div>
        <button type="button" className="pf-ai-btn" disabled={!!aiBusy || !data.nome.trim()} onClick={() => void aiFill()}>
          {aiBusy === "fill" ? <Loader2 size={13} className="spin" /> : <Sparkles size={13} />} {aiBusy === "fill" ? tt.aiDoing : tt.aiFill}
        </button>
      </>}
      {step === 3 && <>
        <h2>{tt.s3t}</h2>
        <p className="pf-hint">{tt.s3h}</p>
        <input className="pf-input" value={data.diferencial} onChange={(e) => set("diferencial", e.target.value)} maxLength={300} placeholder={tt.s3ph} />
        <button type="button" className="pf-ai-btn" disabled={!!aiBusy || !data.diferencial.trim()} onClick={() => void aiRewrite("diferencial")}>
          {aiBusy === "diferencial" ? <Loader2 size={13} className="spin" /> : <Sparkles size={13} />} {aiBusy === "diferencial" ? tt.aiDoing : tt.aiBtn}
        </button>
      </>}
      {step === 4 && <>
        <h2>{tt.s4t}</h2>
        <p className="pf-hint">{tt.s4h}</p>
        <label className="pf-photo">
          <span className="pf-photo-avatar">{data.foto_url ? <img loading="lazy" decoding="async" src={data.foto_url} alt="" /> : initials}</span>
          <span>{tt.s4ph}</span>
          <input type="file" accept="image/*" hidden onChange={(e) => void pickImage(e.target.files?.[0], "foto")} />
        </label>
      </>}
      {step === 5 && <>
        <h2>{tt.s5t}</h2>
        <p className="pf-hint">{tt.s5h}</p>
        <input className="pf-input" value={data.whatsapp} onChange={(e) => set("whatsapp", e.target.value.replace(/[^\d]/g, ""))} maxLength={15} inputMode="numeric" placeholder={tt.s5ph} />
        <input className="pf-input" value={data.instagram} onChange={(e) => set("instagram", e.target.value)} maxLength={80} placeholder={tt.s5ig} />
      </>}
      {step === 6 && <>
        <h2>{tt.s6t}</h2>
        <p className="pf-hint">{tt.s6h}</p>
        {data.trabalhos.map((tr, i) => (
          <div key={i} className={`pf-work${tr.origem !== "manual" ? " pf-work-imported" : ""}`}>
            <span className="pf-work-tag">
              {tt.s6w} {i + 1}
              {tr.origem === "site" && <em className="pf-origem"><Globe size={10} /> {tt.originSite}</em>}
              {tr.origem === "post" && <em className="pf-origem"><Images size={10} /> {tt.originPost}</em>}
            </span>
            <input value={tr.nome} onChange={(e) => set("trabalhos", data.trabalhos.map((x, j) => j === i ? { ...x, nome: e.target.value } : x))} maxLength={120} placeholder={tt.s6name} />
            <input value={tr.descricao} onChange={(e) => set("trabalhos", data.trabalhos.map((x, j) => j === i ? { ...x, descricao: e.target.value } : x))} maxLength={280} placeholder={tt.s6desc} />
            <input value={tr.resultado} onChange={(e) => set("trabalhos", data.trabalhos.map((x, j) => j === i ? { ...x, resultado: e.target.value } : x))} maxLength={120} placeholder={tt.s6res} />
            <label className="pf-work-photo">{tr.foto ? <img loading="lazy" decoding="async" src={tr.foto} alt="" /> : tr.url ? <span className="pf-work-domain"><Globe size={18} /><small>{tr.url.replace(/^\/+/, "")}</small></span> : <><ImagePlus size={18} /><small>{tt.s6add}</small></>}
              <input type="file" accept="image/*" hidden onChange={(e) => void pickImage(e.target.files?.[0], i)} />
            </label>
            <div className="pf-work-row">
              <button type="button" className="pf-ai-btn" disabled={!!aiBusy || !tr.descricao.trim()} onClick={() => void aiRewrite("descricao", i)}>
                {aiBusy === `descricao:${i}` ? <Loader2 size={12} className="spin" /> : <Sparkles size={12} />} {aiBusy === `descricao:${i}` ? tt.aiDoing : tt.aiBtn}
              </button>
              <button type="button" className="pf-work-remove" onClick={() => set("trabalhos", data.trabalhos.filter((_, j) => j !== i))}><X size={13} /></button>
            </div>
          </div>
        ))}
        {data.trabalhos.length < MAX_WORKS && (
          <div className="pf-work-adds">
            <button type="button" className="button button-glass pf-add" onClick={() => set("trabalhos", [...data.trabalhos, normalizeWork({})])}>
              {tt.s6new} {data.trabalhos.length ? tt.s6other : ""}{tt.s6work}
            </button>
            <button type="button" className="button button-primary pf-add" onClick={() => void openImport()}>
              <Sparkles size={14} /> {tt.importBtn}
            </button>
          </div>
        )}
      </>}
      {step === 7 && <>
        <h2>{tt.s7t}</h2>
        <p className="pf-hint">{tt.s7h}</p>
        <div className="pf-proof">
          <div className="pf-proof-row">
            <input value={data.prova.clientes} onChange={(e) => set("prova", { ...data.prova, clientes: e.target.value })} maxLength={20} placeholder="50+" />
            <input value={data.prova.nota} onChange={(e) => set("prova", { ...data.prova, nota: e.target.value })} maxLength={10} placeholder="5★" />
            <input value={data.prova.anos} onChange={(e) => set("prova", { ...data.prova, anos: e.target.value })} maxLength={20} placeholder="2 anos" />
          </div>
          <input value={data.prova.depoimento} onChange={(e) => set("prova", { ...data.prova, depoimento: e.target.value })} maxLength={280} placeholder={tt.s7praise} />
          <input value={data.prova.autor} onChange={(e) => set("prova", { ...data.prova, autor: e.target.value })} maxLength={80} placeholder={tt.s7who} />
          <button type="button" className="pf-ai-btn" disabled={!!aiBusy || !data.prova.depoimento.trim()} onClick={() => void aiRewrite("depoimento")}>
            {aiBusy === "depoimento" ? <Loader2 size={13} className="spin" /> : <Sparkles size={13} />} {aiBusy === "depoimento" ? tt.aiDoing : tt.aiBtn}
          </button>
        </div>
      </>}

      {error && <p role="alert" className="auth-error">{error}</p>}
      <div className="pf-nav">
        {step > 0 && <button type="button" className="button button-glass" onClick={back}><ArrowLeft size={15} />{tt.back}</button>}
        <button type="button" className="button button-primary" disabled={!canContinue} onClick={next}>
          {tt.next} <ArrowRight size={15} />
        </button>
        {optional && <button type="button" className="text-link" onClick={next}>{tt.skip}</button>}
      </div>
    </div> : <div className="pf-step pf-final">
      <div className="pf-themes">
        <h2>{tt.s8t}</h2>
        <p className="pf-hint">{tt.s8h}</p>
        <div className="pf-colors" role="radiogroup" aria-label={tt.s8c}>
          <small>{tt.s8c}</small>
          {(Object.keys(ACCENTS) as (keyof typeof ACCENTS)[]).map((c) => (
            <button key={c} type="button" role="radio" aria-checked={(data.cor ?? "violeta") === c}
              className={`pf-color${(data.cor ?? "violeta") === c ? " selected" : ""}`}
              style={{ "--pf-swatch": ACCENTS[c] } as React.CSSProperties}
              onClick={() => set("cor", c)} />
          ))}
        </div>
        {TEMAS.map((tema) => {
          const locked = tema.pro && !pro;
          const [nome, descricao] = tt.themes[tema.id];
          return <button key={tema.id} type="button" className={`pf-theme${data.tema === tema.id ? " selected" : ""}`} disabled={locked}
            onClick={() => set("tema", tema.id)}>
            <strong>{nome}</strong><small>{descricao}</small>
            {locked ? <span className="pf-pro"><Lock size={11} /> {tt.proOnly}</span> : data.tema === tema.id && <Check size={15} />}
          </button>;
        })}
        {error && <p role="alert" className="auth-error">{error}</p>}
        <div className="pf-nav">
          <button type="button" className="button button-glass" onClick={back}><ArrowLeft size={15} />{tt.back}</button>
          <button type="button" className="button button-primary" disabled={saving} onClick={() => void save(true)}>
            {saving ? <Loader2 size={15} className="spin" /> : <Check size={15} />}{tt.savePub}
          </button>
          <button type="button" className="text-link" disabled={saving} onClick={() => void save(false)}>{tt.saveDraft}</button>
        </div>
      </div>
      <div className="pf-preview-wrap">{preview}</div>
    </div>}

    {importOpen && <div className="pf-import-overlay" role="dialog" aria-modal="true" aria-label={tt.importT}
      onClick={(e) => { if (e.target === e.currentTarget) setImportOpen(false); }}>
      <div className="pf-import">
        <div className="pf-import-head">
          <h3><Sparkles size={16} /> {tt.importT}</h3>
          <button type="button" className="pf-work-remove" onClick={() => setImportOpen(false)} aria-label="×"><X size={15} /></button>
        </div>
        {importBusy ? <p className="pf-hint"><Loader2 size={14} className="spin" /></p>
          : !seekerWorks || (!seekerWorks.sites.length && !seekerWorks.arts.length)
            ? <p className="pf-hint">{tt.importEmpty}</p>
            : <>
              {seekerWorks.sites.length > 0 && <section>
                <h4><Globe size={13} /> {tt.importSites}</h4>
                <div className="pf-import-grid">
                  {seekerWorks.sites.map((s) => {
                    const added = importedIds.has(s.url);
                    return <div key={s.id} className="pf-import-item">
                      <span className="pf-import-site"><Globe size={20} /><small>{s.url}</small></span>
                      <strong>{s.nome}</strong>
                      <button type="button" disabled={added || data.trabalhos.length >= MAX_WORKS}
                        onClick={() => void importWork("site", s)}>
                        {added ? <><Check size={12} /> {tt.importAdded}</> : tt.importUse}
                      </button>
                    </div>;
                  })}
                </div>
              </section>}
              {seekerWorks.arts.length > 0 && <section>
                <h4><Images size={13} /> {tt.importArts}</h4>
                <div className="pf-import-grid">
                  {seekerWorks.arts.map((a) => {
                    const added = importedIds.has(a.url);
                    return <div key={a.id} className="pf-import-item">
                      <img src={a.url} alt="" loading="lazy" />
                      {a.legenda && <strong>{a.legenda.slice(0, 60)}</strong>}
                      <button type="button" disabled={added || data.trabalhos.length >= MAX_WORKS}
                        onClick={() => void importWork("post", a)}>
                        {added ? <><Check size={12} /> {tt.importAdded}</> : tt.importUse}
                      </button>
                    </div>;
                  })}
                </div>
              </section>}
            </>}
      </div>
    </div>}
  </div>;
}

export function PortfolioPreview({ data, initials, t }: { data: PortfolioData; initials: string; t?: PfT }) {
  const tt = t ?? getMessages("pt").portfolio;
  const temaClass = `pf-view pf-theme-${data.tema}`;
  return <div className={temaClass} style={{ "--pf-accent": ACCENTS[data.cor ?? "violeta"] } as React.CSSProperties}>
    <span className="pf-view-badge">{tt.made}</span>
    <div className="pf-view-hero">
      <span className="pf-view-avatar">{data.foto_url ? <img loading="lazy" decoding="async" src={data.foto_url} alt={data.nome} /> : initials}</span>
      <h3>{data.nome || tt.yourName}</h3>
      <small>{data.profissao || tt.yourService}</small>
      <p>{[data.audiencia && `${tt.help} ${data.audiencia}`, data.diferencial].filter(Boolean).join(". ")}</p>
      <div className="pf-view-actions">
        {data.whatsapp && <a className="pf-view-wpp" href={`https://wa.me/${toE164(data.whatsapp) ?? data.whatsapp}`} target="_blank" rel="noopener noreferrer"><MessageCircle size={14} />{tt.wa}</a>}
        {data.instagram && <span className="pf-view-ig">{data.instagram.startsWith("@") ? data.instagram : `@${data.instagram}`}</span>}
      </div>
    </div>
    {(data.prova.clientes || data.prova.nota || data.prova.anos) && (
      <div className="pf-view-stats">
        {data.prova.clientes && <div><strong>{data.prova.clientes}</strong><small>{tt.clients}</small></div>}
        {data.prova.nota && <div><strong>{data.prova.nota}<Star size={11} /></strong><small>{tt.rating}</small></div>}
        {data.prova.anos && <div><strong>{data.prova.anos}</strong><small>{tt.years}</small></div>}
      </div>
    )}
    {data.prova.depoimento && <blockquote className="pf-view-quote">“{data.prova.depoimento}”{data.prova.autor && <cite>— {data.prova.autor}</cite>}</blockquote>}
    {data.trabalhos.length > 0 && <div className="pf-view-works">
      <small>{tt.works}</small>
      {data.trabalhos.map((tr, i) => <div key={i} className="pf-view-work">
        {tr.foto ? <img loading="lazy" decoding="async" src={tr.foto} alt="" /> : tr.url && <span className="pf-view-work-thumb"><Globe size={22} /><small>{tr.url.replace(/^\/+/, "")}</small></span>}
        {tr.origem === "site" && <em className="pf-view-origin"><Globe size={10} /> {tt.originSite}</em>}
        {tr.origem === "post" && <em className="pf-view-origin"><Images size={10} /> {tt.originPost}</em>}
        <strong>{tr.nome}</strong>
        {tr.descricao && <p>{tr.descricao}</p>}
        {tr.resultado && <span>{tr.resultado}</span>}
        {tr.url && <a className="pf-view-link" href={tr.url} target="_blank" rel="noopener noreferrer">{tt.workVisit} <ExternalLink size={11} /></a>}
      </div>)}
    </div>}
  </div>;
}
