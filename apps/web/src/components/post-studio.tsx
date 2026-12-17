"use client";

// Estúdio de posts: escolhe o lead (ou digita o negócio), o @ do
// Instagram pra puxar fotos, até 3 imagens de referência — a IA escreve
// a copy e o editor visual (drag/resize/tipografia) deixa a pessoa
// terminar o design como num Photoshop simples. Exporta PNG.
import { useCallback, useEffect, useRef, useState } from "react";
import { copyText } from "./toast-host";
import {
  AtSign, Check, Copy, Download, ImagePlus, Loader2, Sparkles, Upload,
} from "lucide-react";
import type { Messages } from "@/lib/i18n/messages";
import type { Lang, Locale } from "@/lib/i18n/shared";
import type { PostSpec } from "@/lib/posts/layout";
import { POST_PRESETS, type PostPreset } from "@/lib/posts/presets";
import { PostEditor } from "./post-editor";
import { isCreditsError, OutOfCredits } from "./out-of-credits";
import { UpgradeModal } from "./upgrade-modal";

type T = Messages["studio"];
type LT = Messages["lead"];

interface LeadOpt {
  id: string; nome: string; categoria: string | null; cidade: string | null;
  instagram: string | null; imagem: string | null; igFoto: string | null;
}
interface GenResult {
  images: string[]; caption: string; hashtags: string[];
  spec: PostSpec | null; photos: string[]; outputId: string | null;
}

const igHandleFrom = (v: string) =>
  v.replace(/^https?:\/\/(www\.)?instagram\.com\//i, "").replace(/[/?].*$/, "").replace(/^@/, "").trim();

export function PostStudio({ t, lt, lang, loc, trial = false, dailyActive = true }: {
  t: T; lt: LT; lang: Lang; loc: Locale; trial?: boolean; dailyActive?: boolean;
}) {
  const [leads, setLeads] = useState<LeadOpt[]>([]);
  const [leadId, setLeadId] = useState("");
  const [bizNome, setBizNome] = useState("");
  const [bizNicho, setBizNicho] = useState("");
  const [bizCidade, setBizCidade] = useState("");
  const [ig, setIg] = useState("");
  const [refs, setRefs] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [formato, setFormato] = useState("feed");
  const [preset, setPreset] = useState("livre");
  const [prompt, setPrompt] = useState("");
  const [slides, setSlides] = useState(4);
  const [busy, setBusy] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState("");
  const [paywallOpen, setPaywallOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [result, setResult] = useState<GenResult | null>(null);
  const [editedSpec, setEditedSpec] = useState<PostSpec | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const lead = leads.find((l) => l.id === leadId) ?? null;
  const bizName = lead?.nome ?? bizNome.trim();
  const canGenerate = !busy && !uploading && (Boolean(leadId) || bizNome.trim().length >= 2);
  const spec = editedSpec ?? result?.spec ?? null;

  useEffect(() => {
    void (async () => {
      try {
        const r = await fetch("/api/leads");
        const d = await r.json();
        if (Array.isArray(d.leads)) setLeads(d.leads);
      } catch { /* seletor fica manual */ }
    })();
    const postId = new URLSearchParams(window.location.search).get("post");
    if (postId) {
      void (async () => {
        try {
          const r = await fetch(`/api/posts?id=${postId}`);
          const d = await r.json();
          if (r.ok && d.spec) {
            setResult({ images: d.images, caption: d.caption, hashtags: d.hashtags, spec: d.spec, photos: d.photos ?? [], outputId: d.id });
            if (d.leadId) setLeadId(d.leadId);
            if (typeof d.formato === "string") setFormato(d.formato);
          }
        } catch { /* edição começa vazia */ }
      })();
    }
  }, []);

  const pickLead = (id: string) => {
    setLeadId(id);
    const l = leads.find((x) => x.id === id);
    if (l?.instagram) setIg(igHandleFrom(l.instagram));
    else if (!l) setIg("");
  };

  const uploadRef = useCallback(async (file: File) => {
    if (refs.length >= 3) return;
    setUploading(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const r = await fetch("/api/studio/upload", { method: "POST", body: form });
      const d = await r.json();
      if (r.ok && d.url) setRefs((prev) => [...prev, d.url].slice(0, 3));
      else setError(typeof d.error === "string" ? d.error : t.postFail);
    } finally { setUploading(false); }
  }, [refs.length, t.postFail]);

  async function generate() {
    setBusy(true); setError(""); setResult(null); setEditedSpec(null);
    try {
      const r = await fetch("/api/posts", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          leadId: leadId || undefined,
          biz: leadId ? undefined : { nome: bizNome, nicho: bizNicho, cidade: bizCidade },
          ig: ig || undefined,
          refImages: refs.length ? refs : undefined,
          formato, preset, prompt: prompt || undefined,
          slides, lang,
        }),
      });
      const d = await r.json();
      if (!r.ok) {
        if (isCreditsError(String(d.error ?? d.message ?? ""))) { setError("__credits"); setPaywallOpen(true); return; }
        setError(typeof d.error === "string" ? d.error : t.postFail);
        return;
      }
      setResult({
        images: d.images ?? [], caption: d.caption ?? "",
        hashtags: typeof d.hashtags === "string" ? d.hashtags.replace(/#/g, "").split(/[\s,]+/).filter(Boolean) : [],
        spec: d.spec ?? null, photos: d.photos ?? [], outputId: d.output?.id ?? null,
      });
    } finally { setBusy(false); }
  }

  async function exportPng() {
    if (!spec) return;
    setExporting(true); setError("");
    try {
      const r = await fetch("/api/posts", {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: result?.outputId ?? undefined, spec, formato, biz: bizName }),
      });
      const d = await r.json();
      if (!r.ok) { setError(typeof d.error === "string" ? d.error : t.postFail); return; }
      setResult((prev) => prev ? { ...prev, images: d.images ?? prev.images, spec } : prev);
    } finally { setExporting(false); }
  }

  const captionFull = result
    ? `${result.caption}${result.hashtags.length ? `\n\n${result.hashtags.map((h) => `#${h}`).join(" ")}` : ""}`
    : "";

  return (
    <div className="post-studio">
      {/* Configuração */}
      <div className="ps-config">
        <div className="ps-field">
          <label>{t.postLead}</label>
          <select value={leadId} onChange={(e) => pickLead(e.target.value)}>
            <option value="">{t.postLeadNone}</option>
            {leads.map((l) => (
              <option key={l.id} value={l.id} disabled={!l.instagram} title={l.instagram ? undefined : t.postNoIg}>
                {l.nome}{l.cidade ? ` — ${l.cidade}` : ""}{l.instagram ? "" : ` · ${t.postNoIg}`}
              </option>
            ))}
          </select>
        </div>
        {!leadId && (
          <div className="ps-row">
            <input placeholder={t.postName} value={bizNome} onChange={(e) => setBizNome(e.target.value)} />
            <input placeholder={t.postNiche} value={bizNicho} onChange={(e) => setBizNicho(e.target.value)} />
            <input placeholder={t.postCity} value={bizCidade} onChange={(e) => setBizCidade(e.target.value)} />
          </div>
        )}
        <div className="ps-row">
          <div className="ps-field ps-grow">
            <label><AtSign size={12} /> {t.postIg}</label>
            <input placeholder={t.postIgPh} value={ig} onChange={(e) => setIg(e.target.value)} />
            <em className="ps-hint">{t.postIgHint}</em>
          </div>
          <div className="ps-field">
            <label><ImagePlus size={12} /> {t.postRefs}</label>
            <div className="ps-refs">
              {refs.map((u) => (
                 
                <span key={u} className="ps-ref">
                  <img loading="lazy" decoding="async" src={u} alt="" />
                  <button onClick={() => setRefs((p) => p.filter((x) => x !== u))}>×</button>
                </span>
              ))}
              {refs.length < 3 && (
                <button className="ps-ref-add" onClick={() => fileRef.current?.click()} disabled={uploading}>
                  {uploading ? <Loader2 size={14} className="spin" /> : <Upload size={14} />}
                </button>
              )}
              <input ref={fileRef} type="file" accept="image/*" hidden
                onChange={(e) => { const f = e.target.files?.[0]; if (f) void uploadRef(f); e.target.value = ""; }} />
            </div>
            <em className="ps-hint">{t.postRefsHint}</em>
          </div>
        </div>
        <div className="ps-row">
          <div className="ps-field">
            <label>{t.postFmt}</label>
            <div className="lead-post-fmts">
              {[["feed", lt.postFmtFeed], ["portrait", lt.postFmtPortrait], ["carousel", lt.postFmtCarousel]].map(([k, lbl]) => (
                <button key={k} className={formato === k ? "is-on" : ""} onClick={() => setFormato(k)}>{lbl}</button>
              ))}
            </div>
            {formato === "carousel" && (
              <div className="lead-post-fmts" style={{ marginTop: 6 }}>
                {[3, 4, 5, 6].map((n) => (
                  <button key={n} className={slides === n ? "is-on" : ""} onClick={() => setSlides(n)}>{n}</button>
                ))}
              </div>
            )}
          </div>
          <div className="ps-field ps-grow">
            <label>{t.postPreset}</label>
            <div className="lead-post-fmts">
              {POST_PRESETS.map((k) => (
                <button key={k} className={preset === k ? "is-on" : ""} onClick={() => setPreset(k)}>
                  {lt.postPresets[k as PostPreset] ?? k}
                </button>
              ))}
            </div>
          </div>
        </div>
        <textarea
          className="ps-prompt"
          placeholder={lt.postPh}
          rows={2} value={prompt} onChange={(e) => setPrompt(e.target.value)}
        />
        <button className="button button-primary" disabled={!canGenerate} onClick={() => void generate()}>
          {busy ? <><Loader2 size={15} className="spin" /> {t.postGenning}</> : <><Sparkles size={15} /> {t.postGen} · {t.postCost}</>}
        </button>
        {error === "__credits" ? <OutOfCredits onPaid={() => setError("")} loc={loc} lang={lang} trial={trial} expired={trial && !dailyActive} /> : error && <p className="form-error">{error}</p>}
        {paywallOpen && <UpgradeModal loc={loc}
          onClose={() => setPaywallOpen(false)}
          onPaid={() => { setError(""); setPaywallOpen(false); }} />}
      </div>

      {/* Editor + resultado */}
      {spec && result && (
        <div className="ps-editor">
          <PostEditor spec={spec} formato={formato} biz={bizName || "SeekerAi"} photos={result.photos} onChange={setEditedSpec} />
          <div className="ps-actions">
            <button className="button button-primary" onClick={() => void exportPng()} disabled={exporting}>
              {exporting ? <><Loader2 size={15} className="spin" /> {t.postExporting}</> : <><Download size={15} /> {t.postExport}</>}
            </button>
          </div>
        </div>
      )}

      {result && (
        <div className="ps-result">
          <h3>{t.postDone}</h3>
          <div className="lead-post-grid">
            {result.images.map((u, i) => (
              <a key={u} href={u} download={`post-${i + 1}.png`} target="_blank" rel="noopener noreferrer" className="lead-post-thumb">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img loading="lazy" decoding="async" src={u} alt={`Slide ${i + 1}`} />
                <span className=""><Download size={14} /></span>
              </a>
            ))}
          </div>
          {captionFull && (
            <div className="ps-caption">
              <pre>{captionFull}</pre>
              <button className="ps-copy" onClick={() => { void copyText(captionFull); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>
                {copied ? <Check size={13} /> : <Copy size={13} />} {copied ? lt.copied : lt.copy}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
