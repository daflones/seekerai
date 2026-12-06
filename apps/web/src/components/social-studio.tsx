"use client";

// Social Studio — hub do serviço de redes sociais por marca: análise
// estratégica, Brand Kit, geração de artes (amostras/avulsas/planilhadas),
// planejamento semanal/mensal, biblioteca de assets e histórico. Tudo é
// job assíncrono (poll /api/social/jobs) — a pessoa pode sair e voltar.
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import {
  AlertTriangle, ArrowRight, BadgeCheck, BarChart3, Brush, CalendarDays,
  Check, ChevronLeft, ChevronRight, Copy, Download, FileText, Hash,
  ImagePlus, Instagram, Layers, LayoutGrid, Loader2, Megaphone, MessageCircle,
  Music2, Palette,
  Pencil, Plus, RefreshCw, Share2, Sparkles, Star, Store, Target, ThumbsDown,
  ThumbsUp, Trash2, Type, Upload, Users, Wand2,
  X, ZoomIn, type LucideIcon,
} from "lucide-react";
import type { Messages } from "@/lib/i18n/messages";
import type { Lang, Locale } from "@/lib/i18n/shared";
import type { ArtSpec } from "@/lib/social/layers";
import { SocialEditor, type CopilotAct, type CopilotCtx, type EditorElement } from "./social-editor";
import { applyCommands } from "@/lib/social/editor/commands";
import { RefPicker, type PostRef, type RefSources } from "./social-ref-picker";
import { TypoStudio } from "./social-typo";
import { ColorStudio } from "./social-color";
import { isCreditsError, OutOfCredits } from "./out-of-credits";
import { UpgradeModal } from "./upgrade-modal";

type T = Messages["studio"]["social"];

// ── Tipos do backend ─────────────────────────────────────────

interface WsRow {
  id: string; lead_id: string | null; nome: string; instagram: string | null;
  status: string; created_at: string;
  preferencias: Record<string, unknown> | null;
  avatar?: string | null;
}
interface DiagRow { id: string; fontes: string[]; conteudo: Record<string, unknown>; confianca: string; created_at: string }
interface KitRow { id: string; versao: number; status: string; kit: Record<string, unknown>; created_at: string }
interface AssetRow { id: string; url: string; tipo: string; origem: string; finalidade: string; permite_ia: boolean; nome: string | null }
// meta.versoes → linha de versões do editor (thumbs + restaurar).
function versoesFromMeta(meta: unknown): { list: { img: string; origem: string }[]; atual: number } {
  const m = (meta && typeof meta === "object" ? meta : {}) as Record<string, unknown>;
  const arr = Array.isArray(m.versoes) ? m.versoes as Record<string, unknown>[] : [];
  const list = arr
    .map((v) => ({
      img: Array.isArray(v.imagens) ? String(v.imagens[0] ?? "") : "",
      origem: String(v.origem ?? ""),
    }))
    .filter((v) => v.img);
  const atual = typeof m.versao_atual === "number"
    ? Math.min(Math.max(0, m.versao_atual), Math.max(0, list.length - 1))
    : list.length - 1;
  return { list, atual };
}

interface PostRow {
  id: string; formato: string; tipo: string | null; objetivo: string | null;
  conceito: string | null; caption: string | null; hashtags: string | null;
  spec: ArtSpec | null; images: string[]; qualidade: string | null;
  status: string; data_planejada: string | null;
  meta: Record<string, unknown> | null; created_at: string;
}
interface PlanItemRow {
  id: string; plan_id: string | null; data: string; tema: string; pilar: string | null;
  objetivo: string | null; formato: string; status: string; post_id: string | null; ordem: number;
  caption: string | null; hashtags: string | null;
}
interface JobRow { id: string; status: string; progresso: number; etapa: string | null; erro: string | null; tipo: string; created_at?: string }
interface LeadOpt { id: string; nome: string; instagram: string | null }
interface IgData {
  perfil: {
    seguidores: number | null; seguindo?: number | null; posts: number | null;
    foto: string | null; bio: string | null; verificado: boolean; categoria?: string | null;
  } | null;
  media: { images?: string[]; captions?: string[]; posts?: { likes: number | null; comments: number | null }[] } | null;
  /** Reference Intelligence — classificação cacheada por URL (pipeline). */
  refs?: Record<string, { cats?: string[]; q?: number }> | null;
}
interface Detail {
  workspace: WsRow; diagnostic: DiagRow | null; kits: KitRow[];
  assets: AssetRow[]; posts: PostRow[]; planItems: PlanItemRow[];
  ig: IgData | null; ig_stale?: boolean; is_admin?: boolean;
}

type Section = "overview" | "analise" | "identidade" | "posts" | "criar" | "planejamento" | "biblioteca" | "historico";

const WS_STATUSES = ["prospeccao", "amostras", "proposta", "negociacao", "contratado", "pausado", "encerrado"] as const;
const POST_STATUS = ["rascunho", "gerado", "revisao", "aprovado", "exportado", "publicado"] as const;
const ITEM_STATUS = ["ideia", "planejado", "producao", "arte_gerada", "revisao", "aprovado", "exportado", "publicado"] as const;
const FORMATOS = ["feed", "portrait", "story", "carousel", "reels_cover"] as const;
const FINALIDADES = ["elemento", "referencia", "composicao", "iluminacao", "identidade", "produto", "decidir"] as const;

const stLabel = (t: T, k: string) => (t.statuses as Record<string, string>)[k] ?? k;
const itLabel = (t: T, k: string) => (t.itemStatuses as Record<string, string>)[k] ?? k;

const fmtNum = (n: number | null | undefined) =>
  n == null ? "—" : n >= 1e6 ? `${(n / 1e6).toFixed(1).replace(".", ",")}M`
    : n >= 1e3 ? `${(n / 1e3).toFixed(1).replace(".0", "").replace(".", ",")}k` : String(n);

const initials = (nome: string) =>
  nome.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "S";

/** % de confiança da análise (alta/media/baixa). */
const CONF_PCT: Record<string, number> = { alta: 92, media: 72, baixa: 45 };

/** Extrai "8/10" ou "8,5" de um texto de avaliação → % */
function scorePct(v: unknown): number | null {
  if (typeof v !== "string") return null;
  const m = v.match(/(\d{1,2}(?:[.,]\d)?)\s*\/\s*10/) ?? v.match(/\b(\d{1,2}(?:[.,]\d)?)\b/);
  if (!m) return null;
  const n = parseFloat(m[1].replace(",", "."));
  return n > 0 && n <= 10 ? Math.round(n * 10) : null;
}

const textOf = (spec: ArtSpec | null, role: string): string => {
  for (const sl of spec?.slides ?? []) {
    const t = sl.layers.find((l) => l.type === "text" && l.role === role)?.text;
    if (t) return t;
  }
  return "";
};

const weekStart = (off: number) => {
  const d = new Date();
  d.setDate(d.getDate() + off * 7 - ((d.getDay() + 6) % 7));
  d.setHours(0, 0, 0, 0);
  return d;
};
const isoDay = (d: Date) => d.toISOString().slice(0, 10);
const WD_SHORT = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];
const MONTHS_SHORT = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const dayLabel = (iso: string) => {
  const dt = new Date(`${iso}T12:00:00`);
  return `${WD_SHORT[(dt.getDay() + 6) % 7]}, ${dt.getDate()} ${MONTHS_SHORT[dt.getMonth()]}`;
};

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
  const [batch, setBatch] = useState<{ total: number; done: number } | null>(null);
  const [error, setError] = useState("");
  const [paywallOpen, setPaywallOpen] = useState(false);
  const [hist, setHist] = useState<JobRow[] | null>(null);

  // criação de workspace
  const [newLead, setNewLead] = useState("");
  const [newNome, setNewNome] = useState("");
  const [newIg, setNewIg] = useState("");

  // geração de arte
  const [fmt, setFmt] = useState<string>("feed");
  const [artPrompt, setArtPrompt] = useState("");
  const [slidesN, setSlidesN] = useState(4);
  const [assistBusy, setAssistBusy] = useState<"tema" | "legenda" | null>(null);
  const [artCaption, setArtCaption] = useState<{ caption: string; hashtags: string } | null>(null);
  const [lastArt, setLastArt] = useState<PostRow | null>(null);
  const [capCopied, setCapCopied] = useState(false);
  const artJobRef = useRef<string | null>(null);
  const lastTemaRef = useRef<string | null>(null);

  // planejamento
  const [planWeeks, setPlanWeeks] = useState(1);
  const [planPerWeek, setPlanPerWeek] = useState(4);
  const [planBrief, setPlanBrief] = useState("");
  const [weekOff, setWeekOff] = useState(0);
  const [addOpen, setAddOpen] = useState(false);
  const [addDate, setAddDate] = useState("");
  const [addTema, setAddTema] = useState("");
  const [addDayIso, setAddDayIso] = useState<string | null>(null);
  const [copiedPlan, setCopiedPlan] = useState<string | null>(null);

  // referências visuais (compartilhadas pelos fluxos de criação)
  const [refs, setRefs] = useState<PostRef[]>([]);
  // Controles de criação (override por arte sobre o Brand Kit).
  const [artOpts, setArtOpts] = useState<{ textos: boolean; logo: "kit" | "sim" | "nao"; igrefs: boolean; human: "auto" | "priorizar" | "nunca" }>
    ({ textos: true, logo: "kit", igrefs: true, human: "auto" });

  // edição
  const [editPost, setEditPost] = useState<{ id: string; spec: ArtSpec; formato: string; images: string[]; refs: PostRef[]; versoes: { img: string; origem: string }[]; versaoAtual: number } | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  // Intelligent Layer Editor: elementos detectados + copiloto.
  const [elementos, setElementos] = useState<EditorElement[]>([]);
  const [selElemento, setSelElemento] = useState<string | null>(null);
  const [elementosBusy, setElementosBusy] = useState(false);
  const [extraindo, setExtraindo] = useState(false);
  const [copilotMsgs, setCopilotMsgs] = useState<{ de: "u" | "a"; txt: string; act?: CopilotAct }[]>([]);
  const [copilotBusy, setCopilotBusy] = useState(false);
  const [editandoCamada, setEditandoCamada] = useState(false);
  const [refineSeed, setRefineSeed] = useState("");
  const [viewPost, setViewPost] = useState<PostRow | null>(null);
  const [zoomUrl, setZoomUrl] = useState<string | null>(null);
  const [layerizing, setLayerizing] = useState(false);
  const [rateSel, setRateSel] = useState<string[]>([]);
  const [rateComment, setRateComment] = useState("");
  const [copied, setCopied] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [assetPerm, setAssetPerm] = useState<AssetRow["finalidade"]>("decidir");
  const [assetAi, setAssetAi] = useState(false);
  const [selKitId, setSelKitId] = useState("");
  const [delTarget, setDelTarget] = useState<{ kind: "kit" | "post"; id: string; versao?: number } | null>(null);
  const [kitJsonErr, setKitJsonErr] = useState("");
  const [logoInfo, setLogoInfo] = useState<{
    id: string; url: string; url_original: string | null; status: string;
    protegida: boolean; meta: Record<string, unknown>;
  } | null>(null);
  const logoFileRef = useRef<HTMLInputElement>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const batchRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const stopPoll = useCallback(() => {
    if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null; }
  }, []);
  const stopBatch = useCallback(() => {
    if (batchRef.current) { clearInterval(batchRef.current); batchRef.current = null; }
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
      // Logo ativa vem dos assets (estado vivo — aprovação/substituição
      // não dependem de regerar o Brand Kit).
      const lr = await fetch(`/api/social/logo?workspaceId=${id}`);
      const lj = await lr.json().catch(() => null);
      setLogoInfo(lj?.logo ? { ...lj.logo, meta: lj.logo.meta ?? {} } : null);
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
    setEditPost(null); setViewPost(null); setError(""); setHist(null); setSection("overview");
    setRefs([]); setLastArt(null); setArtCaption(null); lastTemaRef.current = null;
    if (wsId) void loadDetail(wsId);
  }, [wsId, loadDetail]);

  useEffect(() => () => { stopPoll(); stopBatch(); }, [stopPoll, stopBatch]);

  // Histórico carrega sob demanda.
  useEffect(() => {
    if (section !== "historico" || !wsId || hist !== null) return;
    void (async () => {
      try {
        const r = await fetch(`/api/social/jobs?workspaceId=${wsId}`);
        const j = await r.json();
        if (Array.isArray(j.jobs)) setHist(j.jobs);
        else setHist([]);
      } catch { setHist([]); }
    })();
  }, [section, wsId, hist]);

  // ── jobs ──────────────────────────────────────────────────

  const refreshEditPost = useCallback(async (postId: string) => {
    try {
      const r = await fetch(`/api/social/posts?id=${postId}`);
      const j = await r.json();
      if (r.ok && j.post?.spec) {
        const vers = versoesFromMeta(j.post.meta);
        setEditPost((p) => p && p.id === postId
          ? { ...p, spec: j.post.spec as ArtSpec, images: j.post.images ?? p.images,
              versoes: vers.list, versaoAtual: vers.atual }
          : p);
      }
    } catch { /* mantém */ }
  }, []);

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
          if (artJobRef.current === jobId) {
            artJobRef.current = null;
            void (async () => {
              try {
                const pr = await fetch(`/api/social/posts?workspaceId=${wsId}`);
                const pj = await pr.json().catch(() => null);
                const newest = (pj?.posts ?? [])[0] as PostRow | undefined;
                if (newest?.images?.length) setLastArt(newest);
              } catch { /* mantém */ }
            })();
          }
          if (editPost) void refreshEditPost(editPost.id);
          setHist(null);
        } else if (j.job.status === "error") {
          stopPoll(); setJob(null); setBusy(false);
          setError(j.job.erro || t.fail);
          setHist(null);
        }
      } catch { /* retry no próximo tick */ }
    }, 2500);
  }, [stopPoll, wsId, loadDetail, editPost, refreshEditPost, t.fail]);

  const prefModo = String(d?.workspace?.preferencias?.modo_qualidade ?? "premium");

  const startJob = useCallback(async (url: string, body: Record<string, unknown>) => {
    setBusy(true); setError("");
    try {
      // O modo de geração é preferência do espaço e vale para todos os
      // fluxos (amostras, avulsa, carrossel, planejamento, refine, variação).
      const payload = url === "/api/social/posts" && !body.modo
        ? { ...body, modo: prefModo } : body;
      const r = await fetch(url, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
      });
      const j = await r.json();
      if (!r.ok) {
        if (isCreditsError(String(j.error ?? ""))) { setError("__credits"); setPaywallOpen(true); }
        else setError(typeof j.error === "string" ? j.error : t.fail);
        setBusy(false);
        return null;
      }
      setJob({ id: j.jobId, status: "running", progresso: 1, etapa: null, erro: null, tipo: "" });
      poll(String(j.jobId));
      return String(j.jobId);
    } catch {
      setError(t.fail); setBusy(false);
      return null;
    }
  }, [poll, prefModo, t.fail]);

  /** Assistentes de texto (tema/legenda) — 1 crédito por geração. */
  const assist = useCallback(async (kind: "tema" | "legenda") => {
    if (!wsId || assistBusy) return;
    setAssistBusy(kind); setError("");
    try {
      const r = await fetch("/api/social/assist", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workspaceId: wsId, kind,
          hint: artPrompt || undefined,
          previous: kind === "tema"
            ? (artPrompt && artPrompt === lastTemaRef.current ? artPrompt : undefined)
            : (artCaption ? `${artCaption.caption}\n\n${artCaption.hashtags}` : undefined),
        }),
      });
      const j = await r.json().catch(() => null);
      if (!r.ok) {
        if (isCreditsError(String(j?.error ?? ""))) { setError("__credits"); setPaywallOpen(true); }
        else setError(String(j?.error ?? t.fail));
        return;
      }
      if (kind === "tema") {
        const text = [j.tema, j.briefing].filter(Boolean).join(" — ");
        if (text) { setArtPrompt(text); lastTemaRef.current = text; }
      } else if (j.caption) {
        setArtCaption({ caption: String(j.caption), hashtags: String(j.hashtags ?? "") });
        setCapCopied(false);
      }
    } catch { setError(t.fail); } finally { setAssistBusy(null); }
  }, [wsId, assistBusy, artPrompt, artCaption, t.fail]);

  /** "Gerar artes da semana": um job por item pendente, progresso agregado. */
  const genWeekArts = useCallback(async (items: PlanItemRow[], pendingRefs: PostRef[] = []) => {
    const pending = items.filter((i) => !i.post_id && ["ideia", "planejado"].includes(i.status));
    if (!pending.length || !wsId) return;
    setBusy(true); setError("");
    const ids: string[] = [];
    for (const i of pending) {
      try {
        const r = await fetch("/api/social/posts", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            workspaceId: wsId, formato: i.formato, count: 1, planItemId: i.id,
            modo: prefModo,
            ...(pendingRefs.length ? { refs: pendingRefs } : {}),
          }),
        });
        const j = await r.json();
        if (r.ok && j.jobId) ids.push(String(j.jobId));
        else if (isCreditsError(String(j.error ?? ""))) { setError("__credits"); setPaywallOpen(true); break; }
      } catch { /* segue com os demais */ }
    }
    if (!ids.length) { setBusy(false); return; }
    setBatch({ total: ids.length, done: 0 });
    stopBatch();
    batchRef.current = setInterval(async () => {
      let done = 0, failed = 0;
      for (const id of ids) {
        try {
          const r = await fetch(`/api/social/jobs?id=${id}`);
          const j = await r.json();
          if (j.job?.status === "done") done++;
          else if (j.job?.status === "error") { done++; failed++; }
        } catch { /* ignora */ }
      }
      setBatch({ total: ids.length, done });
      if (done >= ids.length) {
        stopBatch(); setBatch(null); setBusy(false);
        if (failed) setError(t.fail);
        void loadDetail(wsId);
        setHist(null);
      }
    }, 3000);
  }, [wsId, prefModo, stopBatch, loadDetail, t.fail]);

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
      const specEdit = j.post?.meta?.spec_editavel;
      const spec = specEdit ?? j.post?.spec;
      if (r.ok && spec) {
        const vers = versoesFromMeta(j.post.meta);
        setEditPost({
          id: post.id, spec: spec as ArtSpec, formato: post.formato,
          images: j.post.images ?? post.images,
          refs: (Array.isArray(j.post.meta?.refs) ? j.post.meta.refs : []) as PostRef[],
          versoes: vers.list, versaoAtual: vers.atual,
        });
        setSavedAt(null);
        setElementos([]); setSelElemento(null); setCopilotMsgs([]);
        setSection("criar");
        setViewPost(null);
      } else setError(t.fail);
    } finally { setBusy(false); }
  }

  // ── Intelligent Layer Editor ─────────────────────────────
  // "Identificar elementos": analyzer multimodal → árvore de
  // elementos cacheada no post (cobrança social_text só na 1ª vez).
  async function identificarElementos() {
    if (!editPost) return;
    setElementosBusy(true); setError("");
    try {
      const r = await fetch("/api/social/editor/analyze", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ postId: editPost.id }),
      });
      const j = await r.json();
      if (!r.ok) { setError(typeof j.error === "string" ? j.error : t.fail); return; }
      setElementos(Array.isArray(j.analise?.elementos) ? j.analise.elementos : []);
    } finally { setElementosBusy(false); }
  }

  const pushCopilot = (de: "u" | "a", txt: string, act?: CopilotAct) =>
    setCopilotMsgs((m) => [...m, { de, txt, act }].slice(-12));

  // "Extrair elemento(s)": elemento(s) → camada(s) editável(eis) +
  // fundo reconstruído generativamente (1 crédito social_post por
  // chamada — grupo sai numa única remoção). Avisos honestos da rota
  // (fundo não recuperado, contorno ignorado) aparecem no copiloto.
  async function extrairElemento(ids: string[]) {
    if (!editPost || !ids.length) return;
    setExtraindo(true); setError("");
    try {
      const r = await fetch("/api/social/editor/extract", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ postId: editPost.id, elementoIds: ids }),
      });
      const j = await r.json();
      if (!r.ok) { setError(typeof j.error === "string" ? j.error : t.fail); return; }
      const spec = j.post?.meta?.spec_editavel;
      if (spec) setEditPost((p) => (p ? { ...p, spec: spec as ArtSpec } : p));
      setSelElemento(null);
      if (j.aviso) pushCopilot("a", String(j.aviso));
      if (wsId) void loadDetail(wsId);
    } finally { setExtraindo(false); }
  }

  // Ação sugerida pelo copiloto (extração de elemento rasterizado ou
  // instrução generativa) — dispara só no clique do usuário.
  function copilotAct(act: CopilotAct) {
    if (act.kind === "extract") void extrairElemento(act.ids);
    else setRefineSeed(act.instrucao);
  }

  // Design Copilot: pedido → comandos tipados aplicados como
  // transação (undoável); propostas de extração/generativo viram
  // botões — o copiloto nunca afirma sucesso que não aconteceu.
  async function copilotSend(msg: string, ctx?: CopilotCtx) {
    if (!editPost) return;
    setCopilotBusy(true);
    pushCopilot("u", msg);
    try {
      const r = await fetch("/api/social/editor/copilot", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          postId: editPost.id, spec: editPost.spec,
          slideIdx: ctx?.slideIdx ?? 0,
          selecao: ctx?.selecao,
          mensagem: msg, elementos: elementos.slice(0, 20),
          historico: copilotMsgs.slice(-6),
        }),
      });
      const j = await r.json();
      if (!r.ok) {
        pushCopilot("a", typeof j.error === "string" ? j.error : t.fail);
        return;
      }
      let reply = String(j.mensagem ?? "");
      if (Array.isArray(j.ignorados) && j.ignorados.length) {
        reply += ` (${t.coSkipped}: ${j.ignorados.slice(0, 3).join(", ")})`;
      }
      pushCopilot("a", reply);
      if (Array.isArray(j.comandos) && j.comandos.length) {
        const res = applyCommands(editPost.spec, j.comandos);
        setEditPost((p) => (p ? { ...p, spec: res.spec } : p));
      }
      // Generativo: preenche a barra "Peça uma edição" — o usuário
      // revisa e confirma (é aí que ocorre a cobrança).
      if (j.generativo?.instrucao) {
        pushCopilot("a", `${t.coGen} ${j.generativo.instrucao}`, {
          kind: "gen", instrucao: j.generativo.instrucao, label: t.coActGen,
        });
        setRefineSeed(j.generativo.instrucao);
      }
    } finally { setCopilotBusy(false); }
  }

  // Edição generativa isolada de camada raster (1 crédito social_post).
  async function editarCamada(layerId: string, instrucao: string) {
    if (!editPost) return;
    setEditandoCamada(true); setError("");
    try {
      const r = await fetch("/api/social/editor/layer-edit", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ postId: editPost.id, layerId, instrucao }),
      });
      const j = await r.json();
      if (!r.ok) { setError(typeof j.error === "string" ? j.error : t.fail); return; }
      if (j.spec) setEditPost((p) => (p ? { ...p, spec: j.spec as ArtSpec } : p));
      if (wsId) void loadDetail(wsId);
    } finally { setEditandoCamada(false); }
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
      setSavedAt(Date.now());
      if (wsId) void loadDetail(wsId);
    } finally { setSaving(false); }
  }

  async function patchPost(id: string, patch: Record<string, unknown>) {
    const r = await fetch("/api/social/posts", {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, ...patch }),
    });
    if (r.ok && wsId) void loadDetail(wsId);
    return r;
  }

  async function ratePost(id: string, nota: string, comentario?: string) {
    const r = await patchPost(id, { avaliacao: nota, avaliacao_motivos: rateSel,
      ...(comentario?.trim() ? { avaliacao_comentario: comentario.trim().slice(0, 400) } : {}) });
    if (r.ok) setViewPost((p) => p && p.id === id
      ? { ...p, meta: { ...(p.meta ?? {}), avaliacao_humana: {
          nota, motivos: rateSel,
          ...(comentario?.trim() ? { comentario: comentario.trim().slice(0, 400) } : {}),
        } } } : p);
  }

  // "Tornar editável" — Ideogram Layerize separa os textos da arte
  // gerada e grava a versão editável em meta.spec_editavel (a arte
  // original nunca é substituída).
  async function makeEditable(post: PostRow) {
    setLayerizing(true); setError("");
    try {
      const r = await fetch("/api/social/layerize", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ postId: post.id }),
      });
      const j = await r.json();
      if (!r.ok) { setError(typeof j.error === "string" ? j.error : t.fail); return; }
      const upd = j.post as PostRow | undefined;
      if (upd) setViewPost(upd);
      if (upd?.meta?.spec_editavel) void openEditor(upd);
      if (wsId) void loadDetail(wsId);
    } finally { setLayerizing(false); }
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
    if (r.ok) { setSelKitId(""); setDelTarget(null); }
    if (wsId) void loadDetail(wsId);
  }

  /** Edita UM campo do kit (cor, fonte...) sem regenerar o guia —
   * PATCH com o objeto kit atualizado (merge profundo por path). */
  async function patchKitField(path: string[], value: string) {
    if (!kit) return;
    const next = JSON.parse(JSON.stringify(kit.kit)) as Record<string, unknown>;
    let cur = next;
    for (const k of path.slice(0, -1)) {
      if (typeof cur[k] !== "object" || !cur[k]) cur[k] = {};
      cur = cur[k] as Record<string, unknown>;
    }
    cur[path[path.length - 1]] = value;
    // Fonte única de verdade: papel de cor editado vai também para a
    // proposta vigente — normalizeKitCores re-deriva os campos legados
    // dela; editar só o legado seria sobrescrito na próxima leitura.
    if (path[0] === "cores" && path.length === 2) {
      const cores = next.cores as Record<string, unknown> | undefined;
      const props = Array.isArray(cores?.propostas) ? cores!.propostas as Record<string, unknown>[] : [];
      if (props.length) {
        const idx = Math.min(Math.max(
          Number(cores?.selecionada) || Number(cores?.recomendada) || 0, 0), props.length - 1);
        const pc = props[idx]?.cores;
        if (pc && typeof pc === "object" && !Array.isArray(pc)) {
          (pc as Record<string, unknown>)[path[1]] = value;
        }
      }
    }
    await fetch("/api/social/brandkit", {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: kit.id, kit: next }),
    });
    if (wsId) void loadDetail(wsId);
  }

  /** Persiste um bloco inteiro do kit (ex.: `fontes` do TypoStudio)
   * num único PATCH — sem regenerar o guia. */
  async function patchKitBlock(key: string, value: unknown) {
    if (!kit) return;
    const next = JSON.parse(JSON.stringify(kit.kit)) as Record<string, unknown>;
    next[key] = value;
    await fetch("/api/social/brandkit", {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: kit.id, kit: next }),
    });
    if (wsId) void loadDetail(wsId);
  }

  /** Editor avançado: qualquer seção do kit editável via JSON validado
   * — cobre paleta, combinações, tipografia, direções, tom e restrições
   * sem regenerar por IA. */
  async function saveKitJson(raw: string) {
    if (!kit) return;
    setKitJsonErr("");
    try {
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      if (!parsed || typeof parsed !== "object" || !parsed.cores) {
        setKitJsonErr("JSON inválido — o kit precisa ter ao menos a chave \"cores\".");
        return;
      }
      await fetch("/api/social/brandkit", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: kit.id, kit: parsed }),
      });
      if (wsId) void loadDetail(wsId);
    } catch {
      setKitJsonErr("JSON mal formado — verifique vírgulas e aspas.");
    }
  }

  // ── logotipo da marca ─────────────────────────────────────

  async function logoAction(action: string, extra?: Record<string, unknown>) {
    if (!d) return;
    setBusy(true); setError("");
    try {
      const r = await fetch("/api/social/logo", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workspaceId: d.workspace.id, action, ...extra }),
      });
      const j = await r.json();
      if (!r.ok) { setError(typeof j.error === "string" ? j.error : t.fail); return; }
      setLogoInfo(j.logo ? { ...j.logo, meta: j.logo.meta ?? {} } : null);
      if (typeof j.error === "string") setError(j.error); // "não encontrada"
      // Restauração V3 pós-discover não rodou — motivo visível (nunca mudo).
      if (typeof j.restauracao === "string") setError(`Restauração por IA não concluída: ${j.restauracao}`);
    } finally { setBusy(false); }
  }

  async function uploadLogo(file: File) {
    if (!d) return;
    setBusy(true); setError("");
    try {
      const form = new FormData();
      form.append("file", file);
      const up = await fetch("/api/studio/upload", { method: "POST", body: form });
      const j = await up.json();
      if (!up.ok || !j.url) { setError(typeof j.error === "string" ? j.error : t.fail); return; }
      await logoAction("upload", { url: j.url });
    } finally { setBusy(false); }
  }

  async function removePost(id: string) {
    const r = await fetch("/api/social/posts", {
      method: "DELETE", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    if (r.ok) { setDelTarget(null); setViewPost(null); }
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

  async function regenItem(id: string, kind: "item" | "caption" = "item") {
    setBusy(true);
    try {
      const res = await fetch("/api/social/plans", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ itemId: id, regen: kind }),
      });
      const j = await res.json().catch(() => null);
      if (!res.ok) setError(String(j?.error ?? t.fail));
    } finally { setBusy(false); }
    if (wsId) void loadDetail(wsId);
  }

  /** Compartilha o post — nativo (arquivo) quando suportado, senão a rede. */
  async function shareArt(post: PostRow, net: "wa" | "ig" | "tk" | "native") {
    const text = `${post.caption ?? ""}${post.hashtags ? `\n\n${post.hashtags}` : ""}`.trim();
    const url = post.images?.[0] ?? "";
    if (net === "native") {
      try {
        const buf = await fetch(url).then((r) => r.blob());
        const file = new File([buf], "arte.png", { type: buf.type || "image/png" });
        if (navigator.canShare?.({ files: [file] })) {
          await navigator.share({ files: [file], text, title: post.objetivo ?? "" });
          return;
        }
      } catch { /* cai no fallback */ }
      net = "wa"; // sem share nativo → WhatsApp com a legenda
    }
    if (net === "wa") window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank");
    else {
      void navigator.clipboard.writeText(text);
      window.open(net === "tk" ? "https://www.tiktok.com/upload" : "https://www.instagram.com/", "_blank");
    }
  }

  async function addPlanItem(dateOverride?: string) {
    const date = dateOverride ?? addDate;
    if (!wsId || !date || addTema.trim().length < 2) return;
    setBusy(true);
    try {
      const res = await fetch("/api/social/plans", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workspaceId: wsId, item: { data: date, tema: addTema.trim(), formato: fmt } }),
      });
      const j = await res.json().catch(() => null);
      if (!res.ok) { setError(String(j?.error ?? t.fail)); return; }
      setAddOpen(false); setAddDayIso(null); setAddTema(""); setAddDate("");
      void loadDetail(wsId);
    } finally { setBusy(false); }
  }

  // ── derivados ──────────────────────────────────────────────

  const ws = d?.workspace ?? list.find((w) => w.id === wsId) ?? null;
  const kit = (d?.kits.find((k) => k.id === selKitId)
    ?? d?.kits.find((k) => k.status === "aprovado") ?? d?.kits[0]) ?? null;
  const kitCores = (kit?.kit.cores ?? null) as Record<string, unknown> | null;
  const kitFontes = (kit?.kit.fontes ?? null) as Record<string, unknown> | null;
  const kitTom = (kit?.kit.tom_voz ?? null) as Record<string, unknown> | null;
  const kitDa = (kit?.kit.direcao_arte ?? null) as Record<string, unknown> | null;
  const kitLogo = (kit?.kit.logo ?? null) as Record<string, unknown> | null;
  const diag = d?.diagnostic?.conteudo ?? null;
  const samplePosts = (d?.posts ?? []).filter((p) => p.tipo === "amostra" || String(p.tipo ?? "").startsWith("amostra"));
  const upcoming = (d?.planItems ?? []).filter((i) => ["ideia", "planejado", "producao"].includes(i.status));
  const assetImages = (d?.assets ?? []).filter((a) => a.tipo !== "video").map((a) => a.url);
  const igImgs = (d?.ig?.media?.images ?? []).filter(Boolean);
  const moodImgs = [...igImgs, ...assetImages].slice(0, 6);
  const variations = editPost
    ? (d?.posts ?? []).filter((p) => p.meta?.variacao_de === editPost.id)
    : [];
  const refSources: RefSources = {
    library: (d?.assets ?? []).filter((a) => a.tipo !== "video")
      .map((a) => ({ url: a.url, finalidade: a.finalidade, permite_ia: a.permite_ia, nome: a.nome })),
    instagram: igImgs,
    // Artes geradas + imagens já usadas como referência em posts anteriores.
    arts: [...new Set([
      ...(d?.posts ?? []).flatMap((p) => p.images),
      ...(d?.posts ?? []).flatMap((p) =>
        Array.isArray(p.meta?.refs) ? (p.meta.refs as PostRef[]).map((r) => r.url) : []),
    ])].filter(Boolean),
  };

  const wk = weekStart(weekOff);
  const weekDays = Array.from({ length: 7 }, (_, i) => { const dd = new Date(wk); dd.setDate(wk.getDate() + i); return dd; });
  const weekIso = new Set(weekDays.map(isoDay));
  const weekItems = (d?.planItems ?? []).filter((i) => weekIso.has(i.data));
  const objetivoGroups = new Map<string, number>();
  for (const i of weekItems) {
    const k = (i.objetivo ?? i.pilar ?? "outros").split(" ")[0].toLowerCase();
    objetivoGroups.set(k, (objetivoGroups.get(k) ?? 0) + 1);
  }

  const secTitle: Record<Section, { ti: string; de: string }> = {
    overview: { ti: t.pgOverviewT, de: t.pgOverviewD },
    analise: { ti: t.pgAnaliseT, de: t.pgAnaliseD },
    identidade: { ti: t.pgKitT, de: t.pgKitD },
    posts: { ti: t.pgPostsT, de: t.pgPostsD },
    criar: { ti: t.pgEditorT, de: t.pgEditorD },
    planejamento: { ti: t.pgPlanT, de: t.pgPlanD },
    biblioteca: { ti: t.pgBibT, de: t.pgBibD },
    historico: { ti: t.pgHistT, de: t.pgHistD },
  };

  const NAV: { id: Section; Icon: LucideIcon; label: string }[] = [
    { id: "overview", Icon: LayoutGrid, label: t.secOverview },
    { id: "analise", Icon: FileText, label: t.navLead },
    { id: "identidade", Icon: Palette, label: t.navKit },
    { id: "posts", Icon: ImagePlus, label: t.navSamples },
    { id: "planejamento", Icon: CalendarDays, label: t.navPlanW },
    { id: "criar", Icon: Brush, label: t.secCriar },
    { id: "biblioteca", Icon: Layers, label: t.navMateriais },
    { id: "historico", Icon: BarChart3, label: t.navHistorico },
  ];

  const scrollTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });

  const runningBar = (job || batch) && (
    <div className="so-progress">
      <Loader2 size={14} className="spin" />
      <span>
        {batch ? `${t.genWeekArts} · ${batch.done}/${batch.total}`
          : `${job?.etapa || t.working} ${job?.progresso ? `· ${Math.round(job.progresso)}%` : ""}`}
      </span>
    </div>
  );

  /** Selo contextual do hero por seção/estado. */
  function heroBadge() {
    if (section === "analise" && diag) return <span className="so-badge ok"><BadgeCheck size={12} /> {t.badgeDone}</span>;
    if (section === "identidade" && kit) {
      // "Pronto" exige zero erros técnicos — a autoavaliação do modelo
      // não cobre contraste/paleta/função inválidos.
      const crit = ((kit.kit._validacao as { problema: string }[] | undefined) ?? [])
        .filter((v) => /contraste|fora da paleta|hex inv|ausente|fora do|não existe|itálico|fundo|inváli|luminância|ilegível|vazio/i.test(v.problema)).length;
      if (kit.status === "aprovado")
        return <span className="so-badge ok"><BadgeCheck size={12} /> {t.badgeKitOk}</span>;
      return crit
        ? <span className="so-badge warn"><AlertTriangle size={12} /> {t.badgeKitReview ?? "Guia com pontos a revisar"}</span>
        : <span className="so-badge info"><BadgeCheck size={12} /> {t.badgeKitReady}</span>;
    }
    if (section === "posts" && samplePosts.length) {
      return <span className="so-badge ok"><BadgeCheck size={12} /> {t.badgeSamples.replace("{n}", String(samplePosts.length))}</span>;
    }
    if (section === "planejamento") {
      return <>
        {ws?.status === "contratado" && <span className="so-badge ok"><BadgeCheck size={12} /> {t.badgeContract}</span>}
        <span className="so-badge violet"><Sparkles size={11} /> {t.badgeSmActive}</span>
      </>;
    }
    return null;
  }

  /** Ações principais do hero por seção. */
  function heroActions() {
    if (!ws) return null;
    const acts: ReactNode[] = [];
    if (section === "analise") {
      acts.push(
        <button key="a" className="button button-glass" disabled={busy}
          onClick={() => void startJob("/api/social/analyze", { workspaceId: ws.id })}>
          <RefreshCw size={13} /> {diag ? t.reanalyze : t.analyzeBtn}
        </button>,
        <button key="b" className="button" disabled={busy || !diag} title={diag ? "" : t.needDiag}
          onClick={() => void startJob("/api/social/brandkit", { workspaceId: ws.id })}>
          <Sparkles size={13} /> {t.genGuide}
        </button>,
      );
    } else if (section === "identidade" && kit) {
      acts.push(
        <button key="a" className="button button-glass" disabled={busy}
          onClick={() => void startJob("/api/social/brandkit", { workspaceId: ws.id })}>
          <RefreshCw size={13} /> {t.genAlt}
        </button>,
      );
      if (kit.status !== "aprovado") {
        acts.push(
          <button key="b" className="button" onClick={async () => {
            await fetch("/api/social/brandkit", {
              method: "PATCH", headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ id: kit.id, status: "aprovado" }),
            });
            void loadDetail(ws.id);
          }}><Check size={13} /> {t.kitApprove}</button>,
        );
      }
    } else if (section === "posts") {
      acts.push(
        <button key="a" className="button" disabled={busy || !kit} title={kit ? "" : t.needKit}
          onClick={() => void startJob("/api/social/posts", { workspaceId: ws.id, tipoPost: "amostra", count: 2, formato: "feed", ...(refs.length ? { refs } : {}) })}>
          <Sparkles size={13} /> {t.genNewSamples}
        </button>,
      );
    }
    return acts;
  }

  // ── render ─────────────────────────────────────────────────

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
                      <span className="so-space-avatar">
                        {w.avatar
                          // eslint-disable-next-line @next/next/no-img-element
                          ? <img src={w.avatar} alt="" />
                          : <Store size={14} />}
                      </span>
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
        <div className="so-shell">
          {/* ── Navegação lateral ── */}
          <aside className="so-side">
            {NAV.map(({ id, Icon, label }) => (
              <button key={id} className={`so-side-btn ${section === id ? "on" : ""}`}
                onClick={() => setSection(id)}>
                <Icon size={14} /> {label}
              </button>
            ))}
          </aside>

          <div className="so-main">
            {/* ── Header da página ── */}
            <div className="so-pagehead">
              <div className="so-pagehead-txt">
                <span className="so-eyebrow">{t.eyebrow}</span>
                <h2>{secTitle[section].ti}</h2>
                <p>{secTitle[section].de}</p>
              </div>
              <div className="so-deco" aria-hidden>
                <span className="so-deco-card a"><Instagram size={22} /></span>
                <span className="so-deco-card b"><BarChart3 size={20} /></span>
                <span className="so-deco-card c"><Sparkles size={18} /></span>
              </div>
            </div>

            {/* ── Hero da marca ── */}
            <div className="so-hero">
              <button className="pe-reset" onClick={() => setWsId("")} title={t.back}>
                <ChevronLeft size={15} />
              </button>
              <span className="so-hero-avatar">
                {d?.ig?.perfil?.foto
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={d.ig.perfil.foto} alt={ws.nome} />
                  : <Store size={17} />}
              </span>
              <div className="so-hero-info">
                <strong>{ws.nome}</strong>
                <span>{ws.instagram ? `@${ws.instagram}` : ""}{diag?.nicho ? ` · ${String(diag.nicho)}` : ""}</span>
              </div>
              {heroBadge()}
              <div className="so-hero-acts">
                {heroActions()}
                <select className="so-status" value={ws.status}
                  onChange={(e) => void patchWorkspace({ status: e.target.value })}>
                  {WS_STATUSES.map((k) => <option key={k} value={k}>{stLabel(t, k)}</option>)}
                </select>
                <select className="so-switch" value={wsId} onChange={(e) => setWsId(e.target.value)}>
                  {list.map((w) => <option key={w.id} value={w.id}>{w.nome}</option>)}
                </select>
              </div>
            </div>

            {runningBar}
            {error === "__credits" && <OutOfCredits onPaid={() => setError("")} loc={loc} lang={lang} trial={trial} expired={trial && !dailyActive} />}
            {error && error !== "__credits" && <p className="form-error">{error}</p>}

            {/* ── VISÃO GERAL ── */}
            {section === "overview" && d && (
              <div className="so-grid">
                {/* Marca — personalizada com os dados do Instagram raspados
                    na busca (ig_cache), sem depender da análise. */}
                {d.ig?.perfil && (
                  <div className="so-card so-brand">
                    <div className="so-ig-head">
                      {d.ig.perfil.foto
                        // eslint-disable-next-line @next/next/no-img-element
                        ? <img className="so-ig-pic lg" src={d.ig.perfil.foto} alt={ws.nome} />
                        : <span className="so-ig-pic lg so-ig-mono">{initials(ws.nome)}</span>}
                      <div className="so-ig-id">
                        <strong>{ws.nome}</strong>
                        <span>
                          {ws.instagram ? `@${ws.instagram}` : ""}
                          {d.ig.perfil.verificado ? " ✓" : ""}
                          {d.ig.perfil.categoria ? ` · ${d.ig.perfil.categoria}` : ""}
                        </span>
                        {d.ig.perfil.bio && <p>{d.ig.perfil.bio}</p>}
                      </div>
                      {ws.instagram && (
                        <a className="so-taglink" href={`https://instagram.com/${ws.instagram}`} target="_blank" rel="noreferrer">
                          {t.openIg} ↗
                        </a>
                      )}
                    </div>
                    <div className="so-ig-stats">
                      <div><strong>{fmtNum(d.ig.perfil.seguidores)}</strong><span>{t.folwers}</span></div>
                      {d.ig.perfil.seguindo != null && <div><strong>{fmtNum(d.ig.perfil.seguindo)}</strong><span>{t.folwing}</span></div>}
                      <div><strong>{fmtNum(d.ig.perfil.posts)}</strong><span>{t.postsLbl}</span></div>
                    </div>
                    {igImgs.length > 0 && (
                      <div className="so-ig-thumbs">
                        {igImgs.slice(0, 5).map((u, i) => (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img key={i} src={u} alt="" loading="lazy" />
                        ))}
                      </div>
                    )}
                    {d.ig_stale ? <p className="so-muted" style={{ fontSize: 11, margin: "6px 0 0" }}>{t.igStale}</p> : null}
                  </div>
                )}
                <div className="so-card">
                  <h4><FileText size={14} /> {t.analyzeTitle}</h4>
                  <p>{diag ? t.analyzeDone : t.analyzeDesc}</p>
                  <button className="st-btn st-btn-primary sm" disabled={busy}
                    onClick={() => void startJob("/api/social/analyze", { workspaceId: ws.id })}>
                    {diag ? <RefreshCw size={13} /> : <Sparkles size={13} />}
                    {diag ? t.reanalyze : t.analyzeBtn}
                  </button>
                  {diag && <button className="so-link" onClick={() => setSection("analise")}>{t.seeAnalysis} <ArrowRight size={12} /></button>}
                </div>
                <div className="so-card">
                  <h4><Palette size={14} /> {t.kitTitle}</h4>
                  <p>{kit ? `${t.kitVersion} v${kit.versao} · ${((t.kitStatuses as Record<string, string>)[kit.status]) ?? kit.status}` : t.kitDesc}</p>
                  <button className="st-btn st-btn-primary sm" disabled={busy || !diag}
                    title={diag ? "" : t.needDiag}
                    onClick={() => void startJob("/api/social/brandkit", { workspaceId: ws.id })}>
                    <Palette size={13} /> {kit ? t.kitRegen : t.kitBtn}
                  </button>
                  {kit && <button className="so-link" onClick={() => setSection("identidade")}>{t.seeKit} <ArrowRight size={12} /></button>}
                </div>
                <div className="so-card">
                  <h4><ImagePlus size={14} /> {t.samplesTitle}</h4>
                  <p>{samplePosts.length ? t.samplesDone.replace("{n}", String(samplePosts.length)) : t.samplesDesc}</p>
                  <button className="st-btn st-btn-primary sm" disabled={busy || !kit}
                    title={kit ? "" : t.needKit}
                    onClick={() => void startJob("/api/social/posts", { workspaceId: ws.id, tipoPost: "amostra", count: 2, formato: "feed", ...(refs.length ? { refs } : {}) })}>
                    <ImagePlus size={13} /> {t.samplesBtn}
                  </button>
                  {samplePosts.length > 0 && <button className="so-link" onClick={() => setSection("posts")}>{t.seePosts} <ArrowRight size={12} /></button>}
                </div>
                <div className="so-card">
                  <h4><CalendarDays size={14} /> {t.planTitle}</h4>
                  <p>{upcoming.length ? t.planDone.replace("{n}", String(upcoming.length)) : t.planDesc}</p>
                  <button className="st-btn st-btn-primary sm" disabled={busy}
                    onClick={() => setSection("planejamento")}>
                    <CalendarDays size={13} /> {t.planBtn}
                  </button>
                </div>
                <div className="so-card">
                  <h4><Brush size={14} /> {t.artTitle}</h4>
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

            {/* ── ANÁLISE DO LEAD ── */}
            {section === "analise" && (
              !diag ? (
                <div className="so-empty sm">
                  <FileText size={20} />
                  <p>{t.analyzeDesc}</p>
                  <button className="st-btn st-btn-primary" disabled={busy}
                    onClick={() => void startJob("/api/social/analyze", { workspaceId: ws.id })}>
                    <Sparkles size={14} /> {t.analyzeBtn}
                  </button>
                </div>
              ) : (
                <>
                  <div className="so-tabs">
                    {(["resumo", "instagram", "visual", "oportunidades", "publico"] as const).map((k) => (
                      <button key={k} className="so-tab" onClick={() => scrollTo(`so-a-${k}`)}>
                        {{ resumo: t.tabResumo, instagram: t.tabInstagram, visual: t.tabVisual, oportunidades: t.tabOpport, publico: t.tabPublico }[k]}
                      </button>
                    ))}
                  </div>

                  <div className="so-an-grid">
                    {/* Diagnóstico do negócio */}
                    <section className="so-c" id="so-a-resumo">
                      <h4><FileText size={14} /> {t.diagBiz}<span className="so-tag">{t.tabResumo}</span></h4>
                      <div className="so-fields">
                        <FieldRow Icon={FileText} label={t.fSobre} v={diag.resumo} />
                        <FieldRow Icon={Target} label={t.dNicho} v={diag.nicho} />
                        <FieldRow Icon={Megaphone} label={t.fPosicion} v={diag.posicionamento_recomendado ?? diag.posicionamento_atual} />
                        <FieldRow Icon={Users} label={t.fPublicoEst} v={diag.publico_alvo} />
                        <FieldRow Icon={Type} label={t.fTomVozF} v={diag.tom_atual} />
                      </div>
                      <div className="so-two">
                        {Array.isArray(diag.pontos_fortes) && (
                          <div className="so-mini">
                            <em className="ok">{t.dFortes}</em>
                            <ul className="so-checklist">
                              {(diag.pontos_fortes as unknown[]).slice(0, 6).map((x, i) => (
                                <li key={i}><Check size={12} /> {String(x)}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                        {Array.isArray(diag.pontos_melhoria) && (
                          <div className="so-mini">
                            <em className="warn">{t.dMelhoria}</em>
                            <ul className="so-warnlist">
                              {(diag.pontos_melhoria as unknown[]).slice(0, 6).map((x, i) => (
                                <li key={i}><AlertTriangle size={12} /> {String(x)}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                    </section>

                    {/* Instagram da marca */}
                    <section className="so-c" id="so-a-instagram">
                      <h4><Instagram size={14} /> {t.igCard}
                        {ws.instagram && (
                          <a className="so-taglink" href={`https://instagram.com/${ws.instagram}`} target="_blank" rel="noreferrer">
                            {t.openIg} ↗
                          </a>
                        )}
                      </h4>
                      {d?.ig?.perfil ? (
                        <>
                          <div className="so-ig-head">
                            {d.ig.perfil.foto
                              // eslint-disable-next-line @next/next/no-img-element
                              ? <img className="so-ig-pic" src={d.ig.perfil.foto} alt="" />
                              : <span className="so-ig-pic so-ig-mono">{initials(ws.nome)}</span>}
                            <div className="so-ig-id">
                              <strong>@{ws.instagram}{d.ig.perfil.verificado ? " ✓" : ""}</strong>
                              <span>{ws.nome}{d.ig.perfil.categoria ? ` · ${d.ig.perfil.categoria}` : ""}</span>
                              {d.ig.perfil.bio && <p>{d.ig.perfil.bio}</p>}
                            </div>
                          </div>
                          <div className="so-ig-stats">
                            <div><strong>{fmtNum(d.ig.perfil.seguidores)}</strong><span>{t.folwers}</span></div>
                            {d.ig.perfil.seguindo != null && <div><strong>{fmtNum(d.ig.perfil.seguindo)}</strong><span>{t.folwing}</span></div>}
                            <div><strong>{fmtNum(d.ig.perfil.posts)}</strong><span>{t.postsLbl}</span></div>
                          </div>
                          {igImgs.length > 0 && (
                            <div className="so-ig-thumbs">
                              {igImgs.slice(0, 5).map((u, i) => (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img key={i} src={u} alt="" loading="lazy" />
                              ))}
                            </div>
                          )}
                          {d.ig_stale ? <p className="so-muted" style={{ fontSize: 11, margin: "4px 0 0" }}>{t.igStale}</p> : null}
                        </>
                      ) : <p className="so-muted">{t.analyzeDesc}</p>}
                    </section>

                    {/* Análise visual */}
                    <section className="so-c" id="so-a-visual">
                      <h4><Palette size={14} /> {t.visualAn}</h4>
                      <div className="so-fields">
                        {Array.isArray(diag.paleta_observada) && (
                          <div className="so-frow">
                            <em>{t.coresPred}</em>
                            <div className="so-swatches">
                              {(diag.paleta_observada as unknown[]).map((c, i) => (
                                <span key={i} className="so-swatch" style={{ background: String(c) }} title={String(c)} />
                              ))}
                            </div>
                          </div>
                        )}
                        <FieldRow Icon={Brush} label={t.estiloVis} v={diag.consistencia_visual} />
                        <FieldRow Icon={ImagePlus} label={t.qualFotos} v={diag.qualidade_posts} />
                        {(() => {
                          const pct = scorePct(diag.qualidade_posts) ?? CONF_PCT[d!.diagnostic!.confianca] ?? 60;
                          return (
                            <div className="so-frow">
                              <em>{t.consistVis}</em>
                              <div className="so-bar">
                                <div className="so-bar-fill" style={{ width: `${pct}%` }} />
                                <span>{pct}%</span>
                              </div>
                            </div>
                          );
                        })()}
                      </div>
                    </section>

                    {/* Confiança + fontes */}
                    <div className="so-sidecol">
                      <section className="so-c so-gauge-card">
                        <div className="so-gauge" style={{ ["--p" as string]: CONF_PCT[d!.diagnostic!.confianca] ?? 60 }}>
                          <strong>{CONF_PCT[d!.diagnostic!.confianca] ?? 60}%</strong>
                          <span>{t.confGauge}</span>
                        </div>
                      </section>
                      <section className="so-c">
                        <h4><FileText size={14} /> {t.fontesDados}</h4>
                        <ul className="so-checklist">
                          {d!.diagnostic!.fontes.map((f, i) => <li key={i}><Check size={12} /> {f}</li>)}
                          <li className="so-muted">Coleta {new Date(d!.diagnostic!.created_at).toLocaleString(loc.lang)}</li>
                        </ul>
                      </section>
                    </div>

                    {/* Recomendações */}
                    {Array.isArray(diag.recomendacoes) && (
                      <section className="so-c so-wide">
                        <h4><Sparkles size={14} /> {t.recVis}</h4>
                        <ul className="so-bulletlist">
                          {(diag.recomendacoes as unknown[]).slice(0, 6).map((x, i) => <li key={i}>{String(x)}</li>)}
                        </ul>
                      </section>
                    )}

                    {/* Público */}
                    <section className="so-c so-wide" id="so-a-publico">
                      <h4><Users size={14} /> {t.tabPublico}</h4>
                      <div className="so-fields">
                        <FieldRow Icon={Users} label={t.dPublico} v={diag.publico_alvo} />
                        <FieldRow Icon={Megaphone} label={t.dPosAtual} v={diag.posicionamento_atual} />
                      </div>
                      {typeof diag.limitacoes === "string" && (
                        <p className="so-limit"><AlertTriangle size={12} /> {diag.limitacoes}</p>
                      )}
                    </section>
                  </div>

                  {/* Oportunidades */}
                  <div className="so-opphead" id="so-a-oportunidades">
                    <h4><Sparkles size={15} /> {t.oppGrow}</h4>
                    <span className="so-chip">
                      {t.oppFound.replace("{n}", String([...(Array.isArray(diag.oportunidades_conteudo) ? diag.oportunidades_conteudo : []), ...(Array.isArray(diag.oportunidades_comerciais) ? diag.oportunidades_comerciais : [])].length))}
                    </span>
                  </div>
                  <div className="so-opps">
                    {[...(Array.isArray(diag.oportunidades_conteudo) ? diag.oportunidades_conteudo.slice(0, 2) : []),
                      ...(Array.isArray(diag.oportunidades_comerciais) ? diag.oportunidades_comerciais.slice(0, 2) : [])]
                      .slice(0, 4).map((x, i) => (
                        <div key={i} className="so-opp">
                          <span className="so-opp-ic"><Sparkles size={14} /></span>
                          <p>{String(x)}</p>
                          <ArrowRight size={13} />
                        </div>
                      ))}
                  </div>
                </>
              )
            )}

            {/* ── BRAND KIT ── */}
            {section === "identidade" && (
              !kit ? (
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
                <>
                  <div className="so-kitgrid">
                    {/* Paleta */}
                    <section className="so-c">
                      <h4><Palette size={14} /> {t.kColors}<span className="so-tag">{t.paletteSub}</span></h4>
                      <div className="so-palette">
                        {(["primaria", "secundaria", "complementar", "destaque", "fundo_escuro", "fundo_claro", "texto"] as const)
                          .filter((k) => typeof kitCores?.[k] === "string")
                          .map((k) => (
                            <div key={k} className="so-pal">
                              <label className="so-pal-swatch" style={{ background: String(kitCores![k]) }} title={t.kEdit ?? ""}>
                                <input type="color" className="so-pal-input"
                                  value={/^#[0-9a-f]{6}$/i.test(String(kitCores![k])) ? String(kitCores![k]) : "#888888"}
                                  onChange={(e) => void patchKitField(["cores", k], e.target.value)} />
                              </label>
                              <code>{String(kitCores![k]).toUpperCase()}</code>
                              <em>{({ primaria: t.swPrimaria, secundaria: t.swSecundaria, complementar: t.swApoio, destaque: t.swDestaque, fundo_escuro: t.swNeutra, fundo_claro: t.swNeutraClara ?? t.swNeutra, texto: t.swTexto ?? "Texto" } as Record<string, string>)[k]}</em>
                            </div>
                          ))}
                      </div>
                      {Array.isArray(kit?.kit.cores_identificadas) && (kit.kit.cores_identificadas as unknown[]).length > 0 && (
                        <div className="so-palette so-palette-id">
                          <em className="so-tag">{t.kIdent ?? "Identificadas na marca"}</em>
                          {(kit.kit.cores_identificadas as unknown[]).filter((c) => typeof c === "string").slice(0, 6).map((c, i) => (
                            <div key={i} className="so-pal">
                              <span className="so-pal-swatch" style={{ background: String(c) }} />
                              <code>{String(c).toUpperCase()}</code>
                            </div>
                          ))}
                        </div>
                      )}
                      {typeof kitCores?.uso === "string" && <p className="so-muted">{kitCores.uso}</p>}
                    </section>

                    {/* Color Intelligence Studio — propostas cromáticas +
                        previews com as fontes reais aprovadas (zero API). */}
                    <section className="so-c so-wide">
                      <h4><Palette size={14} /> {t.colorLbl}<span className="so-tag">{t.colorSub}</span></h4>
                      <ColorStudio
                        cores={kitCores}
                        coresIdentificadas={Array.isArray(kit.kit.cores_identificadas) ? kit.kit.cores_identificadas as unknown[] : []}
                        famT={typeof kitFontes?.titulo === "string" ? kitFontes.titulo : ""}
                        famX={typeof kitFontes?.texto === "string" ? kitFontes.texto : ""}
                        marca={ws.nome} busy={busy}
                        t={t as unknown as Record<string, string>}
                        onSave={(cores) => void patchKitBlock("cores", cores)}
                        onGenAlts={() => kit && void startJob("/api/social/brandkit", {
                          workspaceId: ws.id, kitId: kit.id, acao: "color",
                        })}
                      />
                    </section>

                    {/* Resumo da identidade */}
                    <section className="so-c">
                      <h4><Sparkles size={14} /> {t.identResume}</h4>
                      {typeof kit.kit.conceito === "string" && (
                        <div className="so-frow"><em>{t.conceitoLbl}</em><p>{kit.kit.conceito}</p></div>
                      )}
                      {typeof kit.kit.publico_alvo === "string" && (
                        <div className="so-frow"><em>{t.kPublico}</em><p>{kit.kit.publico_alvo}</p></div>
                      )}
                      {[...(Array.isArray(kit.kit.keywords) ? kit.kit.keywords : []), ...(Array.isArray(kit.kit.personalidade) ? kit.kit.personalidade : [])].length > 0 && (
                        <div className="so-frow">
                          <em>{t.palavrasChave}</em>
                          <div className="so-chips">
                            {[...(Array.isArray(kit.kit.keywords) ? kit.kit.keywords : []), ...(Array.isArray(kit.kit.personalidade) ? kit.kit.personalidade : [])]
                              .slice(0, 8).map((x, i) => <span key={i} className="so-chip">{String(x)}</span>)}
                          </div>
                        </div>
                      )}
                    </section>

                    {/* Tipografia — Typography Studio em largura total:
                        propostas lado a lado + laboratório (zero API). */}
                    <section className="so-c so-wide">
                      <h4><Type size={14} /> {t.typoLbl}<span className="so-tag">{t.typoSub}</span></h4>
                      <TypoStudio
                        fontes={kitFontes} cores={kitCores} marca={ws.nome} busy={busy}
                        contexto={[kit.kit.posicionamento, kit.kit.publico_alvo, kit.kit.conceito,
                          ...(Array.isArray(kit.kit.keywords) ? kit.kit.keywords : [])]
                          .filter((x): x is string => typeof x === "string").join(" ")}
                        t={t as unknown as Record<string, string>}
                        onSave={(fontes) => void patchKitBlock("fontes", fontes)}
                        onGenAlts={() => kit && void startJob("/api/social/brandkit", {
                          workspaceId: ws.id, kitId: kit.id, acao: "typo",
                        })}
                      />
                    </section>

                    {/* Logotipo da marca — arquivo real extraído */}
                    <section className="so-c">
                      <h4><Layers size={14} /> {t.logoTitle}
                        {logoInfo && (
                          <span className="so-tag">
                            {logoInfo.status === "aprovada" ? t.logoApprovedSt : t.logoPendingSt}
                          </span>
                        )}
                      </h4>
                      {logoInfo ? (
                        <>
                          <div className="so-logoapps">
                            <div className="so-logoapp" style={{ background: String(kitCores?.fundo_claro ?? "#f6f1ff") }}>
                              <img src={logoInfo.url} alt={ws.nome} className="so-logoimg" />
                              <em>{t.fundoClaro}</em>
                            </div>
                            <div className="so-logoapp" style={{ background: String(kitCores?.fundo_escuro ?? "#1A0F26") }}>
                              <img src={logoInfo.url} alt={ws.nome} className="so-logoimg" />
                              <em>{t.fundoEscuro}</em>
                            </div>
                            <div className="so-logoapp so-logoapp-checker">
                              <img src={logoInfo.url} alt={ws.nome} className="so-logoimg" />
                              <em>{logoInfo.meta.tem_alpha === true ? "α" : "sem-α"}</em>
                            </div>
                          </div>
                          {/* Versões reais da marca — original + variantes
                              derivadas com status individual (V2 manifesto). */}
                          {(() => {
                            const v2 = (logoInfo.meta.logo_v2 ?? {}) as Record<string, unknown>;
                            const vars = (v2.variantes ?? {}) as Record<string, unknown>;
                            const vOf = (k: string) => {
                              const v = vars[k];
                              if (typeof v === "string") return { url: v, status: "aprovada", motivo: "" };
                              const o = (v ?? {}) as { url?: string; status?: string; motivo?: string };
                              return { url: o.url ?? null, status: o.status ?? "indisponivel", motivo: o.motivo ?? "" };
                            };
                            const tiles = [
                              { k: "original", label: t.logoOriginal, url: logoInfo.url_original ?? logoInfo.url, status: "aprovada", motivo: "" },
                              { k: "transparente", label: t.logoTransparent, ...vOf("transparente") },
                              { k: "branca", label: t.logoWhite, ...vOf("branca") },
                              { k: "preta", label: t.logoBlack, ...vOf("preta") },
                            ];
                            // §2 — só exibe variantes monocromáticas APROVADAS;
                            // "revisao"/"indisponivel" não são entregues ao
                            // usuário — uma nota discreta recomenda a original.
                            const monoOculta = ["branca", "preta"].some((k) => vOf(k).status !== "aprovada");
                            const visiveis = tiles.filter((tile) =>
                              tile.k === "original" || tile.k === "transparente" || tile.status === "aprovada");
                            return (
                              <div className="so-logovars">
                                <em>{t.logoVariants}</em>
                                <div>
                                  {visiveis.map((tile) => (
                                    <figure key={tile.k}
                                      className={`so-logovar${!tile.url ? " is-off" : ""}`}
                                      title={tile.motivo || tile.label}>
                                      {tile.url
                                        ? <a href={tile.url} target="_blank" rel="noreferrer">
                                            <img src={tile.url} alt={tile.label} />
                                          </a>
                                        : <span className="so-logovar-off">{t.logoStatusUnavailable}</span>}
                                      <figcaption>{tile.label}</figcaption>
                                    </figure>
                                  ))}
                                </div>
                                {monoOculta && <p className="so-logovars-hint">{t.logoMonoHint}</p>}
                              </div>
                            );
                          })()}
                          <p className="so-muted">
                            {t.logoOrigin}: {String(logoInfo.meta.origem ?? "—")}
                            {logoInfo.meta.resolucao && typeof logoInfo.meta.resolucao === "object"
                              ? ` · ${(logoInfo.meta.resolucao as { w?: number }).w ?? "?"}×${(logoInfo.meta.resolucao as { h?: number }).h ?? "?"}`
                              : ""}
                            {typeof logoInfo.meta.formato === "string" ? ` · ${logoInfo.meta.formato}` : ""}
                            {logoInfo.meta.tem_alpha === true ? " · α" : logoInfo.meta.tem_alpha === false ? " · sem-α" : ""}
                            {typeof logoInfo.meta.confianca === "number" ? ` · ${(logoInfo.meta.confianca * 100).toFixed(0)}%` : ""}
                          </p>
                          <div className="so-row so-logoactions">
                            {logoInfo.status !== "aprovada" && (
                              <button className="so-mini" disabled={busy} onClick={() => void logoAction("approve")}>{t.logoApprove}</button>
                            )}
                            <button className="so-mini" disabled={busy} onClick={() => void logoAction("discover")}>{t.logoRescan}</button>
                            <button className="so-mini" disabled={busy} onClick={() => logoFileRef.current?.click()}>{t.logoUpload}</button>
                            <button className="so-mini" disabled={busy} onClick={() => void logoAction("remove_bg")}>{t.logoRemoveBg}</button>
                            {logoInfo.url_original && logoInfo.url_original !== logoInfo.url && (
                              <button className="so-mini" disabled={busy} onClick={() => void logoAction("restore")}>{t.logoRestore}</button>
                            )}
                            <a className="so-mini" href={logoInfo.url_original ?? logoInfo.url} target="_blank" rel="noreferrer">↓</a>
                            <a className="so-mini" href={`/api/social/logo?workspaceId=${ws.id}&zip=1`}>{t.logoDownloadAll}</a>
                          </div>
                          <label className="so-check">
                            <input type="checkbox" checked={logoInfo.protegida}
                              onChange={(e) => void logoAction("protect", { protegida: e.target.checked })} />
                            {t.logoProtect}
                          </label>
                          <label className="so-check">
                            <input type="checkbox" disabled={busy}
                              checked={d?.workspace?.preferencias?.usar_logo !== false}
                              onChange={(e) => void patchWorkspace({ preferencias: { usar_logo: e.target.checked } })} />
                            {t.logoUseInArts}
                          </label>
                          {Array.isArray(logoInfo.meta.candidatas) && (logoInfo.meta.candidatas as { url: string }[]).length > 1 && (
                            <div className="so-logocands">
                              <em>{t.logoCandidates}</em>
                              <div>
                                {(logoInfo.meta.candidatas as { url: string; origem?: string }[]).slice(0, 8).map((c, i) => (
                                  <button key={i} className="so-logocand" title={c.origem ?? ""}
                                    onClick={() => void logoAction("select", { url: c.url })}>
                                    <img src={c.url} alt="" />
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}
                        </>
                      ) : (
                        <>
                          <p className="so-muted">{t.logoNone}</p>
                          <div className="so-logoapps">
                            <div className="so-logoapp" style={{ background: String(kitCores?.fundo_claro ?? "#f6f1ff") }}>
                              <span className="so-mono" style={{ color: String(kitCores?.primaria ?? "#7A38A0"), fontFamily: `"${String(kitFontes?.titulo ?? "Montserrat")}", sans-serif` }}>
                                {initials(ws.nome)}
                              </span>
                              <em>{t.fundoClaro}</em>
                            </div>
                            <div className="so-logoapp" style={{ background: String(kitCores?.fundo_escuro ?? "#1A0F26") }}>
                              <span className="so-mono" style={{ color: String(kitCores?.texto ?? "#f6f1ff"), fontFamily: `"${String(kitFontes?.titulo ?? "Montserrat")}", sans-serif` }}>
                                {initials(ws.nome)}
                              </span>
                              <em>{t.fundoEscuro}</em>
                            </div>
                          </div>
                          <div className="so-row so-logoactions">
                            <button className="so-mini" disabled={busy} onClick={() => void logoAction("discover")}>{t.logoRescan}</button>
                            <button className="so-mini" disabled={busy} onClick={() => logoFileRef.current?.click()}>{t.logoUpload}</button>
                          </div>
                        </>
                      )}
                      {typeof kitLogo?.orientacao === "string" && <p className="so-muted">{kitLogo.orientacao}</p>}
                      <input ref={logoFileRef} type="file" accept="image/*" hidden
                        onChange={(e) => { const f = e.target.files?.[0]; if (f) void uploadLogo(f); e.target.value = ""; }} />
                    </section>

                    {/* Coluna direita do Logo: tom de voz + direção de
                        arte empilhados — preenche a célula sem buraco. */}
                    <div className="so-sidecol">
                      {/* Tom de voz */}
                      <section className="so-c">
                        <h4><Megaphone size={14} /> {t.kTom}<span className="so-tag">{t.tomVozSub}</span></h4>
                        <div className="so-chips">
                          {[kitTom?.personalidade, kitTom?.formalidade]
                            .filter((x): x is string => typeof x === "string" && Boolean(x))
                            .flatMap((x) => x.split(/[,;]/).map((w) => w.trim()).filter(Boolean))
                            .slice(0, 7).map((x, i) => <span key={i} className="so-chip">{x}</span>)}
                        </div>
                        {Array.isArray(kitTom?.exemplos) && (kitTom.exemplos as unknown[]).length > 0 && (
                          <ul className="so-bulletlist">
                            {(kitTom.exemplos as unknown[]).slice(0, 3).map((x, i) => <li key={i}>“{String(x)}”</li>)}
                          </ul>
                        )}
                      </section>

                      {/* Direção de arte */}
                      <section className="so-c">
                        <h4><Brush size={14} /> {t.direcaoLbl}<span className="so-tag">{t.direcaoSub}</span></h4>
                        <ul className="so-bulletlist">
                          {typeof kitDa?.fotografia === "string" && <li>{kitDa.fotografia}</li>}
                          {typeof kitDa?.elementos === "string" && <li>{kitDa.elementos}</li>}
                          {(Array.isArray(kitDa?.composicoes) ? (kitDa.composicoes as unknown[]) : []).slice(0, 3).map((x, i) => <li key={i}>{String(x)}</li>)}
                          {typeof kitDa?.ctas === "string" && <li>{kitDa.ctas}</li>}
                        </ul>
                      </section>
                    </div>

                    {/* Moodboard — referências REAIS do negócio (as demos
                        de cor/tipografia/composição vivem nas seções de
                        paleta, combinações e tipografia acima) */}
                    {moodImgs.length > 0 && (
                      <section className="so-c so-mood">
                        <h4><ImagePlus size={14} /> {t.moodLbl}<span className="so-tag">{t.moodReal ?? "referências reais do negócio"}</span></h4>
                        <div className="so-moodgrid">
                          {moodImgs.map((u, i) => (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img key={i} src={u} alt="" loading="lazy" />
                          ))}
                        </div>
                        {typeof (kit.kit.moodboard as Record<string, unknown> | undefined)?.direcao_visual === "string" && (
                          <p className="so-muted">{String((kit.kit.moodboard as Record<string, unknown>).direcao_visual)}</p>
                        )}
                      </section>
                    )}

                    {/* Fazer / Evitar */}
                    <section className="so-c so-mood">
                      <h4><Check size={14} /> {t.doDont}<span className="so-tag">{t.doDontSub}</span></h4>
                      <div className="so-two">
                        <div className="so-mini">
                          <em className="ok">✓ {t.fazerLbl} · {t.designLbl ?? "design"}</em>
                          <ul className="so-checklist">
                            {(Array.isArray(kitDa?.fazer) ? (kitDa.fazer as unknown[]) : []).slice(0, 6).map((x, i) => (
                              <li key={i}><Check size={12} /> {String(x)}</li>
                            ))}
                          </ul>
                          <em className="ok">✓ {t.fazerLbl} · {t.inToneLbl}</em>
                          <ul className="so-checklist">
                            {(Array.isArray(kitTom?.fazer) ? (kitTom.fazer as unknown[])
                              : Array.isArray(kitTom?.exemplos) ? (kitTom.exemplos as unknown[]) : []).slice(0, 4).map((x, i) => (
                              <li key={i}><Check size={12} /> {String(x)}</li>
                            ))}
                          </ul>
                        </div>
                        <div className="so-mini">
                          <em className="warn">✕ {t.evitarLbl} · {t.designLbl ?? "design"}</em>
                          <ul className="so-xlist">
                            {(Array.isArray(kitDa?.evitar) ? (kitDa.evitar as unknown[]) : []).slice(0, 6).map((x, i) => (
                              <li key={i}><X size={12} /> {String(x)}</li>
                            ))}
                          </ul>
                          <em className="warn">✕ {t.evitarLbl} · {t.inToneLbl}</em>
                          <ul className="so-xlist">
                            {(Array.isArray(kitTom?.evitar) ? (kitTom.evitar as unknown[]) : []).slice(0, 4).map((x, i) => (
                              <li key={i}><X size={12} /> {String(x)}</li>
                            ))}
                          </ul>
                        </div>
                      </div>
                    </section>
                  </div>

                  {/* Combinações cromáticas — preview renderizado (v2) */}
                  {Array.isArray(kit?.kit.combinacoes) && (kit.kit.combinacoes as Record<string, unknown>[]).length > 0 && (
                    <section className="so-c so-mood">
                      <h4><Palette size={14} /> {t.kCombos ?? "Combinações"}<span className="so-tag">{t.kCombosSub ?? "contextos de uso"}</span></h4>
                      <div className="so-combos">
                        {(kit.kit.combinacoes as Record<string, unknown>[]).slice(0, 6).map((c, i) => (
                          <div key={i} className="so-combo" title={String(c.quando ?? "")}>
                            <div className="so-combo-prev"
                              style={{ background: String(c.fundo ?? (c.cores as string[] | undefined)?.[0] ?? "#222") }}>
                              <strong style={{ color: String(c.titulos ?? "#fff") }}>Aa</strong>
                              <em style={{ color: String(c.textos ?? "#ddd") }}>Aa</em>
                              <i style={{ background: String(c.destaque ?? "#f80") }} />
                            </div>
                            <em>{String(c.contexto ?? `combo ${i + 1}`)}</em>
                            {typeof c.proporcao === "string" && <code>{String(c.proporcao)}</code>}
                          </div>
                        ))}
                      </div>
                    </section>
                  )}

                  {/* Direções criativas alternativas (v2) */}
                  {Array.isArray(kit?.kit.direcoes_criativas) && (kit.kit.direcoes_criativas as Record<string, unknown>[]).length > 0 && (
                    <section className="so-c so-mood">
                      <h4><Sparkles size={14} /> {t.kDirecoes ?? "Direções criativas"}</h4>
                      <div className="so-chips">
                        {(kit.kit.direcoes_criativas as Record<string, unknown>[]).slice(0, 6).map((dc, i) => (
                          <span key={i} className="so-chip" title={String(dc.essencia ?? "")}>{String(dc.nome ?? "")}</span>
                        ))}
                      </div>
                    </section>
                  )}

                  {/* Identidade identificada × proposta (v2) */}
                  {kit?.kit.identidade_identificada && typeof kit.kit.identidade_identificada === "object" && (
                    <section className="so-c so-mood">
                      <h4><Store size={14} /> {t.kIdentTitle ?? "Identidade identificada"}</h4>
                      <div className="so-chips">
                        {(Array.isArray((kit.kit.identidade_identificada as Record<string, unknown>).cores)
                          ? ((kit.kit.identidade_identificada as Record<string, unknown>).cores as unknown[]) : []
                        ).slice(0, 6).map((c, i) => (
                          <span key={i} className="so-pal"><span className="so-pal-swatch" style={{ background: String(c), width: 26, height: 26 }} /><code>{String(c)}</code></span>
                        ))}
                      </div>
                      {typeof (kit.kit.identidade_identificada as Record<string, unknown>).avaliacao === "string" && (
                        <p className="so-muted">{String((kit.kit.identidade_identificada as Record<string, unknown>).avaliacao)}</p>
                      )}
                    </section>
                  )}

                  {/* Editor avançado — todas as seções sem regenerar por IA */}
                  <details className="so-c so-mood so-kitjson">
                    <summary><Pencil size={14} /> {t.kEditAll ?? "Editar guia completo"}</summary>
                    <p className="so-muted">{t.kEditAllSub ?? "Paleta, combinações, tipografia, direções, tom de voz e restrições — edição direta, sem nova geração."}</p>
                    <textarea className="so-jsoneditor" rows={14} spellCheck={false}
                      defaultValue={JSON.stringify(kit.kit, null, 2)} id="kit-json-editor" />
                    {kitJsonErr && <em className="so-err">{kitJsonErr}</em>}
                    <button className="so-mini" type="button" disabled={busy}
                      onClick={() => {
                        const el = document.getElementById("kit-json-editor") as HTMLTextAreaElement | null;
                        if (el) void saveKitJson(el.value);
                      }}>
                      {t.kSaveJson ?? "Salvar alterações"}
                    </button>
                  </details>

                  {/* Rodapé do kit: versões */}
                  <div className="so-kitfoot">
                    <span className="so-chip">{t.kitVersion} v{kit.versao} · {((t.kitStatuses as Record<string, string>)[kit.status]) ?? kit.status}</span>
                    {d!.kits.length > 1 && (
                      <select className="so-status" value={kit.id} onChange={(e) => setSelKitId(e.target.value)}>
                        {d!.kits.map((k) => <option key={k.id} value={k.id}>v{k.versao} · {((t.kitStatuses as Record<string, string>)[k.status]) ?? k.status}</option>)}
                      </select>
                    )}
                    <button className="pe-reset" title={t.kitDelete}
                      onClick={() => setDelTarget({ kind: "kit", id: kit.id, versao: kit.versao })}>
                      <Trash2 size={13} /> {t.kitDelete}
                    </button>
                  </div>
                </>
              )
            )}

            {/* ── POSTS DE AMOSTRA ── */}
            {section === "posts" && (
              <>
              <details className="so-refsblock">
                <summary><ImagePlus size={13} /> {t.refTitle}
                  <span className="so-muted">{refs.length ? `${refs.length} · ` : ""}{t.refSub}</span>
                </summary>
                <RefPicker t={t} refs={refs} onChange={setRefs} sources={refSources} />
              </details>
              {!d?.posts.length ? (
                <div className="so-empty sm">
                  <ImagePlus size={20} />
                  <p>{t.noPosts}</p>
                  <button className="st-btn st-btn-primary" disabled={busy || !kit}
                    onClick={() => void startJob("/api/social/posts", { workspaceId: ws.id, tipoPost: "amostra", count: 2, formato: "feed", ...(refs.length ? { refs } : {}) })}>
                    <Sparkles size={14} /> {t.samplesBtn}
                  </button>
                </div>
              ) : (
                <div className="so-postgrid">
                  <div className="so-postcards">
                    {d.posts.map((p, pi) => {
                      const artTitle = textOf(p.spec, "title");
                      const artSub = textOf(p.spec, "subtitle");
                      const artCta = textOf(p.spec, "cta");
                      return (
                        <article key={p.id} className="so-pcard">
                          <div className="so-pcard-head">
                            <strong>{p.tipo === "amostra" || !p.tipo
                              ? t.amostraLbl.replace("{n}", String(pi + 1))
                              : (t.postTypes as Record<string, string>)[p.tipo] ?? p.tipo}</strong>
                            <span className="so-tag">{t.postForIg} ({(t.formats as Record<string, string>)[p.formato] ?? p.formato})</span>
                          </div>
                          {p.images[0]
                            // eslint-disable-next-line @next/next/no-img-element
                            ? <img className="so-pcard-img" src={p.images[0]} alt="" loading="lazy" onClick={() => setViewPost(p)} />
                            : <div className="so-pcard-img so-pcard-empty"><ImagePlus size={22} /></div>}
                          <dl className="so-pmeta">
                            <Field label={t.objLbl} v={p.objetivo} />
                            <Field label={t.conceitoPLbl} v={p.conceito} />
                            {artTitle && <Field label={t.copyArt} v={`“${artTitle}”${artSub ? ` — “${artSub}”` : ""}`} />}
                            <Field label={t.legendLbl} v={p.caption} />
                            {artCta && <Field label={t.ctaLbl} v={artCta} />}
                            <Field label={t.hashLbl} v={p.hashtags} />
                          </dl>
                          {/* Referências efetivamente enviadas ao modelo
                              (manifesto do job) — rastreabilidade visual.
                              Diagnóstico interno: só no ambiente admin. */}
                          {d?.is_admin === true && Array.isArray(p.meta?.refs_enviadas) && (p.meta.refs_enviadas as { url?: string; papel?: string }[]).length > 0 && (
                            <div className="so-refsstrip">
                              <em>{t.refsUsed ?? "Refs usadas"}</em>
                              {(p.meta.refs_enviadas as { url?: string; papel?: string }[]).map((r, i) => (
                                r.url?.startsWith("http")
                                  // eslint-disable-next-line @next/next/no-img-element
                                  ? <img key={i} src={r.url} alt="" loading="lazy" title={r.papel ?? ""} />
                                  : null
                              ))}
                            </div>
                          )}
                          <div className="so-pfoot">
                            <button className="button button-glass sm" onClick={() => void openEditor(p)}>{t.edit}</button>
                            <button className="button button-glass sm" disabled={busy}
                              onClick={() => void startJob("/api/social/posts", { workspaceId: ws.id, variacaoDe: p.id, formato: p.formato })}>
                              <Sparkles size={12} /> {t.genVariation}
                            </button>
                            <a className="button sm" href={p.images[0]} download target="_blank" rel="noreferrer">
                              <Download size={12} /> {t.downloadBtn}
                            </a>
                            <select value={p.status} onChange={(e) => void patchPost(p.id, { status: e.target.value })}>
                              {POST_STATUS.map((k) => <option key={k} value={k}>{itLabel(t, k)}</option>)}
                            </select>
                            <button className="pe-reset" title={t.postDelete}
                              onClick={() => setDelTarget({ kind: "post", id: p.id })}>
                              <Trash2 size={12} />
                            </button>
                          </div>
                        </article>
                      );
                    })}
                  </div>

                  <aside className="so-postside">
                    {kit && (
                      <section className="so-c">
                        <h4><Palette size={14} /> {t.kitUsed}</h4>
                        <div className="so-ktmini">
                          <span className="so-ktmono" style={{ background: String(kitCores?.primaria ?? "#7A38A0") }}>{initials(ws.nome)}</span>
                          <div>
                            <strong>{ws.nome}</strong>
                            <span>{((t.kitStatuses as Record<string, string>)[kit.status]) ?? kit.status}</span>
                          </div>
                        </div>
                        <div className="so-frow">
                          <em>{t.kColors}</em>
                          <div className="so-swatches">
                            {["primaria", "secundaria", "complementar", "destaque", "fundo_escuro"]
                              .filter((k) => typeof kitCores?.[k] === "string")
                              .map((k) => <span key={k} className="so-swatch" style={{ background: String(kitCores![k]) }} title={String(kitCores![k])} />)}
                          </div>
                        </div>
                        <div className="so-frow"><em>{t.kFonts}</em><p>{String(kitFontes?.titulo ?? "—")} · {String(kitFontes?.texto ?? "—")}</p></div>
                        {typeof kitTom?.personalidade === "string" && (
                          <div className="so-frow"><em>{t.kTom}</em>
                            <div className="so-chips">
                              {kitTom.personalidade.split(/[,;]/).slice(0, 4).map((x, i) => <span key={i} className="so-chip">{x.trim()}</span>)}
                            </div>
                          </div>
                        )}
                        <button className="so-link" onClick={() => setSection("identidade")}>{t.viewFullKit} <ArrowRight size={12} /></button>
                      </section>
                    )}
                  </aside>
                </div>
              )}
              </>
            )}

            {/* ── CRIAR / EDITOR ── */}
            {section === "criar" && (
              editPost ? (
                <div className="so-edit">
                  <div className="so-edit-bar">
                    <strong>{t.editing}</strong>
                    {savedAt && <span className="so-chip"><Check size={11} /> {t.edSaved} {new Date(savedAt).toLocaleTimeString(loc.lang, { hour: "2-digit", minute: "2-digit" })}</span>}
                    {saving && <span className="so-chip"><Loader2 size={11} className="spin" /> {t.edSaving}</span>}
                    <button className="button button-glass sm" disabled={saving}
                      onClick={() => void patchPost(editPost.id, { status: "aprovado" })}>
                      <BadgeCheck size={12} /> {t.edApprove}
                    </button>
                    <button className="button button-glass sm" disabled={busy}
                      onClick={() => void startJob("/api/social/posts", { workspaceId: ws.id, variacaoDe: editPost.id, formato: editPost.formato })}>
                      <Sparkles size={12} /> {t.genVariation}
                    </button>
                    {editPost.images.map((u) => (
                      <a key={u} className="button button-glass sm" href={u} download target="_blank" rel="noreferrer">
                        <Download size={11} /> PNG
                      </a>
                    ))}
                    <button className="st-btn st-btn-primary sm" disabled={saving} onClick={() => void saveEdit()}>
                      {saving ? <Loader2 size={13} className="spin" /> : <Check size={13} />} {t.saveRender}
                    </button>
                    <button className="pe-reset" onClick={() => setEditPost(null)}><X size={13} /> {t.close}</button>
                  </div>
                  <SocialEditor spec={editPost.spec} formato={editPost.formato} images={assetImages}
                    t={t} aiBusy={busy}
                    refSlot={
                      <RefPicker t={t} refs={editPost.refs} sources={refSources}
                        onChange={(next) => setEditPost((p) => (p ? { ...p, refs: next } : p))} />
                    }
                    variations={variations.map((p) => ({ id: p.id, img: p.images[0] ?? null }))}
                    onPickVariation={(id) => {
                      const p = d?.posts.find((x) => x.id === id);
                      if (p) void openEditor(p);
                    }}
                    versoes={editPost.versoes}
                    versaoAtual={editPost.versaoAtual}
                    onRestoreVersao={(idx) => void patchPost(editPost.id, { versao_idx: idx })
                      .then(() => refreshEditPost(editPost.id))}
                    onZoomVersao={(img) => setZoomUrl(img)}
                    onRefine={(text, modo) => void startJob("/api/social/posts", {
                      workspaceId: ws.id, refinePostId: editPost.id, formato: editPost.formato,
                      prompt: text, edicao_tipo: modo,
                      ...(editPost.refs.length ? { refs: editPost.refs } : {}),
                    })}
                    elementos={elementos}
                    elementosBusy={elementosBusy}
                    onIdentificar={() => void identificarElementos()}
                    selElemento={selElemento}
                    onSelectElemento={setSelElemento}
                    onExtrairElemento={(ids) => void extrairElemento(ids)}
                    extraindo={extraindo}
                    copilotMsgs={copilotMsgs}
                    copilotBusy={copilotBusy}
                    onCopilotSend={(msg, ctx) => void copilotSend(msg, ctx)}
                    onCopilotAct={copilotAct}
                    onSeedRefine={(txt) => setRefineSeed(txt)}
                    kitFontes={kitFontes ? {
                      titulo: typeof kitFontes.titulo === "string" ? kitFontes.titulo : undefined,
                      texto: typeof kitFontes.texto === "string" ? kitFontes.texto : undefined,
                    } : null}
                    onEditarCamada={(layerId, instr) => void editarCamada(layerId, instr)}
                    editandoCamada={editandoCamada}
                    prefillRefine={refineSeed}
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
                    <div className="ps-field">
                      <label>{t.modoLabel}</label>
                      <select value={prefModo}
                        onChange={(e) => void patchWorkspace({
                          preferencias: { ...(d?.workspace?.preferencias ?? {}), modo_qualidade: e.target.value },
                        })}>
                        {(["essencial", "premium", "avancado", "layers"] as const).map((m) => (
                          <option key={m} value={m}>{(t.modos as Record<string, string>)[m] ?? m}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <em className="ps-hint">{(t.modoHints as Record<string, string>)[prefModo] ?? ""}</em>
                  <div className="ps-field">
                    <label>{t.artPromptLabel}</label>
                    <textarea className="ps-prompt" rows={3} value={artPrompt}
                      onChange={(e) => setArtPrompt(e.target.value)} placeholder={t.artPromptPh} />
                    <div className="so-quick">
                      <button type="button" className="so-link" disabled={busy || assistBusy !== null || !kit}
                        onClick={() => void assist("tema")}>
                        {assistBusy === "tema" ? <Loader2 size={12} className="spin" /> : <Sparkles size={12} />} {t.genTheme}
                      </button>
                      <button type="button" className="so-link" disabled={busy || assistBusy !== null || !kit}
                        onClick={() => void assist("legenda")}>
                        {assistBusy === "legenda" ? <Loader2 size={12} className="spin" /> : <Sparkles size={12} />} {t.genCaption}
                      </button>
                      <em className="ps-hint">{t.oneCredit}</em>
                    </div>
                    {artCaption && (
                      <div className="ps-caption">
                        <pre>{artCaption.caption}{artCaption.hashtags ? `\n\n${artCaption.hashtags}` : ""}</pre>
                        <button type="button" className="ps-copy" onClick={() => {
                          void navigator.clipboard.writeText(`${artCaption.caption}${artCaption.hashtags ? `\n\n${artCaption.hashtags}` : ""}`);
                          setCapCopied(true); setTimeout(() => setCapCopied(false), 1500);
                        }}>{capCopied ? <Check size={13} /> : <Copy size={13} />} {t.copyCaption}</button>
                      </div>
                    )}
                  </div>
                  <RefPicker t={t} refs={refs} onChange={setRefs} sources={refSources} />
                  <div className="so-row so-artopts">
                    <label className="so-check">
                      <input type="checkbox" checked={artOpts.textos}
                        onChange={(e) => setArtOpts((o) => ({ ...o, textos: e.target.checked }))} />
                      {t.optTextos}
                    </label>
                    <label className="so-check">
                      <input type="checkbox" checked={artOpts.igrefs}
                        onChange={(e) => setArtOpts((o) => ({ ...o, igrefs: e.target.checked }))} />
                      {t.optIgRefs}
                    </label>
                    <select className="so-minisel" value={artOpts.logo}
                      onChange={(e) => setArtOpts((o) => ({ ...o, logo: e.target.value as "kit" | "sim" | "nao" }))}>
                      <option value="kit">{t.optLogoKit}</option>
                      <option value="sim">{t.optLogoSim}</option>
                      <option value="nao">{t.optLogoNao}</option>
                    </select>
                    <select className="so-minisel" value={artOpts.human}
                      title={t.optHumanT ?? t.optHuman}
                      onChange={(e) => setArtOpts((o) => ({ ...o, human: e.target.value as "auto" | "priorizar" | "nunca" }))}>
                      <option value="auto">{t.optHumanAuto}</option>
                      <option value="priorizar">{t.optHumanYes}</option>
                      <option value="nunca">{t.optHumanNo}</option>
                    </select>
                  </div>
                  <div className="so-quick">
                    <button className="st-btn st-btn-primary" disabled={busy || !kit}
                      onClick={async () => {
                        const id = await startJob("/api/social/posts", {
                          workspaceId: ws.id, formato: fmt, count: 1,
                          slides: fmt === "carousel" ? slidesN : undefined,
                          prompt: artPrompt || undefined,
                          incluir_textos: artOpts.textos,
                          usar_logo: artOpts.logo, ig_refs: artOpts.igrefs,
                          humanizacao: artOpts.human,
                          ...(refs.length ? { refs } : {}),
                        });
                        if (id) { artJobRef.current = id; setLastArt(null); }
                      }}>
                      {busy ? <Loader2 size={14} className="spin" /> : <Sparkles size={14} />} {t.genArt}
                    </button>
                    <span className="so-cost">{t.genCost}</span>
                    <button className="so-link" disabled={busy || !kit}
                      onClick={() => void startJob("/api/social/posts", { workspaceId: ws.id, tipoPost: "amostra", count: 2, formato: "feed", ...(refs.length ? { refs } : {}) })}>
                      {t.samplesBtn}
                    </button>
                  </div>
                  {lastArt && (
                    <section className="so-c" style={{ marginTop: 12 }}>
                      <h4><Sparkles size={14} /> {t.artReady}</h4>
                      <div className="so-artgrid">
                        {lastArt.images.map((u) => (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img key={u} src={u} alt="" onClick={() => setViewPost(lastArt)} />
                        ))}
                      </div>
                      <div className="so-vactions">
                        <a className="button button-glass button-small" href={`${lastArt.images[0]}?download`} target="_blank" rel="noreferrer">
                          <Download size={13} /> {t.artDownload}
                        </a>
                        <button type="button" className="button button-glass button-small"
                          onClick={() => setViewPost(lastArt)}>
                          <ZoomIn size={13} /> {t.openArt}
                        </button>
                      </div>
                      {lastArt.caption && (
                        <div className="ps-caption">
                          <pre>{lastArt.caption}{lastArt.hashtags ? `\n\n${lastArt.hashtags}` : ""}</pre>
                          <button type="button" className="ps-copy" onClick={() => {
                            void navigator.clipboard.writeText(`${lastArt.caption}${lastArt.hashtags ? `\n\n${lastArt.hashtags}` : ""}`);
                            setCapCopied(true); setTimeout(() => setCapCopied(false), 1500);
                          }}>{capCopied ? <Check size={13} /> : <Copy size={13} />} {t.copyCaption}</button>
                        </div>
                      )}
                    </section>
                  )}
                  {!kit && <em className="ps-hint">{t.needKit}</em>}
                </div>
              )
            )}

            {/* ── PLANEJAMENTO ── */}
            {section === "planejamento" && (
              <div className="so-plangrid">
                <div className="so-planmain">
                  <div className="so-planctl">
                    <div className="ps-field">
                      <label>{t.weekLbl}</label>
                      <div className="so-weeksel">
                        <button className="pe-reset" onClick={() => setWeekOff((o) => o - 1)}><ChevronLeft size={13} /></button>
                        <span>{weekDays[0].getDate()} {MONTHS_SHORT[weekDays[0].getMonth()]} – {weekDays[6].getDate()} {MONTHS_SHORT[weekDays[6].getMonth()]} {weekDays[6].getFullYear()}</span>
                        <button className="pe-reset" onClick={() => setWeekOff((o) => o + 1)}><ChevronRight size={13} /></button>
                      </div>
                    </div>
                    <div className="ps-field">
                      <label>{t.qtyPosts}</label>
                      <select value={planPerWeek} onChange={(e) => setPlanPerWeek(Number(e.target.value))}>
                        {[2, 3, 4, 5, 6, 7].map((n) => <option key={n} value={n}>{t.postsCount.replace("{n}", String(n))}</option>)}
                      </select>
                    </div>
                    <div className="ps-field">
                      <label>{t.planWeeks}</label>
                      <select value={planWeeks} onChange={(e) => setPlanWeeks(Number(e.target.value))}>
                        {[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n}</option>)}
                      </select>
                    </div>
                    <div className="ps-field ps-grow">
                      <label>{t.planBrief}</label>
                      <input value={planBrief} onChange={(e) => setPlanBrief(e.target.value)} placeholder={t.planBriefPh} />
                    </div>
                    <button className="st-btn st-btn-primary sm" disabled={busy}
                      onClick={() => void startJob("/api/social/plans", {
                        workspaceId: ws.id, semanas: planWeeks, postsPorSemana: planPerWeek,
                        inicio: isoDay(wk),
                        briefing: planBrief || undefined,
                      })}>
                      <CalendarDays size={13} /> {t.planGen}
                    </button>
                  </div>

                  <div className="so-planhead">
                    <h4><Layers size={14} /> {t.planWeekLbl.replace("{n}", String(weekItems.length))}</h4>
                  </div>
                  <div className="so-planrows">
                    {weekDays.map((day) => {
                      const items = weekItems.filter((i) => i.data === isoDay(day));
                      if (!items.length) {
                        const iso = isoDay(day);
                        return (
                          <div key={iso} className="so-planrow so-planrow-empty">
                            <div className="so-planday">
                              <em>{WD_SHORT[(day.getDay() + 6) % 7]}</em>
                              <strong>{day.getDate()}</strong>
                              <span>{MONTHS_SHORT[day.getMonth()]}.</span>
                            </div>
                            {addDayIso === iso ? (
                              <>
                                <div className="so-planbody">
                                  <input autoFocus value={addTema} placeholder={t.planBriefPh}
                                    onChange={(e) => setAddTema(e.target.value)}
                                    onKeyDown={(e) => { if (e.key === "Enter") void addPlanItem(iso); }} />
                                </div>
                                <select value={fmt} onChange={(e) => setFmt(e.target.value)}>
                                  {FORMATOS.map((f) => <option key={f} value={f}>{(t.formats as Record<string, string>)[f] ?? f}</option>)}
                                </select>
                                <button className="button button-glass sm" disabled={busy || addTema.trim().length < 2}
                                  onClick={() => void addPlanItem(iso)}>
                                  <Plus size={12} /> {t.addPostBtn.replace("+ ", "")}
                                </button>
                                <button className="button button-glass sm" onClick={() => { setAddDayIso(null); setAddTema(""); }}>
                                  <X size={12} />
                                </button>
                              </>
                            ) : (
                              <button className="so-addday" disabled={busy}
                                onClick={() => { setAddDayIso(iso); setAddTema(""); }}>
                                <Plus size={12} /> {t.addPostBtn}
                              </button>
                            )}
                          </div>
                        );
                      }
                      return items.map((i) => {
                          const linked = i.post_id ? d?.posts.find((p) => p.id === i.post_id) : null;
                          return (
                            <div key={i.id} className="so-planrow">
                              <div className="so-planday">
                                <em>{WD_SHORT[(day.getDay() + 6) % 7]}</em>
                                <strong>{day.getDate()}</strong>
                                <span>{MONTHS_SHORT[day.getMonth()]}.</span>
                              </div>
                              {linked?.images?.[0]
                                // eslint-disable-next-line @next/next/no-img-element
                                ? <img className="so-planthumb" src={linked.images[0]} alt="" />
                                : <span className="so-planthumb ph"><ImagePlus size={15} /></span>}
                              <div className="so-planbody">
                                {(i.objetivo ?? i.pilar) && <span className="so-objchip">{i.objetivo ?? i.pilar}</span>}
                                <input value={i.tema} title={i.tema}
                                  onChange={(e) => void patchItem(i.id, { tema: e.target.value })} />
                                <span className="so-muted">
                                  {i.objetivo ? `${t.objLbl}: ${i.objetivo} · ` : ""}
                                  {(t.formats as Record<string, string>)[i.formato] ?? i.formato}
                                </span>
                                {i.caption && <span className="so-capline">{i.caption}</span>}
                              </div>
                              <div className="so-planacts">
                                <span className="so-chip">{itLabel(t, i.status)}</span>
                                {!["aprovado", "exportado", "publicado"].includes(i.status) && (
                                  <button className="button button-glass sm" title={itLabel(t, "aprovado")}
                                    onClick={() => void patchItem(i.id, { status: "aprovado" })}>
                                    <Check size={12} /> {itLabel(t, "aprovado")}
                                  </button>
                                )}
                                {!i.post_id && (
                                  <button className="button button-glass sm" disabled={busy} title={t.regenItem}
                                    onClick={() => void regenItem(i.id)}>
                                    <RefreshCw size={12} /> {t.regenItem}
                                  </button>
                                )}
                                {!i.post_id && (
                                  <button className="button button-glass sm" disabled={busy || !kit} title={t.genThisArt}
                                    onClick={() => void startJob("/api/social/posts", {
                                      workspaceId: ws.id, formato: i.formato, count: 1, planItemId: i.id,
                                      ...(refs.length ? { refs } : {}),
                                    })}>
                                    <Sparkles size={12} /> {t.genArtS}
                                  </button>
                                )}
                                {i.caption && (
                                  <>
                                    <button className="button button-glass sm" title={t.copyCaption}
                                      onClick={() => {
                                        void navigator.clipboard.writeText(`${i.caption}${i.hashtags ? `\n\n${i.hashtags}` : ""}`);
                                        setCopiedPlan(i.id);
                                        setTimeout(() => setCopiedPlan(null), 1600);
                                      }}>
                                      {copiedPlan === i.id ? <Check size={12} /> : <Copy size={12} />} {t.copyCaption}
                                    </button>
                                    <button className="button button-glass sm" disabled={busy} title={t.regenCap}
                                      onClick={() => void regenItem(i.id, "caption")}>
                                      <FileText size={12} /> {t.regenCap}
                                    </button>
                                  </>
                                )}
                                {i.post_id && linked && (
                                  <>
                                    <a className="button button-glass sm" href={`${linked.images?.[0]}?download`} target="_blank" rel="noreferrer">
                                      <Download size={12} /> {t.downloadBtn}
                                    </a>
                                    <button className="button button-glass sm" onClick={() => void openEditor(linked)}>
                                      <Layers size={12} /> {t.edit}
                                    </button>
                                    <button className="button button-glass sm" title="WhatsApp"
                                      onClick={() => void shareArt(linked, "wa")}>
                                      <MessageCircle size={12} />
                                    </button>
                                    <button className="button button-glass sm" title="Instagram"
                                      onClick={() => void shareArt(linked, "ig")}>
                                      <Instagram size={12} />
                                    </button>
                                    <button className="button button-glass sm" title="TikTok"
                                      onClick={() => void shareArt(linked, "tk")}>
                                      <Music2 size={12} />
                                    </button>
                                    <button className="button button-glass sm" title="Compartilhar"
                                      onClick={() => void shareArt(linked, "native")}>
                                      <Share2 size={12} />
                                    </button>
                                  </>
                                )}
                                <select value={i.status} onChange={(e) => void patchItem(i.id, { status: e.target.value })}>
                                  {ITEM_STATUS.map((k) => <option key={k} value={k}>{itLabel(t, k)}</option>)}
                                </select>
                              </div>
                            </div>
                          );
                        });
                      })}
                  </div>
                </div>

                <aside className="so-planside">
                  <section className="so-c">
                    <h4><CalendarDays size={14} /> {t.agendaLbl}</h4>
                    <div className="so-agenda">
                      {weekDays.map((day) => {
                        const n = weekItems.filter((i) => i.data === isoDay(day)).length;
                        return (
                          <button key={isoDay(day)} type="button" className={`so-agday ${n ? "has" : ""}`}
                            title={t.addPostBtn}
                            onClick={() => { setAddDayIso(isoDay(day)); setAddTema(""); }}>
                            <em>{WD_SHORT[(day.getDay() + 6) % 7]}</em>
                            <strong>{day.getDate()}</strong>
                            {n > 0 && <span className="so-agdot" />}
                          </button>
                        );
                      })}
                    </div>
                    <ul className="so-aglist">
                      {weekItems.map((i) => (
                        <li key={i.id}><em>{dayLabel(i.data)}</em><span>{i.tema}</span></li>
                      ))}
                    </ul>
                  </section>

                  {weekItems.length > 0 && (
                    <section className="so-c">
                      <h4><BarChart3 size={14} /> {t.balanceLbl}</h4>
                      <div className="so-donut-row">
                        <div className="so-donut" style={{
                          background: `conic-gradient(${(() => {
                            const total = weekItems.length;
                            let acc = 0;
                            const cols = ["#9667ff", "#69e8cc", "#f4c779", "#c4a7ff", "#e8a87e", "#9fc6e8"];
                            return [...objetivoGroups.entries()].map(([, n], i) => {
                              const a = (acc / total) * 360; acc += n;
                              return `${cols[i % cols.length]} ${a}deg ${(acc / total) * 360}deg`;
                            }).join(",");
                          })()})`,
                        }}>
                          <span><strong>{weekItems.length}</strong>{t.postsLbl}</span>
                        </div>
                        <ul className="so-aglist">
                          {[...objetivoGroups.entries()].map(([k, n], i) => (
                            <li key={k}>
                              <span className="so-dot" style={{ background: ["#9667ff", "#69e8cc", "#f4c779", "#c4a7ff", "#e8a87e", "#9fc6e8"][i % 6] }} />
                              <span>{k}</span><em>{Math.round((n / weekItems.length) * 100)}%</em>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </section>
                  )}

                  <section className="so-c">
                    <h4><Sparkles size={14} /> {t.quickActs}</h4>
                    <div className="so-actcol">
                      <button className="button" disabled={busy || !kit || !weekItems.some((i) => !i.post_id)}
                        onClick={() => void genWeekArts(weekItems, refs)}>
                        <Sparkles size={13} /> {t.genWeekArts}
                      </button>
                      <button className="button button-glass" onClick={() => setAddOpen((o) => !o)}>
                        <Plus size={13} /> {t.addPostBtn}
                      </button>
                      <details className="so-refsblock sm">
                        <summary><ImagePlus size={12} /> {t.refTitle}
                          <span className="so-muted">{refs.length ? `${refs.length} · ` : ""}{t.refSub}</span>
                        </summary>
                        <RefPicker t={t} refs={refs} onChange={setRefs} sources={refSources} />
                      </details>
                      {addOpen && (
                        <div className="so-addform">
                          <input type="date" value={addDate} onChange={(e) => setAddDate(e.target.value)} />
                          <input value={addTema} onChange={(e) => setAddTema(e.target.value)} placeholder={t.planBriefPh} />
                          <select value={fmt} onChange={(e) => setFmt(e.target.value)}>
                            {FORMATOS.map((f) => <option key={f} value={f}>{(t.formats as Record<string, string>)[f] ?? f}</option>)}
                          </select>
                          <button className="st-btn st-btn-primary sm" disabled={busy || !addDate || addTema.trim().length < 2}
                            onClick={() => void addPlanItem()}>
                            <Plus size={12} /> {t.addPostBtn.replace("+ ", "")}
                          </button>
                        </div>
                      )}
                    </div>
                  </section>

                  {(d?.posts ?? []).some((p) => p.hashtags) && (
                    <section className="so-c">
                      <h4><Hash size={14} /> {t.supCont}</h4>
                      <div className="so-chips">
                        {[...new Set((d?.posts ?? []).flatMap((p) => String(p.hashtags ?? "").split(/\s+/).filter((h) => h.startsWith("#"))))]
                          .slice(0, 14).map((h) => <span key={h} className="so-chip">{h}</span>)}
                      </div>
                    </section>
                  )}
                </aside>
              </div>
            )}

            {/* ── ARTES E MATERIAIS ── */}
            {section === "biblioteca" && (
              <>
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
                {(d?.posts ?? []).some((p) => p.images.length) && (
                  <section className="so-c" style={{ marginBottom: 12 }}>
                    <h4><Brush size={14} /> {t.artsGen}</h4>
                    <div className="so-artgrid">
                      {d!.posts.flatMap((p) => p.images.map((u, i) => ({ u, p, i }))).map(({ u, p, i }) => (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img key={`${p.id}-${i}`} src={u} alt="" loading="lazy" onClick={() => setViewPost(p)} />
                      ))}
                    </div>
                  </section>
                )}
                {/* Biblioteca visual do Instagram — imagens reais do
                    estabelecimento agrupadas pela classificação cacheada
                    (Reference Intelligence §9; categorias vêm da análise). */}
                {igImgs.length > 0 && (
                  <section className="so-c" style={{ marginBottom: 12 }}>
                    <h4><Instagram size={14} /> {t.igLibTitle ?? "Biblioteca do Instagram"}</h4>
                    <div className="so-iglib">
                      {(() => {
                        const refMap = d?.ig?.refs ?? {};
                        const groups = new Map<string, string[]>();
                        for (const u of igImgs) {
                          const cats = refMap[u]?.cats ?? [];
                          const g = cats[0] ?? "__";
                          groups.set(g, [...(groups.get(g) ?? []), u]);
                        }
                        return [...groups.entries()].map(([g, urls]) => (
                          <div key={g} className="so-iglib-cat">
                            <em className="so-tag">{g === "__" ? (t.igLibUnclass ?? "sem classificação") : g}</em>
                            <div className="so-iglib-grid">
                              {urls.map((u) => {
                                const cats = refMap[u]?.cats ?? [];
                                const q = refMap[u]?.q;
                                return (
                                  <figure key={u} className="so-iglib-item" title={cats.join(", ") || undefined}>
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img src={u} alt="" loading="lazy" />
                                    <figcaption>
                                      {cats.slice(1).map((c) => <span key={c} className="so-chip">{c}</span>)}
                                      {typeof q === "number" && <span className="so-chip">{Math.round(q * 10)}/10</span>}
                                    </figcaption>
                                  </figure>
                                );
                              })}
                            </div>
                          </div>
                        ));
                      })()}
                    </div>
                  </section>
                )}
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
              </>
            )}

            {/* ── HISTÓRICO ── */}
            {section === "historico" && (
              !hist ? (
                <div className="so-empty sm"><Loader2 size={18} className="spin" /></div>
              ) : !hist.length ? (
                <div className="so-empty sm"><BarChart3 size={20} /><p>{t.histEmpty}</p></div>
              ) : (
                <div className="so-hist">
                  {hist.map((j) => (
                    <div key={j.id} className="so-hrow">
                      <span className={`so-hdot ${j.status}`} />
                      <strong>{(t.jobTypes as Record<string, string>)[j.tipo] ?? j.tipo}</strong>
                      <span className="so-muted">{j.etapa ?? ""}</span>
                      <span className={`so-chip ${j.status}`}>{(t.jobSt as Record<string, string>)[j.status] ?? j.status}</span>
                      {j.erro && <em className="so-herr">{j.erro}</em>}
                      <span className="so-muted">{j.created_at ? new Date(j.created_at).toLocaleString(loc.lang) : ""}</span>
                    </div>
                  ))}
                </div>
              )
            )}
          </div>
        </div>
      )}

      {viewPost && (() => {
        const meta = (viewPost.meta ?? {}) as Record<string, unknown>;
        const engine = String(meta.engine ?? (viewPost.spec ? "layers" : "gen"));
        const avaliacao = meta.avaliacao_humana as { nota?: string; motivos?: string[]; comentario?: string } | undefined;
        const editable = Boolean(meta.spec_editavel);
        const canLayerize = engine === "gen" && !editable;
        const motivos = (t.artMotivos ?? []) as string[];
        // Indicadores internos (motor, modelo, pipeline, custo, nota
        // automática) ficam apenas no meta — não são exibidos na UI.
        // O admin usa apenas as notas/tags de diagnóstico na avaliação.
        const isAdmin = d?.is_admin === true;
        return (
          <div className="so-modal" onClick={() => { setViewPost(null); setRateSel([]); setRateComment(""); }}>
            <div className="so-modal-box" onClick={(e) => e.stopPropagation()}>
              <button className="pe-reset so-modal-x" onClick={() => { setViewPost(null); setRateSel([]); setRateComment(""); }}><X size={14} /></button>
              {viewPost.images.map((u) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={u} src={u} alt="" className="so-modal-img"
                  style={{ cursor: "zoom-in" }} onClick={() => setZoomUrl(u)} />
              ))}
              {/* ações da arte */}
              <div className="so-vactions">
                <a className="button button-glass button-small" href={`${viewPost.images[0]}?download`} target="_blank" rel="noreferrer">
                  <Download size={13} /> {t.artDownload}
                </a>
                <button type="button" className="button button-glass button-small" title="WhatsApp"
                  onClick={() => void shareArt(viewPost, "wa")}>
                  <MessageCircle size={13} />
                </button>
                <button type="button" className="button button-glass button-small" title="Instagram"
                  onClick={() => void shareArt(viewPost, "ig")}>
                  <Instagram size={13} />
                </button>
                <button type="button" className="button button-glass button-small" title="TikTok"
                  onClick={() => void shareArt(viewPost, "tk")}>
                  <Music2 size={13} />
                </button>
                <button type="button" className="button button-glass button-small" title="Compartilhar"
                  onClick={() => void shareArt(viewPost, "native")}>
                  <Share2 size={13} />
                </button>
                <button type="button" className="button button-glass button-small"
                  onClick={() => setZoomUrl(viewPost.images[0] ?? null)}>
                  <ZoomIn size={13} /> {t.artZoom}
                </button>
                {(viewPost.spec || editable) && (
                  <button type="button" className="button button-glass button-small"
                    onClick={() => void openEditor(viewPost)}>
                    <Pencil size={13} /> {t.artEdit}
                  </button>
                )}
                {canLayerize && (
                  <button type="button" className="button button-primary button-small"
                    disabled={layerizing} onClick={() => void makeEditable(viewPost)}>
                    {layerizing ? <Loader2 size={13} className="spin" /> : <Wand2 size={13} />}
                    {layerizing ? t.artLayerizing : t.artMakeEditable}
                  </button>
                )}
                {editable && <span className="dash-hint"><Layers size={12} /> {t.artEditableHave}</span>}
              </div>
              {/* avaliação humana — calibra a memória criativa.
                  Cliente: Gostei / Não gostei (+ comentário opcional).
                  Admin: notas detalhadas + tags de diagnóstico. */}
              <div className="so-vrate">
                <span className="dash-hint">{t.artRate}:</span>
                {isAdmin ? (
                  <>
                    {(["excelente", "aprovado", "rejeitado"] as const).map((n) => (
                      <button key={n} type="button"
                        className={`button button-small ${avaliacao?.nota === n ? "button-primary" : "button-glass"}`}
                        onClick={() => void ratePost(viewPost.id, n)}>
                        {n === "excelente" ? <Star size={12} /> : n === "aprovado" ? <ThumbsUp size={12} /> : <ThumbsDown size={12} />}
                        {t.artRateOpts?.[n] ?? n}
                      </button>
                    ))}
                    {motivos.map((m) => (
                      <button key={m} type="button"
                        className={`button button-small ${rateSel.includes(m) ? "button-primary" : "button-glass"}`}
                        onClick={() => setRateSel((s) => s.includes(m) ? s.filter((x) => x !== m) : [...s, m])}>
                        {m}
                      </button>
                    ))}
                  </>
                ) : (
                  <>
                    <button type="button"
                      className={`button button-small ${avaliacao?.nota === "aprovado" || avaliacao?.nota === "excelente" ? "button-primary" : "button-glass"}`}
                      onClick={() => void ratePost(viewPost.id, "aprovado")}>
                      <ThumbsUp size={12} /> {t.artLike}
                    </button>
                    <button type="button"
                      className={`button button-small ${avaliacao?.nota === "rejeitado" ? "button-primary" : "button-glass"}`}
                      onClick={() => void ratePost(viewPost.id, "rejeitado")}>
                      <ThumbsDown size={12} /> {t.artDislike}
                    </button>
                    {avaliacao?.nota === "rejeitado" && !avaliacao?.comentario && (
                      <span className="so-vrate-comment">
                        <input value={rateComment} maxLength={400} placeholder={t.artDislikePh}
                          onChange={(e) => setRateComment(e.target.value)} />
                        <button type="button" className="button button-glass button-small"
                          disabled={!rateComment.trim()}
                          onClick={() => void ratePost(viewPost.id, "rejeitado", rateComment)}>
                          {t.artDislikeSend}
                        </button>
                      </span>
                    )}
                    {avaliacao?.nota === "rejeitado" && avaliacao?.comentario && (
                      <em className="so-muted">“{avaliacao.comentario}”</em>
                    )}
                  </>
                )}
              </div>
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
        );
      })()}

      {zoomUrl && (
        <div className="so-modal so-zoom" onClick={() => setZoomUrl(null)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={zoomUrl} alt="" className="so-zoom-img" />
        </div>
      )}

      {delTarget && (
        <div className="so-modal" onClick={() => setDelTarget(null)}>
          <div className="so-modal-box so-confirm" onClick={(e) => e.stopPropagation()}>
            <button className="pe-reset so-modal-x" onClick={() => setDelTarget(null)}><X size={14} /></button>
            <h4><Trash2 size={15} /> {delTarget.kind === "kit" ? `${t.kitDelete} — v${delTarget.versao}` : t.postDelete}</h4>
            <p>{delTarget.kind === "kit" ? t.kitDelConfirm : t.postDelConfirm}</p>
            <div className="acct-confirm-btns">
              <button type="button" className="button acct-del-btn"
                onClick={() => void (delTarget.kind === "kit" ? removeKit(delTarget.id) : removePost(delTarget.id))}>
                <Trash2 size={14} /> {delTarget.kind === "kit" ? t.kitDelete : t.postDelete}
              </button>
              <button type="button" className="button button-glass"
                onClick={() => setDelTarget(null)}>
                {t.kitDelNo}
              </button>
            </div>
          </div>
        </div>
      )}

      {paywallOpen && <UpgradeModal loc={loc}
        onClose={() => setPaywallOpen(false)}
        onPaid={() => { setError(""); setPaywallOpen(false); }} />}
    </div>
  );
}

function Field({ label, v }: { label: string; v: unknown }) {
  if (typeof v !== "string" || !v.trim()) return null;
  return (
    <div className="so-pmeta-row">
      <dt>{label}</dt><dd>{v}</dd>
    </div>
  );
}

function FieldRow({ Icon, label, v }: { Icon: LucideIcon; label: string; v: unknown }) {
  if (typeof v !== "string" || !v.trim()) return null;
  return (
    <div className="so-frow">
      <em><Icon size={13} /> {label}</em>
      <p>{v}</p>
    </div>
  );
}
