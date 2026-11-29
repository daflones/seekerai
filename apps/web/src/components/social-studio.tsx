"use client";

// Social Studio — hub do serviço de redes sociais por marca: análise
// estratégica, Brand Kit, geração de artes (amostras/avulsas/planilhadas),
// planejamento semanal/mensal e biblioteca de assets. Tudo é job
// assíncrono (poll /api/social/jobs) — a pessoa pode sair e voltar.
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowRight, BarChart3, CalendarDays, Check, ChevronLeft, Copy, Download,
  FileText, ImagePlus, Layers, Loader2, Palette, Plus, RefreshCw, Sparkles,
  Trash2, Upload, X, type LucideIcon,
} from "lucide-react";
import type { Messages } from "@/lib/i18n/messages";
import type { Lang, Locale } from "@/lib/i18n/shared";
import type { ArtSpec } from "@/lib/social/layers";
import { SocialEditor } from "./social-editor";
import { isCreditsError, OutOfCredits } from "./out-of-credits";
import { UpgradeModal } from "./upgrade-modal";

type T = Messages["studio"]["social"];

// ── Tipos do backend ─────────────────────────────────────────

interface WsRow {
  id: string; lead_id: string | null; nome: string; instagram: string | null;
  status: string; created_at: string;
}
interface DiagRow { id: string; fontes: string[]; conteudo: Record<string, unknown>; confianca: string; created_at: string }
interface KitRow { id: string; versao: number; status: string; kit: Record<string, unknown>; created_at: string }
interface AssetRow { id: string; url: string; tipo: string; origem: string; finalidade: string; permite_ia: boolean; nome: string | null }
interface PostRow {
  id: string; formato: string; tipo: string | null; objetivo: string | null;
  images: string[]; caption: string | null; hashtags: string | null;
  qualidade: string | null; status: string; data_planejada: string | null; created_at: string;
}
interface PlanItemRow {
  id: string; plan_id: string | null; data: string; tema: string; pilar: string | null;
  objetivo: string | null; formato: string; status: string; post_id: string | null; ordem: number;
  social_posts?: { images: string[] } | null;
}
interface JobRow { id: string; status: string; progresso: number; etapa: string | null; erro: string | null; tipo: string }
interface LeadOpt { id: string; nome: string; instagram: string | null }
interface Detail {
  workspace: WsRow; diagnostic: DiagRow | null; kits: KitRow[];
  assets: AssetRow[]; posts: PostRow[]; planItems: PlanItemRow[];
}

type Section = "overview" | "analise" | "identidade" | "posts" | "criar" | "planejamento" | "biblioteca";

const WS_STATUSES = ["prospeccao", "amostras", "proposta", "negociacao", "contratado", "pausado", "encerrado"] as const;
const POST_STATUS = ["rascunho", "gerado", "revisao", "aprovado", "exportado", "publicado"] as const;
const ITEM_STATUS = ["ideia", "planejado", "producao", "arte_gerada", "revisao", "aprovado", "exportado", "publicado"] as const;
const FORMATOS = ["feed", "portrait", "story", "carousel", "reels_cover"] as const;
const FINALIDADES = ["elemento", "referencia", "composicao", "iluminacao", "identidade", "produto", "decidir"] as const;

const stLabel = (t: T, k: string) => (t.statuses as Record<string, string>)[k] ?? k;
const itLabel = (t: T, k: string) => (t.itemStatuses as Record<string, string>)[k] ?? k;

export function SocialStudio({ t, lang, loc, trial = false, dailyActive = true }: {
  t: T; lang: Lang; loc: Locale; trial?: boolean; dailyActive?: boolean;
}) {
  const [list, setList] = useState<WsRow[]>([]);
  const [listLoading, setListLoading] = useState(true);
  const [leads, setLeads] = useState<LeadOpt[]>([]);
  const [wsId, setWsId] = useState("");
  const [d, setD] = useState<Detail | null>(null);
  const [section, setSection] = useState<Section>("overview");
  const [busy, setBusy] = useState(false);
  const [job, setJob] = useState<JobRow | null>(null);
  const [error, setError] = useState("");
  const [paywallOpen, setPaywallOpen] = useState(false);

  // criação de workspace
  const [newLead, setNewLead] = useState("");
  const [newNome, setNewNome] = useState("");
  const [newIg, setNewIg] = useState("");

  // geração de arte
  const [fmt, setFmt] = useState<string>("feed");
  const [artPrompt, setArtPrompt] = useState("");
  const [slidesN, setSlidesN] = useState(4);

  // planejamento
  const [planWeeks, setPlanWeeks] = useState(1);
  const [planPerWeek, setPlanPerWeek] = useState(4);
  const [planBrief, setPlanBrief] = useState("");

  // edição
  const [editPost, setEditPost] = useState<{ id: string; spec: ArtSpec; formato: string; images: string[] } | null>(null);
  const [saving, setSaving] = useState(false);
  const [viewPost, setViewPost] = useState<PostRow | null>(null);
  const [copied, setCopied] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [assetPerm, setAssetPerm] = useState<AssetRow["finalidade"]>("decidir");
  const [assetAi, setAssetAi] = useState(false);
  const [selKitId, setSelKitId] = useState("");
  const [delKit, setDelKit] = useState<KitRow | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const stopPoll = useCallback(() => {
    if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null; }
  }, []);

  const loadList = useCallback(async () => {
    try {
      const r = await fetch("/api/social/workspaces");
      const j = await r.json();
      if (Array.isArray(j.workspaces)) setList(j.workspaces);
    } catch { /* lista vazia */ }
    finally { setListLoading(false); }
  }, []);

  const loadDetail = useCallback(async (id: string) => {
    try {
      const r = await fetch(`/api/social/workspaces?id=${id}`);
      const j = await r.json();
      if (r.ok && j.workspace) setD(j as Detail);
    } catch { /* mantém anterior */ }
  }, []);

  useEffect(() => {
    void loadList();
    void (async () => {
      try {
        const r = await fetch("/api/leads");
        const j = await r.json();
        if (Array.isArray(j.leads)) setLeads(j.leads);
      } catch { /* manual */ }
    })();
    const q = new URLSearchParams(window.location.search).get("space");
    if (q) setWsId(q);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    setEditPost(null); setViewPost(null); setError("");
    if (wsId) void loadDetail(wsId);
  }, [wsId, loadDetail]);

  useEffect(() => () => stopPoll(), [stopPoll]);

  // ── jobs ──────────────────────────────────────────────────

  const poll = useCallback((jobId: string) => {
    stopPoll();
    pollRef.current = setInterval(async () => {
      try {
        const r = await fetch(`/api/social/jobs?id=${jobId}`);
        const j = await r.json();
        if (!j.job) return;
        setJob(j.job);
        if (j.job.status === "done") {
          stopPoll(); setJob(null); setBusy(false);
          if (wsId) void loadDetail(wsId);
        } else if (j.job.status === "error") {
          stopPoll(); setJob(null); setBusy(false);
          setError(j.job.erro || t.fail);
        }
      } catch { /* retry no próximo tick */ }
    }, 2500);
  }, [stopPoll, wsId, loadDetail, t.fail]);

  const startJob = useCallback(async (url: string, body: Record<string, unknown>) => {
    setBusy(true); setError("");
    try {
      const r = await fetch(url, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
      });
      const j = await r.json();
      if (!r.ok) {
        if (isCreditsError(String(j.error ?? ""))) { setError("__credits"); setPaywallOpen(true); }
        else setError(typeof j.error === "string" ? j.error : t.fail);
        setBusy(false);
        return;
      }
      setJob({ id: j.jobId, status: "running", progresso: 1, etapa: null, erro: null, tipo: "" });
      poll(String(j.jobId));
    } catch {
      setError(t.fail); setBusy(false);
    }
  }, [poll, t.fail]);

  // ── workspaces ─────────────────────────────────────────────

  async function createWorkspace() {
    setError("");
    const body: Record<string, unknown> = {};
    if (newLead) body.leadId = newLead;
    else {
      if (newNome.trim().length < 2) { setError(t.needName); return; }
      body.nome = newNome.trim();
      if (newIg.trim()) body.instagram = newIg.trim();
    }
    setBusy(true);
    try {
      const r = await fetch("/api/social/workspaces", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
      });
      const j = await r.json();
      if (!r.ok) { setError(typeof j.error === "string" ? j.error : t.fail); return; }
      await loadList();
      setWsId(j.workspaceId);
      setNewLead(""); setNewNome(""); setNewIg("");
    } finally { setBusy(false); }
  }

  async function patchWorkspace(patch: Record<string, unknown>) {
    if (!d) return;
    const r = await fetch("/api/social/workspaces", {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: d.workspace.id, ...patch }),
    });
    if (r.ok) void loadDetail(d.workspace.id);
  }

  // ── posts ──────────────────────────────────────────────────

  async function openEditor(post: PostRow) {
    setBusy(true); setError("");
    try {
      const r = await fetch(`/api/social/posts?id=${post.id}`);
      const j = await r.json();
      if (r.ok && j.post?.spec) {
        setEditPost({ id: post.id, spec: j.post.spec as ArtSpec, formato: post.formato, images: post.images });
        setSection("criar");
      } else setError(t.fail);
    } finally { setBusy(false); }
  }

  async function saveEdit() {
    if (!editPost) return;
    setSaving(true); setError("");
    try {
      const r = await fetch("/api/social/posts", {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: editPost.id, spec: editPost.spec }),
      });
      const j = await r.json();
      if (!r.ok) { setError(typeof j.error === "string" ? j.error : t.fail); return; }
      setEditPost((p) => (p ? { ...p, images: j.images ?? p.images } : p));
      if (wsId) void loadDetail(wsId);
    } finally { setSaving(false); }
  }

  async function patchPost(id: string, patch: Record<string, unknown>) {
    const r = await fetch("/api/social/posts", {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, ...patch }),
    });
    if (r.ok && wsId) void loadDetail(wsId);
  }

  // ── assets ────────────────────────────────────────────────

  async function uploadAsset(file: File) {
    if (!d) return;
    setBusy(true); setError("");
    try {
      const form = new FormData();
      form.append("file", file);
      const up = await fetch("/api/studio/upload", { method: "POST", body: form });
      const j = await up.json();
      if (!up.ok || !j.url) { setError(typeof j.error === "string" ? j.error : t.fail); return; }
      await fetch("/api/social/assets", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workspaceId: d.workspace.id, url: j.url,
          finalidade: assetPerm, permite_ia: assetAi, nome: file.name.slice(0, 120),
        }),
      });
      void loadDetail(d.workspace.id);
    } finally { setBusy(false); }
  }

  async function patchAsset(id: string, patch: Record<string, unknown>) {
    await fetch("/api/social/assets", {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, ...patch }),
    });
    if (wsId) void loadDetail(wsId);
  }

  async function removeKit(id: string) {
    const r = await fetch("/api/social/brandkit", {
      method: "DELETE", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    if (r.ok) { setSelKitId(""); setDelKit(null); }
    if (wsId) void loadDetail(wsId);
  }

  async function removeAsset(id: string) {
    await fetch("/api/social/assets", {
      method: "DELETE", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    if (wsId) void loadDetail(wsId);
  }

  // ── planejamento ───────────────────────────────────────────

  async function patchItem(id: string, patch: Record<string, unknown>) {
    await fetch("/api/social/plans", {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ itemId: id, ...patch }),
    });
    if (wsId) void loadDetail(wsId);
  }

  // ── render ─────────────────────────────────────────────────

  const ws = d?.workspace ?? list.find((w) => w.id === wsId) ?? null;
  const kit = (d?.kits.find((k) => k.id === selKitId)
    ?? d?.kits.find((k) => k.status === "aprovado") ?? d?.kits[0]) ?? null;
  const kitCores = (kit?.kit.cores ?? null) as Record<string, unknown> | null;
  const diag = d?.diagnostic?.conteudo ?? null;
  const samplePosts = (d?.posts ?? []).filter((p) => p.tipo === "amostra" || String(p.tipo ?? "").startsWith("amostra"));
  const upcoming = (d?.planItems ?? []).filter((i) => ["ideia", "planejado", "producao"].includes(i.status));
  const assetImages = (d?.assets ?? []).filter((a) => a.tipo !== "video").map((a) => a.url);

  function sectionBtn(id: Section, Icon: LucideIcon, label: string) {
    return (
      <button className={`so-nav-btn ${section === id ? "on" : ""}`} onClick={() => setSection(id)}>
        <Icon size={13} /> {label}
      </button>
    );
  }

  const runningBar = job && (
    <div className="so-progress">
      <Loader2 size={14} className="spin" />
      <span>{job.etapa || t.working} {job.progresso ? `· ${Math.round(job.progresso)}%` : ""}</span>
    </div>
  );

  return (
    <div className="so-root">
      {!wsId && (
        <div className="ps-config">
          <div className="so-empty" style={{ maxWidth: "none" }}>
            <Sparkles size={22} />
            <h3>{t.newTitle}</h3>
            <p>{t.newDesc}</p>
            {listLoading && <p className="ps-hint"><Loader2 size={13} className="spin" /> {t.spacesLoading}</p>}
            {list.length > 0 && (
              <div className="ps-field" style={{ width: "100%" }}>
                <label>{t.spacesTitle}</label>
                <div className="so-spaces">
                  {list.map((w) => (
                    <button key={w.id} className="so-space-card" onClick={() => setWsId(w.id)}>
                      <span className="so-space-name">{w.nome}</span>
                      {w.instagram && <span className="so-ig">@{w.instagram}</span>}
                      <span className="so-chip">{stLabel(t, w.status)}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div className="ps-field">
              <label>{t.fromLead}</label>
              <select value={newLead} onChange={(e) => { setNewLead(e.target.value); if (e.target.value) { setNewNome(""); setNewIg(""); } }}>
                <option value="">{t.manualBrand}</option>
                {leads.filter((l) => !list.some((w) => w.lead_id === l.id)).map((l) => (
                  <option key={l.id} value={l.id}>{l.nome}{l.instagram ? ` · @${l.instagram}` : ""}</option>
                ))}
              </select>
            </div>
            {!newLead && (
              <div className="ps-row">
                <div className="ps-field ps-grow">
                  <label>{t.brandName}</label>
                  <input value={newNome} onChange={(e) => setNewNome(e.target.value)} placeholder={t.brandNamePh} />
                </div>
                <div className="ps-field">
                  <label>{t.igLabel}</label>
                  <input value={newIg} onChange={(e) => setNewIg(e.target.value)} placeholder="@perfil" />
                </div>
              </div>
            )}
            {error && error !== "__credits" && <p className="form-error">{error}</p>}
            <button className="st-btn st-btn-primary" disabled={busy} onClick={() => void createWorkspace()}>
              {busy ? <Loader2 size={15} className="spin" /> : <Plus size={15} />} {t.createSpace}
            </button>
          </div>
        </div>
      )}

      {wsId && ws && (
        <>
          {/* Cabeçalho da marca */}
          <div className="so-brand">
            <button className="pe-reset" onClick={() => setWsId("")} title={t.back}>
              <ChevronLeft size={15} />
            </button>
            <div className="so-brand-info">
              <strong>{ws.nome}</strong>
              {ws.instagram && <span className="so-ig">@{ws.instagram}</span>}
            </div>
            <select className="so-status" value={ws.status}
              onChange={(e) => void patchWorkspace({ status: e.target.value })}>
              {WS_STATUSES.map((k) => <option key={k} value={k}>{stLabel(t, k)}</option>)}
            </select>
            <select className="so-switch" value={wsId} onChange={(e) => setWsId(e.target.value)}>
              {list.map((w) => <option key={w.id} value={w.id}>{w.nome}</option>)}
            </select>
          </div>

          <div className="so-nav">
            {sectionBtn("overview", BarChart3, t.secOverview)}
            {sectionBtn("analise", FileText, t.secAnalise)}
            {sectionBtn("identidade", Palette, t.secIdentidade)}
            {sectionBtn("posts", ImagePlus, t.secPosts)}
            {sectionBtn("criar", Layers, t.secCriar)}
            {sectionBtn("planejamento", CalendarDays, t.secPlanejamento)}
            {sectionBtn("biblioteca", Upload, t.secBiblioteca)}
          </div>

          {runningBar}
          {error === "__credits" && <OutOfCredits lang={lang} trial={trial} expired={trial && !dailyActive} />}
          {error && error !== "__credits" && <p className="form-error">{error}</p>}

          {/* ── VISÃO GERAL ── */}
          {section === "overview" && d && (
            <div className="so-grid">
              <div className="so-card">
                <h4>{t.analyzeTitle}</h4>
                <p>{diag ? t.analyzeDone : t.analyzeDesc}</p>
                <button className="st-btn st-btn-primary sm" disabled={busy}
                  onClick={() => void startJob("/api/social/analyze", { workspaceId: ws.id })}>
                  {diag ? <RefreshCw size={13} /> : <Sparkles size={13} />}
                  {diag ? t.reanalyze : t.analyzeBtn}
                </button>
                {diag && <button className="so-link" onClick={() => setSection("analise")}>{t.seeAnalysis} <ArrowRight size={12} /></button>}
              </div>
              <div className="so-card">
                <h4>{t.kitTitle}</h4>
                <p>{kit ? `${t.kitVersion} v${kit.versao} · ${((t.kitStatuses as Record<string, string>)[kit.status]) ?? kit.status}` : t.kitDesc}</p>
                <button className="st-btn st-btn-primary sm" disabled={busy || !diag}
                  title={diag ? "" : t.needDiag}
                  onClick={() => void startJob("/api/social/brandkit", { workspaceId: ws.id })}>
                  <Palette size={13} /> {kit ? t.kitRegen : t.kitBtn}
                </button>
                {kit && <button className="so-link" onClick={() => setSection("identidade")}>{t.seeKit} <ArrowRight size={12} /></button>}
              </div>
              <div className="so-card">
                <h4>{t.samplesTitle}</h4>
                <p>{samplePosts.length ? t.samplesDone.replace("{n}", String(samplePosts.length)) : t.samplesDesc}</p>
                <button className="st-btn st-btn-primary sm" disabled={busy || !kit}
                  title={kit ? "" : t.needKit}
                  onClick={() => void startJob("/api/social/posts", { workspaceId: ws.id, tipoPost: "amostra", count: 2, formato: "feed" })}>
                  <ImagePlus size={13} /> {t.samplesBtn}
                </button>
                {samplePosts.length > 0 && <button className="so-link" onClick={() => setSection("posts")}>{t.seePosts} <ArrowRight size={12} /></button>}
              </div>
              <div className="so-card">
                <h4>{t.planTitle}</h4>
                <p>{upcoming.length ? t.planDone.replace("{n}", String(upcoming.length)) : t.planDesc}</p>
                <button className="st-btn st-btn-primary sm" disabled={busy}
                  onClick={() => setSection("planejamento")}>
                  <CalendarDays size={13} /> {t.planBtn}
                </button>
              </div>
              <div className="so-card">
                <h4>{t.artTitle}</h4>
                <p>{t.artDesc}</p>
                <button className="st-btn st-btn-primary sm" disabled={busy} onClick={() => setSection("criar")}>
                  <Layers size={13} /> {t.artBtn}
                </button>
              </div>
              <div className="so-card so-card-stats">
                <div><strong>{d.posts.length}</strong><span>{t.statPosts}</span></div>
                <div><strong>{upcoming.length}</strong><span>{t.statUpcoming}</span></div>
                <div><strong>{d.assets.length}</strong><span>{t.statAssets}</span></div>
                <div><strong>{d.diagnostic ? (t.conf as Record<string, string>)[d.diagnostic.confianca] ?? d.diagnostic.confianca : "—"}</strong><span>{t.statConf}</span></div>
              </div>
            </div>
          )}

          {/* ── ANÁLISE ── */}
          {section === "analise" && (
            <div className="so-panel">
              {!diag ? (
                <div className="so-empty sm">
                  <FileText size={20} />
                  <p>{t.analyzeDesc}</p>
                  <button className="st-btn st-btn-primary" disabled={busy}
                    onClick={() => void startJob("/api/social/analyze", { workspaceId: ws.id })}>
                    <Sparkles size={14} /> {t.analyzeBtn}
                  </button>
                </div>
              ) : (
                <div className="so-diag">
                  <div className="so-diag-head">
                    <h4>{t.analyzeTitle}</h4>
                    <span className="so-chip">{(t.conf as Record<string, string>)[d!.diagnostic!.confianca] ?? d!.diagnostic!.confianca}</span>
                    <button className="pe-reset" disabled={busy} onClick={() => void startJob("/api/social/analyze", { workspaceId: ws.id })}>
                      <RefreshCw size={13} /> {t.reanalyze}
                    </button>
                  </div>
                  <p className="so-sources">{d!.diagnostic!.fontes.join(" · ")}</p>
                  {typeof diag.resumo === "string" && <p className="so-diag-resumo">{diag.resumo}</p>}
                  <div className="so-diag-cols">
                    <Field label={t.dPosAtual} v={diag.posicionamento_atual} />
                    <Field label={t.dPosRec} v={diag.posicionamento_recomendado} />
                    <List label={t.dFortes} v={diag.pontos_fortes} />
                    <List label={t.dMelhoria} v={diag.pontos_melhoria} />
                    <Field label={t.dVisual} v={diag.consistencia_visual} />
                    <Field label={t.dQualidade} v={diag.qualidade_posts} />
                    <List label={t.dOpConteudo} v={diag.oportunidades_conteudo} />
                    <List label={t.dOpComercial} v={diag.oportunidades_comerciais} />
                    <List label={t.dRecomend} v={diag.recomendacoes} />
                    <Field label={t.dPublico} v={diag.publico_alvo} />
                    <Field label={t.dNicho} v={diag.nicho} />
                    <Field label={t.dTom} v={diag.tom_atual} />
                    {Array.isArray(diag.paleta_observada) && (
                      <div className="so-diag-item">
                        <em>{t.dPaleta}</em>
                        <div className="so-swatches">
                          {(diag.paleta_observada as unknown[]).map((c, i) => (
                            <span key={i} className="so-swatch" style={{ background: String(c) }} title={String(c)} />
                          ))}
                        </div>
                      </div>
                    )}
                    <List label={t.dFatos} v={diag.fatos} />
                    <List label={t.dHipot} v={diag.hipoteses} />
                    {typeof diag.limitacoes === "string" && (
                      <div className="so-diag-item full"><em>{t.dLim}</em><p>{diag.limitacoes}</p></div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ── IDENTIDADE ── */}
          {section === "identidade" && (
            <div className="so-panel">
              {!kit ? (
                <div className="so-empty sm">
                  <Palette size={20} />
                  <p>{t.kitDesc}</p>
                  <button className="st-btn st-btn-primary" disabled={busy || !diag}
                    onClick={() => void startJob("/api/social/brandkit", { workspaceId: ws.id })}>
                    <Sparkles size={14} /> {t.kitBtn}
                  </button>
                  {!diag && <em className="ps-hint">{t.needDiag}</em>}
                </div>
              ) : (
                <div className="so-kit">
                  <div className="so-diag-head">
                    <h4>{t.kitVersion} v{kit.versao} <span className="so-chip">{((t.kitStatuses as Record<string, string>)[kit.status]) ?? kit.status}</span></h4>
                    {kit.status !== "aprovado" && (
                      <button className="st-btn st-btn-primary sm" onClick={async () => {
                        await fetch("/api/social/brandkit", {
                          method: "PATCH", headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ id: kit.id, status: "aprovado" }),
                        });
                        void loadDetail(ws.id);
                      }}><Check size={13} /> {t.kitApprove}</button>
                    )}
                    <button className="pe-reset" disabled={busy}
                      onClick={() => void startJob("/api/social/brandkit", { workspaceId: ws.id })}>
                      <RefreshCw size={13} /> {t.kitRegen}
                    </button>
                    {d!.kits.length > 1 && (
                      <select className="so-status" value={kit.id} onChange={(e) => setSelKitId(e.target.value)}>
                        {d!.kits.map((k) => <option key={k.id} value={k.id}>v{k.versao} · {((t.kitStatuses as Record<string, string>)[k.status]) ?? k.status}</option>)}
                      </select>
                    )}
                    <button className="pe-reset" title={t.kitDelete} onClick={() => setDelKit(kit as KitRow)}>
                      <Trash2 size={13} />
                    </button>
                  </div>
                  {typeof kit.kit.conceito === "string" && <p className="so-diag-resumo">{kit.kit.conceito}</p>}
                  {kitCores && (
                    <div className="so-kit-sec">
                      <em>{t.kColors}</em>
                      <div className="so-swatches big">
                        {["primaria", "secundaria", "complementar", "destaque", "fundo_claro", "fundo_escuro", "texto"]
                          .filter((k) => typeof kitCores[k] === "string")
                          .map((k) => (
                            <div key={k} className="so-swatch-lg" style={{ background: String(kitCores[k]) }}>
                              <span>{k.replace("_", " ")}</span><code>{String(kitCores[k])}</code>
                            </div>
                          ))}
                      </div>
                      {typeof kitCores.uso === "string" && <p className="so-muted">{kitCores.uso}</p>}
                    </div>
                  )}
                  <div className="so-diag-cols">
                    <Field label={t.kFonts} v={kit.kit.fontes && typeof kit.kit.fontes === "object"
                      ? `${String((kit.kit.fontes as Record<string, unknown>).titulo ?? "")} / ${String((kit.kit.fontes as Record<string, unknown>).texto ?? "")} — ${String((kit.kit.fontes as Record<string, unknown>).hierarquia ?? "")}` : null} />
                    <Field label={t.kPosicionamento} v={kit.kit.posicionamento} />
                    <Field label={t.kPublico} v={kit.kit.publico_alvo} />
                    <Field label={t.kPercepcao} v={kit.kit.percepcao_desejada} />
                    <List label={t.kPersonalidade} v={kit.kit.personalidade} />
                    <List label={t.kSensacoes} v={kit.kit.sensacoes} />
                    <List label={t.kKeywords} v={kit.kit.keywords} />
                    {Boolean(kit.kit.direcao_arte) && typeof kit.kit.direcao_arte === "object" && (() => {
                      const da = kit.kit.direcao_arte as Record<string, unknown>;
                      return (
                        <>
                          <Field label={t.kFotografia} v={da.fotografia} />
                          <List label={t.kComposicoes} v={da.composicoes} />
                          <Field label={t.kElementos} v={da.elementos} />
                          <Field label={t.kDensidade} v={da.densidade} />
                          <Field label={t.kCtas} v={da.ctas} />
                        </>
                      );
                    })()}
                    {Boolean(kit.kit.tom_voz) && typeof kit.kit.tom_voz === "object" && (() => {
                      const tv = kit.kit.tom_voz as Record<string, unknown>;
                      return (
                        <>
                          <Field label={t.kTom} v={tv.personalidade} />
                          <List label={t.kTomEx} v={tv.exemplos} />
                          <List label={t.kEvitar} v={tv.evitar} />
                        </>
                      );
                    })()}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ── POSTS ── */}
          {section === "posts" && (
            <div className="so-panel">
              {!d?.posts.length ? (
                <div className="so-empty sm">
                  <ImagePlus size={20} />
                  <p>{t.noPosts}</p>
                  <button className="st-btn st-btn-primary" disabled={busy || !kit}
                    onClick={() => void startJob("/api/social/posts", { workspaceId: ws.id, tipoPost: "amostra", count: 2, formato: "feed" })}>
                    <Sparkles size={14} /> {t.samplesBtn}
                  </button>
                </div>
              ) : (
                <div className="so-posts">
                  {d.posts.map((p) => (
                    <div key={p.id} className="so-post">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={p.images[0]} alt="" loading="lazy" style={{ cursor: "pointer" }}
                        onClick={() => setViewPost(p)} />
                      <div className="so-post-meta">
                        <strong>{(t.postTypes as Record<string, string>)[p.tipo ?? ""] ?? p.tipo ?? t.post}</strong>
                        <span>{p.formato}{p.data_planejada ? ` · ${p.data_planejada.split("-").reverse().join("/")}` : ""}</span>
                      </div>
                      <div className="so-post-foot">
                        <select value={p.status} onChange={(e) => void patchPost(p.id, { status: e.target.value })}>
                          {POST_STATUS.map((k) => <option key={k} value={k}>{itLabel(t, k)}</option>)}
                        </select>
                        <button className="so-link" onClick={() => void openEditor(p)}>{t.edit}</button>
                        <a className="so-link" href={p.images[0]} download target="_blank" rel="noreferrer"><Download size={12} /></a>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {viewPost && (
                <div className="so-modal" onClick={() => setViewPost(null)}>
                  <div className="so-modal-box" onClick={(e) => e.stopPropagation()}>
                    <button className="pe-reset so-modal-x" onClick={() => setViewPost(null)}><X size={14} /></button>
                    {viewPost.images.map((u) => (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img key={u} src={u} alt="" className="so-modal-img" />
                    ))}
                    {viewPost.caption && (
                      <div className="ps-caption">
                        <pre>{viewPost.caption}{viewPost.hashtags ? `\n\n${viewPost.hashtags}` : ""}</pre>
                        <button className="ps-copy" onClick={() => {
                          void navigator.clipboard.writeText(`${viewPost.caption}${viewPost.hashtags ? `\n\n${viewPost.hashtags}` : ""}`);
                          setCopied(true); setTimeout(() => setCopied(false), 1500);
                        }}>{copied ? <Check size={13} /> : <Copy size={13} />} {t.copyCaption}</button>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ── CRIAR / EDITOR ── */}
          {section === "criar" && (
            <div className="so-panel">
              {editPost ? (
                <div className="so-edit">
                  <div className="so-edit-bar">
                    <strong>{t.editing}</strong>
                    <button className="st-btn st-btn-primary sm" disabled={saving} onClick={() => void saveEdit()}>
                      {saving ? <Loader2 size={13} className="spin" /> : <Check size={13} />} {t.saveRender}
                    </button>
                    {editPost.images.map((u) => (
                      <a key={u} className="pe-mini" href={u} download target="_blank" rel="noreferrer">
                        <Download size={11} /> PNG
                      </a>
                    ))}
                    <button className="pe-reset" onClick={() => setEditPost(null)}><X size={13} /> {t.close}</button>
                  </div>
                  <SocialEditor spec={editPost.spec} formato={editPost.formato} images={assetImages}
                    onChange={(next) => setEditPost((p) => (p ? { ...p, spec: next } : p))} />
                </div>
              ) : (
                <div className="ps-config">
                  <div className="ps-row">
                    <div className="ps-field">
                      <label>{t.fmtLabel}</label>
                      <select value={fmt} onChange={(e) => setFmt(e.target.value)}>
                        {FORMATOS.map((f) => <option key={f} value={f}>{(t.formats as Record<string, string>)[f] ?? f}</option>)}
                      </select>
                    </div>
                    {fmt === "carousel" && (
                      <div className="ps-field">
                        <label>{t.slidesLabel}</label>
                        <select value={slidesN} onChange={(e) => setSlidesN(Number(e.target.value))}>
                          {[2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n}</option>)}
                        </select>
                      </div>
                    )}
                  </div>
                  <div className="ps-field">
                    <label>{t.artPromptLabel}</label>
                    <textarea className="ps-prompt" rows={3} value={artPrompt}
                      onChange={(e) => setArtPrompt(e.target.value)} placeholder={t.artPromptPh} />
                  </div>
                  <div className="so-quick">
                    <button className="st-btn st-btn-primary" disabled={busy || !kit}
                      onClick={() => void startJob("/api/social/posts", {
                        workspaceId: ws.id, formato: fmt, count: 1,
                        slides: fmt === "carousel" ? slidesN : undefined,
                        prompt: artPrompt || undefined,
                      })}>
                      {busy ? <Loader2 size={14} className="spin" /> : <Sparkles size={14} />} {t.genArt}
                    </button>
                    <span className="so-cost">{t.genCost}</span>
                    <button className="so-link" disabled={busy || !kit}
                      onClick={() => void startJob("/api/social/posts", { workspaceId: ws.id, tipoPost: "amostra", count: 2, formato: "feed" })}>
                      {t.samplesBtn}
                    </button>
                  </div>
                  {!kit && <em className="ps-hint">{t.needKit}</em>}
                </div>
              )}
            </div>
          )}

          {/* ── PLANEJAMENTO ── */}
          {section === "planejamento" && (
            <div className="so-panel">
              <div className="so-plan-form">
                <div className="ps-row">
                  <div className="ps-field">
                    <label>{t.planWeeks}</label>
                    <select value={planWeeks} onChange={(e) => setPlanWeeks(Number(e.target.value))}>
                      {[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n}</option>)}
                    </select>
                  </div>
                  <div className="ps-field">
                    <label>{t.planPerWeek}</label>
                    <select value={planPerWeek} onChange={(e) => setPlanPerWeek(Number(e.target.value))}>
                      {[2, 3, 4, 5, 6, 7].map((n) => <option key={n} value={n}>{n}</option>)}
                    </select>
                  </div>
                  <div className="ps-field ps-grow">
                    <label>{t.planBrief}</label>
                    <input value={planBrief} onChange={(e) => setPlanBrief(e.target.value)} placeholder={t.planBriefPh} />
                  </div>
                  <button className="st-btn st-btn-primary sm" disabled={busy}
                    onClick={() => void startJob("/api/social/plans", {
                      workspaceId: ws.id, semanas: planWeeks, postsPorSemana: planPerWeek,
                      briefing: planBrief || undefined,
                    })}>
                    <CalendarDays size={13} /> {t.planGen}
                  </button>
                </div>
              </div>
              {!d?.planItems.length ? (
                <div className="so-empty sm">
                  <CalendarDays size={20} />
                  <p>{t.planDesc}</p>
                </div>
              ) : (
                <div className="so-cal">
                  {Array.from(new Set(d.planItems.map((i) => i.data))).sort().map((day) => (
                    <div key={day} className="so-day">
                      <em>{day.split("-").reverse().join("/")}</em>
                      {d.planItems.filter((i) => i.data === day).map((i) => (
                        <div key={i.id} className="so-item">
                          {i.social_posts?.images?.[0]
                            // eslint-disable-next-line @next/next/no-img-element
                            ? <img src={i.social_posts.images[0]} alt="" />
                            : <span className="so-item-ph"><ImagePlus size={14} /></span>}
                          <div className="so-item-body">
                            <input value={i.tema} onChange={(e) => void patchItem(i.id, { tema: e.target.value })} />
                            <span className="so-muted">{i.pilar ?? ""} · {(t.formats as Record<string, string>)[i.formato] ?? i.formato}{i.objetivo ? ` · ${i.objetivo}` : ""}</span>
                          </div>
                          <select value={i.status} onChange={(e) => void patchItem(i.id, { status: e.target.value })}>
                            {ITEM_STATUS.map((k) => <option key={k} value={k}>{itLabel(t, k)}</option>)}
                          </select>
                          {!i.post_id && (
                            <button className="pe-mini" disabled={busy || !kit} title={t.genThisArt}
                              onClick={() => void startJob("/api/social/posts", {
                                workspaceId: ws.id, formato: i.formato, count: 1, planItemId: i.id,
                              })}>
                              <Sparkles size={11} />
                            </button>
                          )}
                          {i.post_id && d.posts.find((p) => p.id === i.post_id) && (
                            <button className="pe-mini" onClick={() => void openEditor(d.posts.find((p) => p.id === i.post_id)!)}>
                              <Layers size={11} />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ── BIBLIOTECA ── */}
          {section === "biblioteca" && (
            <div className="so-panel">
              <div className="so-asset-form">
                <div className="ps-row">
                  <div className="ps-field">
                    <label>{t.assetPurpose}</label>
                    <select value={assetPerm} onChange={(e) => setAssetPerm(e.target.value as AssetRow["finalidade"])}>
                      {FINALIDADES.map((f) => <option key={f} value={f}>{(t.purposes as Record<string, string>)[f] ?? f}</option>)}
                    </select>
                  </div>
                  <label className="so-check">
                    <input type="checkbox" checked={assetAi} onChange={(e) => setAssetAi(e.target.checked)} />
                    {t.assetAi}
                  </label>
                  <button className="st-btn st-btn-primary sm" disabled={busy} onClick={() => fileRef.current?.click()}>
                    {busy ? <Loader2 size={13} className="spin" /> : <Upload size={13} />} {t.assetUpload}
                  </button>
                  <input ref={fileRef} type="file" accept="image/*" hidden
                    onChange={(e) => { const f = e.target.files?.[0]; if (f) void uploadAsset(f); e.target.value = ""; }} />
                </div>
              </div>
              {!d?.assets.length ? (
                <div className="so-empty sm">
                  <Upload size={20} />
                  <p>{t.noAssets}</p>
                </div>
              ) : (
                <div className="so-assets">
                  {d.assets.map((a) => (
                    <div key={a.id} className="so-asset">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={a.url} alt={a.nome ?? ""} loading="lazy" />
                      <div className="so-asset-meta">
                        <select value={a.finalidade} onChange={(e) => void patchAsset(a.id, { finalidade: e.target.value })}>
                          {FINALIDADES.map((f) => <option key={f} value={f}>{(t.purposes as Record<string, string>)[f] ?? f}</option>)}
                        </select>
                        <label className="so-check sm">
                          <input type="checkbox" checked={a.permite_ia}
                            onChange={(e) => void patchAsset(a.id, { permite_ia: e.target.checked })} />
                          IA
                        </label>
                        <button className="pe-reset" onClick={() => void removeAsset(a.id)}><Trash2 size={12} /></button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}

      {delKit && (
        <div className="so-modal" onClick={() => setDelKit(null)}>
          <div className="so-modal-box so-confirm" onClick={(e) => e.stopPropagation()}>
            <button className="pe-reset so-modal-x" onClick={() => setDelKit(null)}><X size={14} /></button>
            <h4><Trash2 size={15} /> {t.kitDelete} — v{delKit.versao}</h4>
            <p>{t.kitDelConfirm}</p>
            <div className="acct-confirm-btns">
              <button type="button" className="button acct-del-btn"
                onClick={() => void removeKit(delKit.id)}>
                <Trash2 size={14} /> {t.kitDelete}
              </button>
              <button type="button" className="button button-glass"
                onClick={() => setDelKit(null)}>
                {t.kitDelNo}
              </button>
            </div>
          </div>
        </div>
      )}

      {paywallOpen && <UpgradeModal loc={loc}
        onClose={() => setPaywallOpen(false)}
        onPaid={() => setPaywallOpen(false)} />}
    </div>
  );
}

function Field({ label, v }: { label: string; v: unknown }) {
  if (typeof v !== "string" || !v.trim()) return null;
  return <div className="so-diag-item"><em>{label}</em><p>{v}</p></div>;
}

function List({ label, v }: { label: string; v: unknown }) {
  if (!Array.isArray(v) || !v.length) return null;
  return (
    <div className="so-diag-item">
      <em>{label}</em>
      <ul>{v.slice(0, 8).map((x, i) => <li key={i}>{String(x)}</li>)}</ul>
    </div>
  );
}
