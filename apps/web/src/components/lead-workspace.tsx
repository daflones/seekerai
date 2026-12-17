"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import {
  AlertTriangle, Check, Copy, Download, ExternalLink, Eye, Heart, ImagePlus, Instagram, Loader2,
  Lock, MapPin, MessageSquareText, NotebookPen, Pencil, Phone, Plus, RotateCcw, Sparkles, Star, Trash2, Globe, Users,
  MessageCircle, FileText, MonitorSmartphone, Palette, Power,
} from "lucide-react";
import { callAction, fmtCompact, igHandle, igUrl, LEAD_STATUS, placeImageSrc, type LeadRow } from "@/lib/app-client";
import { promptFor } from "@/lib/ai-prompts";
import { POST_PRESETS, type PostFormat, type PostPreset } from "@/lib/posts/presets";
import { formatMoney, type Currency, type Lang } from "@/lib/i18n/shared";
import { getMessages, type Messages } from "@/lib/i18n/messages";
import { callingCodeFor, toE164 } from "@/lib/phone";
import { LeadAssistant } from "./lead-assistant";
import { ContractBuilder } from "./contract-builder";
import { GenActivity, type GenEvent } from "./gen-activity";
import { isCreditsError, OutOfCredits } from "./out-of-credits";
import { UpgradeModal } from "./upgrade-modal";
import { copyText } from "./toast-host";

interface OutputRow {
  id: string;
  tipo: "sales_reply" | "deep_strategy" | "generate_brandkit" | "generate_site" | "generate_image" | "image_prompt" | "generate_post";
  conteudo: string;
  modelo: string | null;
  created_at: string;
}

const NEXT_STAGE: Record<string, LeadRow["status"] | undefined> = {
  novo: "contatado", contatado: "respondeu", respondeu: "proposta", proposta: "ganho",
};

export function LeadWorkspace({ lead: initialLead, outputs: initialOutputs, serviceName, enabledActions, siteSlug, siteActive = null, siteOffMotivo = null, siteWarn = null, senderName = null, currency = "brl", lang = "pt", trial = false, dailyActive = true, canEditSite = false, t = getMessages("pt").lead, statusLabels = getMessages("pt").leadsPage.status }: {
  lead: LeadRow;
  outputs: OutputRow[];
  serviceName: string;
  enabledActions: string[];
  siteSlug?: string | null;
  siteActive?: boolean | null;
  siteOffMotivo?: string | null;
  siteWarn?: { kind: "plan_grace" | "domain_cover" | "domain_grace"; deadline: string | null } | null;
  senderName?: string | null;
  currency?: Currency;
  lang?: Lang;
  trial?: boolean;
  dailyActive?: boolean;
  canEditSite?: boolean;
  t?: Messages["lead"];
  statusLabels?: Record<string, string>;
}) {
  const OUTPUT_LABEL = t.outLabels;
  const router = useRouter();
  const [lead, setLead] = useState(initialLead);
  const [outputs, setOutputs] = useState(initialOutputs);
  const [notas, setNotas] = useState(initialLead.notas ?? "");
  const [imagePrompt, setImagePrompt] = useState("");
  const [postFormat, setPostFormat] = useState<PostFormat>("feed");
  const [postPreset, setPostPreset] = useState<PostPreset>("promo_semana");
  const [postPrompt, setPostPrompt] = useState("");
  const [open, setOpen] = useState<Record<string, boolean>>({});
  // Espaço social do lead — botão cria o espaço e abre no Social Studio.
  const [socialWs, setSocialWs] = useState<{ id: string; status?: string } | null>(null);
  const [socialBusy, setSocialBusy] = useState<string | null>(null);

  const loadSocial = async () => {
    const j = await fetch("/api/social/workspaces").then((r) => r.json()).catch(() => null);
    const ws = (j?.workspaces ?? []).find(
      (w: { lead_id?: string }) => w.lead_id === lead.id) ?? null;
    setSocialWs(ws);
  };
  useEffect(() => { void loadSocial(); }, [lead.id]);

  const socialAction = async (kind: "create") => {
    setSocialBusy(kind);
    try {
      await fetch("/api/social/workspaces", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ leadId: lead.id }),
      });
      await loadSocial();
    } finally { setSocialBusy(null); }
  };
  // Uma flag por ação — site pode gerar em background enquanto a pessoa
  // gera imagem, estratégia ou mensagem ao mesmo tempo.
  const [busy, setBusy] = useState<Set<string>>(new Set());
  const isBusy = (k: string) => busy.has(k);
  function setBusyKey(k: string, on: boolean) {
    setBusy((cur) => {
      const next = new Set(cur);
      if (on) next.add(k); else next.delete(k);
      return next;
    });
  }
  const [error, setError] = useState("");
  const [paywallOpen, setPaywallOpen] = useState(false);
  const [notice, setNotice] = useState("");
  // Qualquer ação que falha por saldo (site, mensagem, imagem, post)
  // abre o modal de oferta — a pessoa paga ali sem sair do lead.
  useEffect(() => {
    if (error && isCreditsError(error)) setPaywallOpen(true);
  }, [error]);
  const loc = { lang, currency, region: currency === "brl" ? "BR" : "US", isBrazil: currency === "brl" };
  // Imagens de referência anexadas pelo usuário (até 5) — viram fotos
  // reais no pipeline do site junto com Maps/Instagram.
  const [refImgs, setRefImgs] = useState<string[]>([]);
  const [refBusy, setRefBusy] = useState(false);
  const [regenOpen, setRegenOpen] = useState(false);
  const refInput = useRef<HTMLInputElement>(null);
  const [siteOn, setSiteOn] = useState(siteActive !== false);
  const [offMotivo, setOffMotivo] = useState(siteOffMotivo);
  const [siteToggleBusy, setSiteToggleBusy] = useState(false);
  const [wonOpen, setWonOpen] = useState(false);
  const [contractOpen, setContractOpen] = useState(false);
  const tc = getMessages(lang).contract;
  const [wonValue, setWonValue] = useState("");
  const wonPending = useRef<LeadRow["status"] | null>(null);

  const canSite = enabledActions.includes("generate_site");
  const canBrand = enabledActions.includes("generate_brandkit");
  // Kit mais recente: output salvo pela geração ou o que já está no lead.
  const latestKit = outputs.find((o) => o.tipo === "generate_brandkit");
  const kitData = (() => {
    const raw = latestKit?.conteudo ?? (lead.dados?.brandKit ? JSON.stringify(lead.dados.brandKit) : null);
    if (!raw) return null;
    try {
      const j = JSON.parse(raw) as Record<string, unknown>;
      return j?.cores ? j as {
        cores: { acento?: string; secundaria?: string; acentoInk?: string; fundo?: string; fundo2?: string; painel?: string; painel2?: string; texto?: string; muted?: string };
        fontes?: { titulo?: string; corpo?: string };
        radius?: string; mood?: string; estilo?: string; fonte?: string;
      } : null;
    } catch { return null; }
  })();
  const hasKit = Boolean(latestKit || lead.dados?.brandKit);
  const siteCheck = (lead as LeadRow & {
    dados?: { siteCheck?: { estado?: string; sinais?: string[] } | null } | null;
  }).dados?.siteCheck ?? null;
  const ig = (lead as LeadRow & {
    dados?: { ig?: { seguidores?: number | null; posts?: number | null; curtidas?: number | null; foto?: string | null; bio?: string | null } | null } | null;
  }).dados?.ig ?? null;
  const siteCheckLabel = siteCheck?.estado === "desatualizado" ? t.labels.siteOld
    : siteCheck?.estado === "fora" ? t.labels.siteOut
    : siteCheck?.estado === "bom" ? t.labels.siteBom
    : siteCheck?.estado === "ok" ? t.labels.siteComum : null;
  const canImage = enabledActions.includes("generate_image");
  // wa.me precisa do DDI do país do lead — "+55" cego quebra número gringo.
  const leadPais = lead.pais
    ?? (typeof (lead.dados as Record<string, unknown> | null | undefined)?.pais === "string"
      ? (lead.dados as Record<string, unknown>).pais as string : null);
  const waDigits = toE164(lead.telefone, callingCodeFor(leadPais));
  const waLink = waDigits ? `https://wa.me/${waDigits}` : null;
  const waMsgLink = (text: string) =>
    waDigits ? `https://wa.me/${waDigits}?text=${encodeURIComponent(text)}` : null;
  const hasStrategy = outputs.some((o) => o.tipo === "deep_strategy");
  const latestReply = outputs.find((o) => o.tipo === "sales_reply");
  const latestImage = outputs.find((o) => o.tipo === "generate_image");
  const hasSite = Boolean(siteSlug);
  // URL pública do site: <slug>.seekerai.com.br (site-renderer). O caminho
  // /site/<slug> no app principal continua valendo como fallback.
  const siteHref = siteSlug ? `https://${siteSlug}.seekerai.com.br` : null;
  const siteAbsoluteUrl = () =>
    siteSlug ? `https://${siteSlug}.seekerai.com.br` : "";
  const sitePoller = useRef<ReturnType<typeof setInterval> | null>(null);
  const siteStream = useRef<EventSource | null>(null);
  const [siteActivity, setSiteActivity] = useState<{ progresso: number; etapa: string | null; eventos: GenEvent[] } | null>(null);

  function stopSiteWatch() {
    if (sitePoller.current) clearInterval(sitePoller.current);
    sitePoller.current = null;
    siteStream.current?.close();
    siteStream.current = null;
  }

  // Um fetch de status — poll de segurança + evento terminal do SSE.
  // kind = ação do job (site ou brand kit) — define flag e mensagem.
  async function checkSiteJob(jobId: string, kind: "generate_site" | "generate_brandkit" = "generate_site"): Promise<boolean> {
    const res = await fetch(`/api/ai-jobs/${jobId}`, { cache: "no-store" }).catch(() => null);
    const data = res ? (await res.json().catch(() => null)) as { job?: { status: string; erro?: string | null; progresso?: number; etapa?: string | null; eventos?: GenEvent[] } } | null : null;
    if (!data?.job) return false;
    if (data.job.status === "running") {
      // Sem SSE (edge fallback), o poll alimenta o feed pelo banco.
      if (siteStream.current?.readyState !== 1) {
        setSiteActivity({
          progresso: data.job.progresso ?? 0,
          etapa: data.job.etapa ?? null,
          eventos: data.job.eventos ?? [],
        });
      }
      return false;
    }
    stopSiteWatch();
    setSiteActivity(null);
    setBusyKey(kind, false);
    if (data.job.status === "done") {
      setNotice(kind === "generate_brandkit" ? t.brandDone : t.siteDone);
      router.refresh();
    } else {
      setError(data.job.erro ?? t.errNoContent);
    }
    return true;
  }

  // Site completo leva minutos quando o provedor principal falha e o
  // fallback gratuito assume — roda como job no servidor, com polling.
  function pollSiteJob(jobId: string, kind: "generate_site" | "generate_brandkit" = "generate_site") {
    stopSiteWatch();
    // SSE do Gen Service — eventos em tempo real; falha quieta quando a
    // edge responde (sem serviço) e o poll cobre com os eventos do banco.
    const es = new EventSource(`/api/gen-stream/${jobId}`);
    siteStream.current = es;
    es.onmessage = (m) => {
      try {
        const e = JSON.parse(m.data) as GenEvent & { done?: boolean };
        setSiteActivity((prev) => ({
          progresso: e.p ?? prev?.progresso ?? 0,
          etapa: e.etapa ?? prev?.etapa ?? null,
          eventos: [...(prev?.eventos ?? []), e],
        }));
        if (typeof e.done === "boolean") void checkSiteJob(jobId, kind);
      } catch { /* ping */ }
    };
    sitePoller.current = setInterval(() => { void checkSiteJob(jobId, kind); }, 5000);
  }

  // Ao voltar na página com uma geração em andamento, retoma o polling.
  useEffect(() => {
    void (async () => {
      const res = await fetch(`/api/ai-jobs?leadId=${lead.id}`, { cache: "no-store" }).catch(() => null);
      const data = res ? (await res.json().catch(() => null)) as { job?: { id: string; status: string; progresso?: number; etapa?: string | null; eventos?: GenEvent[] } | null } | null : null;
      if (data?.job?.status === "running") {
        const kind = (data.job as { tipo?: string }).tipo === "generate_brandkit" ? "generate_brandkit" as const : "generate_site" as const;
        setBusyKey(kind, true);
        setSiteActivity({ progresso: data.job.progresso ?? 0, etapa: data.job.etapa ?? null, eventos: data.job.eventos ?? [] });
        pollSiteJob(data.job.id, kind);
      }
    })();
    return () => { stopSiteWatch(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function uploadRefs(files: FileList | File[]) {
    const list = [...files].filter((f) => f.type.startsWith("image/"));
    if (!list.length) return;
    if (refImgs.length + list.length > 5) { setError(t.refImgLimit); return; }
    setRefBusy(true);
    setError("");
    for (const f of list) {
      const form = new FormData();
      form.append("file", f);
      const res = await fetch("/api/sites/refs", { method: "POST", body: form }).catch(() => null);
      const data = res ? (await res.json().catch(() => null)) as { url?: string; error?: string } | null : null;
      if (res?.ok && data?.url) setRefImgs((cur) => [...cur.slice(0, 4), data.url!]);
      else { setError(data?.error ?? t.refImgErr); break; }
    }
    setRefBusy(false);
    if (refInput.current) refInput.current.value = "";
  }

  const refPicker = (compact = false) => <div className={`lead-refs${compact ? " is-compact" : ""}`}>
    <div className="lead-refs-head">
      <strong><ImagePlus size={13} />{t.refImgs}</strong>
      {!compact && <small>{t.refImgsHint}</small>}
    </div>
    <div className="lead-refs-row">
      {refImgs.map((u) => <span key={u} className="lead-ref-thumb">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img loading="lazy" decoding="async" src={u} alt="" />
        <button type="button" aria-label="×" onClick={() => setRefImgs((cur) => cur.filter((x) => x !== u))}>×</button>
      </span>)}
      {refImgs.length < 5 && <button type="button" className="lead-ref-add" disabled={refBusy}
        onClick={() => refInput.current?.click()}>
        {refBusy ? <Loader2 size={14} className="spin" /> : <Plus size={14} />}
        <span>{t.refImgAdd}</span>
      </button>}
    </div>
    <input ref={refInput} type="file" accept="image/*" multiple hidden
      onChange={(e) => { if (e.target.files?.length) void uploadRefs(e.target.files); }} />
  </div>;

  // Etapa 1 da jornada — a identidade visual sai do Instagram do lugar
  // (cores medidas + estilo + fontes) e fica salva em dados.brandKit;
  // o site gerado depois puxa daqui.
  async function generateBrandKit() {
    if (isBusy("generate_brandkit")) return;
    setBusyKey("generate_brandkit", true);
    setError("");
    setNotice("");
    const res = await fetch("/api/ai-jobs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        leadId: lead.id,
        tipo: "generate_brandkit",
        serviceSlug: lead.service_slug,
        requestRef: crypto.randomUUID(),
        lang,
        prompt: `Extraia a identidade visual de ${lead.nome} — cores, fontes e estilo — a partir do Instagram ${lead.instagram ?? ""}`.trim(),
        context: {
          nome: lead.nome,
          categoria: lead.categoria,
          cidade: lead.cidade,
          instagram: lead.instagram,
        },
      }),
    }).catch(() => null);
    const data = res ? (await res.json().catch(() => null)) as { jobId?: string; error?: string } | null : null;
    if (!res?.ok || !data?.jobId) {
      setBusyKey("generate_brandkit", false);
      setError(data?.error ?? t.errNoContent);
      return;
    }
    setSiteActivity({ progresso: 0, etapa: null, eventos: [] });
    pollSiteJob(data.jobId, "generate_brandkit");
  }

  async function generateSite(regen = false) {
    if (isBusy("generate_site")) return;
    setBusyKey("generate_site", true);
    setError("");
    setNotice("");
    const res = await fetch("/api/ai-jobs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        leadId: lead.id,
        tipo: "generate_site",
        serviceSlug: lead.service_slug,
        requestRef: crypto.randomUUID(),
        lang,
        prompt: promptFor("generate_site", lead, serviceName, lang),
        context: {
          nome: lead.nome,
          categoria: lead.categoria,
          endereco: lead.endereco,
          cidade: lead.cidade,
          uf: lead.uf,
          telefone: lead.telefone,
          site: lead.site,
          avaliacao: lead.avaliacao,
          totalAvaliacoes: lead.total_avaliacoes,
          imagem: lead.imagem,
          mapsUrl: lead.maps_url,
          // Referências do usuário entram como fotos reais do pipeline.
          ...(refImgs.length ? { imagens: refImgs } : {}),
          // Regeneração: rota a variante de layout — outro design, mesmo link.
          // Seed cresce a cada versão — cada regeneração gira o esquema
          // de cor mais um passo no círculo (nunca repete as 3 primeiras).
          ...(regen ? { variantSeed: outputs.filter((o) => o.tipo === "generate_site").length + 1 } : {}),
        },
      }),
    }).catch(() => null);
    const data = res ? (await res.json().catch(() => null)) as { jobId?: string; error?: string } | null : null;
    if (!res?.ok || !data?.jobId) {
      setBusyKey("generate_site", false);
      setError(data?.error ?? t.errNoContent);
      return;
    }
    setRegenOpen(false);
    setSiteActivity({ progresso: 0, etapa: null, eventos: [] });
    pollSiteJob(data.jobId);
  }

  async function generate(tipo: "sales_reply" | "deep_strategy", extra?: { prompt?: string; context?: Record<string, unknown> }) {
    if (isBusy(tipo)) return;
    setBusyKey(tipo, true);
    setError("");
    setNotice("");
    const res = await callAction<{ conteudo?: string; modelo?: string; creditosCobrados?: number }>(
      "ai-generate",
      {
        action: tipo,
        serviceSlug: lead.service_slug,
        businessRef: lead.id,
        requestRef: crypto.randomUUID(),
        lang,
        prompt: promptFor(tipo, lead, serviceName, lang) + (extra?.prompt ?? ""),
        context: {
          nome: lead.nome,
          categoria: lead.categoria,
          endereco: lead.endereco,
          cidade: lead.cidade,
          uf: lead.uf,
          telefone: lead.telefone,
          site: lead.site,
          avaliacao: lead.avaliacao,
          totalAvaliacoes: lead.total_avaliacoes,
          imagem: lead.imagem,
          mapsUrl: lead.maps_url,
          ...extra?.context,
        },
      },
    );
    if (!res.ok || !res.data.conteudo) {
      setBusyKey(tipo, false);
      setError(res.ok ? t.errNoContent : res.error);
      return;
    }
    const save = await fetch(`/api/leads/${lead.id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tipo, conteudo: res.data.conteudo, modelo: res.data.modelo ?? null }),
    });
    const saved = (await save.json().catch(() => null)) as { output?: OutputRow } | null;
    if (saved?.output) {
      setOutputs((list) => [{ ...saved.output!, conteudo: res.data.conteudo! }, ...list]);
      setOpen((o) => ({ ...o, [saved.output!.id]: true }));
    }
    setBusyKey(tipo, false);
    setNotice(`${OUTPUT_LABEL[tipo]} ${t.genDone}`);
  }

  // Etapa 2 da jornada — a mensagem sai com o link do site e assinada
  // com o nome de quem está vendendo (perfil da conta).
  function generateOutreach() {
    const site = siteAbsoluteUrl();
    const linkRule: Record<string, string> = site ? {
      pt: `\n\nO site de demonstração já está pronto: ${site} — inclua o link na mensagem de forma natural (ex.: "montei uma prévia do site pra você ver"). IMPORTANTE: escreva a URL pura, exatamente como está — nunca use formato markdown [texto](url), colchetes ou aspas em volta do link, e cite o link uma única vez.`,
      en: `\n\nThe demo site is ready: ${site} — include the link naturally in the message (e.g. "I put together a site preview for you"). IMPORTANT: write the plain URL exactly as-is — never use markdown [text](url), brackets or quotes around the link, and mention it only once.`,
      es: `\n\nEl sitio de demostración ya está listo: ${site} — incluye el enlace de forma natural. IMPORTANTE: escribe la URL pura, tal cual — nunca uses markdown [texto](url), corchetes ni comillas alrededor del enlace, y menciónalo una sola vez.`,
      fr: `\n\nLe site de démonstration est prêt : ${site} — incluez le lien naturellement. IMPORTANT : écrivez l'URL brute telle quelle — jamais de markdown [texte](url), crochets ou guillemets autour du lien, et ne le citez qu'une seule fois.`,
      de: `\n\nDie Demo-Website ist fertig: ${site} — fügen Sie den Link natürlich ein. WICHTIG: Schreiben Sie die reine URL genau so — niemals Markdown [Text](url), Klammern oder Anführungszeichen um den Link, und erwähnen Sie ihn nur einmal.`,
      it: `\n\nIl sito demo è pronto: ${site} — includi il link in modo naturale. IMPORTANTE: scrivi l'URL puro così com'è — mai markdown [testo](url), parentesi quadre o virgolette attorno al link, e citalo una sola volta.`,
    } : { pt: "", en: "", es: "", fr: "", de: "", it: "" };
    const signRule: Record<string, string> = senderName ? {
      pt: `\nAssine a mensagem como "${senderName}".`,
      en: `\nSign the message as "${senderName}".`,
      es: `\nFirma el mensaje como "${senderName}".`,
      fr: `\nSignez le message « ${senderName} ».`,
      de: `\nUnterschreiben Sie die Nachricht als "${senderName}".`,
      it: `\nFirma il messaggio come "${senderName}".`,
    } : { pt: "", en: "", es: "", fr: "", de: "", it: "" };
    void generate("sales_reply", {
      prompt: linkRule[lang] + signRule[lang],
      context: { remetente: senderName ?? undefined, siteUrl: site || undefined },
    });
  }

  async function generateImage(kind: "generate_image" | "image_prompt" = "generate_image", preset?: string) {
    const prompt = (preset ?? imagePrompt).trim();
    if (isBusy(kind) || !prompt) return;
    setBusyKey(kind, true);
    setError("");
    setNotice("");
    const res = await callAction<{ conteudo?: string; imagens?: string[]; modelo?: string; creditosCobrados?: number }>(
      "ai-generate",
      {
        action: kind,
        serviceSlug: lead.service_slug,
        businessRef: lead.id,
        requestRef: crypto.randomUUID(),
        lang,
        prompt,
        context: {
          nome: lead.nome,
          categoria: lead.categoria,
          cidade: lead.cidade,
          uf: lead.uf,
        },
      },
    );
    const conteudo = !res.ok ? null : kind === "image_prompt" ? res.data.conteudo : res.data.imagens?.[0];
    if (!res.ok || !conteudo) {
      setBusyKey(kind, false);
      setError(res.ok ? (kind === "generate_image" ? t.errNoImage : t.errNoContent) : res.error);
      return;
    }
    const save = await fetch(`/api/leads/${lead.id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tipo: kind, conteudo, modelo: res.data.modelo ?? null }),
    });
    const saved = (await save.json().catch(() => null)) as { output?: OutputRow } | null;
    if (saved?.output) {
      setOutputs((list) => [{ ...saved.output!, conteudo }, ...list]);
      setOpen((o) => ({ ...o, [saved.output!.id]: true }));
    }
    setImagePrompt("");
    setBusyKey(kind, false);
    setNotice(kind === "image_prompt" ? t.promptDone : t.genDone);
  }

  // Posts: a rota /api/posts cobra a ação na edge, renderiza os PNGs
  // com as fotos reais do lead e grava o output — aqui só entra na lista.
  async function generatePost() {
    if (isBusy("generate_post")) return;
    setBusyKey("generate_post", true);
    setError("");
    setNotice("");
    const res = await fetch("/api/posts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        leadId: lead.id,
        preset: postPreset === "livre" ? undefined : postPreset,
        prompt: postPrompt.trim() || undefined,
        formato: postFormat,
      }),
    }).catch(() => null);
    const data = res ? (await res.json().catch(() => null)) as {
      images?: string[]; caption?: string; hashtags?: string;
      output?: OutputRow; error?: string;
    } | null : null;
    if (!res?.ok || !data?.images?.length) {
      setBusyKey("generate_post", false);
      setError(data?.error ?? t.errNoContent);
      return;
    }
    const conteudo = JSON.stringify({
      images: data.images, caption: data.caption ?? "",
      hashtags: data.hashtags ?? "", formato: postFormat, preset: postPreset,
    });
    if (data.output) {
      setOutputs((list) => [{ ...data.output!, conteudo }, ...list]);
      setOpen((o) => ({ ...o, [data.output!.id]: true }));
    }
    setPostPrompt("");
    setBusyKey("generate_post", false);
    setNotice(t.genDone);
  }

  async function patch(body: Record<string, unknown>): Promise<boolean> {
    const res = await fetch(`/api/leads/${lead.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }).catch(() => null);
    return res?.ok === true;
  }

  function changeStatus(next: LeadRow["status"]) {
    if (next === "ganho" && lead.status !== "ganho") {
      wonPending.current = next;
      setWonValue(lead.valor_fechado ? String(lead.valor_fechado) : "");
      setWonOpen(true);
      return;
    }
    const prev = lead.status;
    setLead((l) => ({ ...l, status: next }));
    void patch({ status: next }).then((ok) => {
      if (!ok) { setLead((l) => ({ ...l, status: prev })); setError(t.saveErr); }
    });
  }

  function advanceStage() {
    const next = NEXT_STAGE[lead.status];
    if (!next || isBusy("stage")) return;
    changeStatus(next);
  }

  async function confirmWon(withValue: boolean) {
    const value = withValue ? Number(wonValue.replace(/\./g, "").replace(",", ".")) : null;
    const status = wonPending.current ?? "ganho";
    wonPending.current = null;
    setWonOpen(false);
    const patchBody: Record<string, unknown> = { status };
    if (withValue && Number.isFinite(value) && value! >= 0) patchBody.valor_fechado = value;
    const prev = lead;
    setLead((l) => ({ ...l, status, valor_fechado: (patchBody.valor_fechado as number | undefined) ?? l.valor_fechado }));
    setBusyKey("stage", true);
    const ok = await patch(patchBody);
    setBusyKey("stage", false);
    if (!ok) { setLead(prev); setError(t.saveErr); return; }
    router.refresh();
  }

  async function removeLead() {
    if (isBusy("delete") || !confirm(`${t.confirmDelete} "${lead.nome}" ${t.confirmDeleteSuffix}`)) return;
    setBusyKey("delete", true);
    const res = await fetch(`/api/leads/${lead.id}`, { method: "DELETE" });
    if (res.ok) router.replace("/app/leads");
    else { setBusyKey("delete", false); setError(t.errDelete); }
  }

  function openSite(html: string) {
    if (siteSlug) { window.open(`https://${siteSlug}.seekerai.com.br`, "_blank", "noopener"); return; }
    const blob = new Blob([html], { type: "text/html" });
    window.open(URL.createObjectURL(blob), "_blank", "noopener");
  }

  async function copy(text: string) {
    await copyText(text, t.copied);
    setNotice(t.copied);
  }

  async function toggleSite() {
    if (!siteSlug || siteToggleBusy) return;
    setSiteToggleBusy(true);
    setError("");
    try {
      const res = await fetch("/api/sites/status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug: siteSlug, active: !siteOn }),
      });
      if (!res.ok) throw new Error();
      const next = !siteOn;
      setSiteOn(next);
      setOffMotivo(next ? null : "manual");
    } catch {
      setError(t.siteToggleErr);
    } finally {
      setSiteToggleBusy(false);
    }
  }

  return <>
    <header className="lead-head">
      {placeImageSrc(lead.imagem) && <div className="lead-photo" style={{ backgroundImage: `url(${placeImageSrc(lead.imagem)})` }} role="img" aria-label={lead.nome} />}
      <div className="lead-head-main">
        <div className="lead-head-top">
          <h1>{lead.nome}</h1>
          <select
            aria-label="Status do lead"
            value={lead.status}
            className={`lead-status lead-status-${lead.status}`}
            onChange={(e) => changeStatus(e.target.value as LeadRow["status"])}
          >
            {LEAD_STATUS.map(([v]) => <option key={v} value={v}>{statusLabels[v] ?? v}</option>)}
          </select>
          {NEXT_STAGE[lead.status] && (
            <button type="button" className="lead-next-stage" disabled={isBusy("stage")}
              onClick={advanceStage} title={statusLabels[NEXT_STAGE[lead.status]!]}>
              {t.nextStage} → {statusLabels[NEXT_STAGE[lead.status]!] ?? NEXT_STAGE[lead.status]}
            </button>
          )}
          {lead.status === "ganho" && lead.valor_fechado != null && (
            <button type="button" className="lead-won-value" onClick={() => { wonPending.current = "ganho"; setWonValue(String(lead.valor_fechado)); setWonOpen(true); }}>
              {t.wonBadge} {formatMoney(Math.round(lead.valor_fechado * 100), currency)}
            </button>
          )}
          <button type="button" className="lead-head-del" disabled={isBusy("delete")}
            onClick={() => void removeLead()} title={t.delete} aria-label={t.delete}>
            <Trash2 size={15} />
          </button>
        </div>
        {lead.categoria && <span className="seek-category">{lead.categoria} · {serviceName}</span>}
        {lead.endereco && <p className="seek-line"><MapPin size={12} />{[lead.endereco, lead.cidade, lead.uf].filter(Boolean).join(" · ")}</p>}
        <div className="lead-contacts">
          {lead.telefone && <a className="seek-badge seek-badge-ok" href={waLink ?? "#"} target="_blank" rel="noopener noreferrer"><Phone size={11} />{lead.telefone}</a>}
          {lead.whatsapp === "sim" && <span className="seek-badge seek-badge-ok"><MessageCircle size={11} />{t.labels.waYes}</span>}
          {lead.whatsapp === "nao" && <span className="seek-badge">{t.labels.waNo}</span>}
          {lead.avaliacao !== null && <span className="seek-badge"><Star size={11} />{lead.avaliacao.toFixed(1)}{lead.total_avaliacoes ? ` · ${lead.total_avaliacoes} ${t.labels.rating}` : ""}</span>}
          {lead.site
            ? <a className="seek-badge seek-badge-ok" href={lead.site} target="_blank" rel="noopener noreferrer"><Globe size={11} />{t.labels.siteYes}<ExternalLink size={10} /></a>
            : <span className="seek-badge seek-badge-gap">{t.labels.siteNo}</span>}
          {siteCheckLabel && <span
            className={`seek-badge ${siteCheck!.estado === "bom" ? "seek-badge-ok" : siteCheck!.estado === "ok" ? "" : "seek-badge-gap"}`}
            title={(siteCheck!.sinais ?? []).join(" · ")}>
            {siteCheckLabel}
          </span>}
          {lead.instagram && !ig && igUrl(lead.instagram) && <a className="seek-badge" href={igUrl(lead.instagram)!} target="_blank" rel="noopener noreferrer"><Instagram size={11} />@{igHandle(lead.instagram)}</a>}
          {lead.maps_url && <a className="seek-badge" href={lead.maps_url} target="_blank" rel="noopener noreferrer"><MapPin size={11} />Maps<ExternalLink size={10} /></a>}
        </div>
        {ig && igUrl(lead.instagram) && <a className="seek-ig" href={igUrl(lead.instagram)!}
          target="_blank" rel="noopener noreferrer" title={ig.bio ?? ""}>
          <span className="seek-ig-head">
            {ig.foto
              // eslint-disable-next-line @next/next/no-img-element -- CDN do Instagram
              ? <img className="seek-ig-pic" src={ig.foto} alt="" loading="lazy" />
              : <span className="seek-ig-pic seek-ig-pic-empty"><Instagram size={12} /></span>}
            <span className="seek-ig-handle">@{igHandle(lead.instagram)}</span>
            <ExternalLink className="seek-ig-ext" size={11} />
          </span>
          {(ig.seguidores != null || ig.posts != null || ig.curtidas != null) && <span className="seek-ig-stats">
            {ig.seguidores != null && <span className="seek-ig-stat"><Users size={11} />{fmtCompact(ig.seguidores, lang)}</span>}
            {ig.posts != null && <span className="seek-ig-stat">{fmtCompact(ig.posts, lang)} posts</span>}
            {ig.curtidas != null && <span className="seek-ig-stat"><Heart size={11} />{fmtCompact(ig.curtidas, lang)}/post</span>}
          </span>}
        </a>}
        {ig?.bio && <p className="lead-ig-bio">{ig.bio}</p>}
      </div>
    </header>

    {error && (isCreditsError(error)
      ? <OutOfCredits onPaid={() => setError("")} loc={loc} lang={lang} trial={trial} expired={trial && !dailyActive} />
      : <p role="alert" className="auth-error">{error}</p>)}
    {paywallOpen && <UpgradeModal loc={loc}
      onClose={() => setPaywallOpen(false)}
      onPaid={() => { setError(""); router.refresh(); }} />}
    {notice && <p role="status" className="notice-ok"><Sparkles size={14} />{notice}</p>}
    {siteActivity && <GenActivity events={siteActivity.eventos} running lang={lang} />}

    <section className="lead-journey">
      <h2><Sparkles size={17} /> {t.journey}</h2>
      <ol className="lead-steps">
        {canBrand && <li className={`lead-step ${hasKit ? "is-done" : "is-active"}`}>
          <div className="lead-step-head">
            <span className="lead-step-num">{hasKit ? <Check size={13} /> : 1}</span>
            <div><strong>{t.stepBrand}</strong><small>{t.stepBrandHint}</small></div>
          </div>
          {hasKit && kitData ? <div className="lead-brandkit">
            <div className="lead-brandkit-swatches" role="img" aria-label={t.stepBrand}>
              {[kitData.cores.fundo, kitData.cores.painel, kitData.cores.acento, kitData.cores.secundaria, kitData.cores.texto]
                .filter((c): c is string => typeof c === "string" && c.length > 0)
                .map((c, i) => <span key={`${c}-${i}`} className="lead-brandkit-dot" style={{ background: c }} title={c} />)}
            </div>
            <div className="lead-brandkit-meta">
              {kitData.estilo && <small className="lead-brandkit-estilo">{kitData.estilo}</small>}
              <small className="lead-brandkit-fonts">
                {kitData.fontes?.titulo && <span>{kitData.fontes.titulo}</span>}
                {kitData.fontes?.corpo && <span>{kitData.fontes.corpo}</span>}
                {kitData.mood && <span>{kitData.mood === "dark" ? t.brandDark : t.brandLight}</span>}
              </small>
            </div>
            <div className="lead-output-actions">
              <button type="button" className="button button-glass button-small"
                disabled={isBusy("generate_brandkit")} onClick={() => void generateBrandKit()}>
                {isBusy("generate_brandkit") ? <Loader2 size={14} className="spin" /> : <RotateCcw size={14} />}
                {isBusy("generate_brandkit") ? t.actBrandBusy : t.regenBrand}
              </button>
            </div>
          </div> : <div className="lead-step-body">
            <button type="button" className="button button-primary button-small"
              disabled={isBusy("generate_brandkit")} onClick={() => void generateBrandKit()}>
              {isBusy("generate_brandkit") ? <Loader2 size={14} className="spin" /> : <Palette size={14} />}
              {isBusy("generate_brandkit") ? t.actBrandBusy : t.actBrand}
            </button>
            {isBusy("generate_brandkit") && <small className="lead-step-wait">{t.brandRunning}</small>}
          </div>}
        </li>}

        {canSite && <li className={`lead-step ${hasSite ? "is-done" : canBrand && !hasKit ? "is-locked" : "is-active"}`}>
          <div className="lead-step-head">
            <span className="lead-step-num">
              {hasSite ? <Check size={13} /> : canBrand && !hasKit ? <Lock size={12} /> : canBrand ? 2 : 1}
            </span>
            <div><strong>{t.step1}</strong><small>{canBrand && !hasSite ? t.step1HintKit : t.step1Hint}</small></div>
          </div>
          {hasSite && siteHref ? <div className="lead-site-done">
            {siteOn ? <>
              <a className="lead-site-frame" href={siteHref} target="_blank" rel="noopener noreferrer">
                <span className="lead-site-chrome"><i /><i /><i /><em>{siteSlug}.seekerai.com.br</em></span>
                <iframe src={`/site/${siteSlug}`} title={`${t.openSite} — ${lead.nome}`} loading="lazy" tabIndex={-1} />
                <span className="lead-site-open"><ExternalLink size={15} />{t.openSite}</span>
              </a>
              <div className="lead-output-actions">
                <button type="button" className="button button-glass button-small"
                  onClick={() => void copy(siteAbsoluteUrl())}>
                  <Copy size={14} />{t.copyLink}
                </button>
                <a className="button button-glass button-small" href={siteHref} target="_blank" rel="noopener noreferrer">
                  <ExternalLink size={14} />{`${siteSlug}.seekerai.com.br`}
                </a>
                {canEditSite ? (
                  <a className="button button-glass button-small" href={`/app/sites/${siteSlug}/editar`}>
                    <Pencil size={14} />{t.editSite}
                  </a>
                ) : (
                  <span className="button button-glass button-small lead-site-soon" title={t.editSiteSoon}>
                    <Pencil size={14} />{t.editSite} <em>({t.soon})</em>
                  </span>
                )}
                <button type="button" className="button button-glass button-small lead-site-power"
                  disabled={siteToggleBusy} onClick={() => void toggleSite()}>
                  {siteToggleBusy ? <Loader2 size={14} className="spin" /> : <Power size={14} />}
                  {t.deactivateSite}
                </button>
                <button type="button" className="button button-glass button-small"
                  disabled={isBusy("generate_site")}
                  onClick={() => setRegenOpen((v) => !v)}>
                  <RotateCcw size={14} />{t.regenSite}
                </button>
              </div>
              {siteWarn && <div className={`lead-site-warn${siteWarn.kind === "domain_cover" ? " is-info" : ""}`} role="status">
                <AlertTriangle size={14} />
                <span>{(
                  siteWarn.kind === "plan_grace" ? t.siteWarnPlan
                    : siteWarn.kind === "domain_grace" ? t.siteWarnDomain
                    : t.siteWarnCover
                ).replace("{d}", siteWarn.deadline
                  ? new Date(siteWarn.deadline).toLocaleDateString(
                      { pt: "pt-BR", en: "en-US", es: "es-ES", fr: "fr-FR", de: "de-DE", it: "it-IT" }[lang],
                      { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric" })
                  : "—")}</span>
                {siteWarn.kind !== "domain_cover" && (
                  <a className="button button-primary button-small"
                    href={siteWarn.kind === "domain_grace" ? `/app/dominios?site=${siteSlug}` : "/app/planos"}>
                    {siteWarn.kind === "domain_grace" ? t.siteWarnDomCta : t.siteWarnPlanCta}
                  </a>)}
              </div>}
              {regenOpen && <div className="lead-regen">
                <small>{t.regenHint}</small>
                {refPicker(true)}
                <div className="lead-output-actions">
                  <button type="button" className="button button-primary button-small"
                    disabled={isBusy("generate_site")} onClick={() => void generateSite(true)}>
                    {isBusy("generate_site") ? <Loader2 size={14} className="spin" /> : <Sparkles size={14} />}
                    {isBusy("generate_site") ? t.actSiteBusy : t.regenGo}
                  </button>
                  <button type="button" className="button button-glass button-small"
                    onClick={() => setRegenOpen(false)}>{t.regenCancel}</button>
                </div>
                {isBusy("generate_site") && <small className="lead-step-wait">{t.siteRunning}</small>}
              </div>}
              <div className="lead-domain-cta">
                <div className="lead-domain-cta-copy">
                  <strong><Globe size={13} />{t.domTitle}</strong>
                  <span>{t.domPitch}</span>
                </div>
                <a className="button button-primary button-small" href={`/app/dominios?site=${siteSlug}`}>
                  {t.domBtn}
                </a>
              </div>
              <small className="lead-site-trial">{t.siteTrial}</small>
            </> : <div className="lead-site-off" role="status">
              <Power size={16} />
              <div className="lead-site-off-text">
                <strong>{t.siteOff}</strong>
                <small>{offMotivo === "expired" ? t.siteOffExpired
                  : offMotivo === "subscription" ? t.siteOffSub
                  : offMotivo === "domain" ? t.siteOffDomain
                  : t.siteOffManual}</small>
              </div>
              {offMotivo === "subscription" || offMotivo === "domain" ? (
                <a className="button button-primary button-small"
                  href={offMotivo === "domain" ? "/app/dominios" : "/app/planos"}>
                  {offMotivo === "domain" ? t.siteWarnDomCta : t.siteWarnPlanCta}
                </a>
              ) : (
                <button type="button" className="button button-glass button-small"
                  disabled={siteToggleBusy} onClick={() => void toggleSite()}>
                  {siteToggleBusy ? <Loader2 size={14} className="spin" /> : <Power size={14} />}
                  {t.reactivateSite}
                </button>)}
            </div>}
          </div> : canBrand && !hasKit ? <small className="lead-step-locked">{t.stepLocked}</small>
            : <div className="lead-step-body">
            {refPicker()}
            <button type="button" className="button button-primary button-small" disabled={isBusy("generate_site")}
              onClick={() => void generateSite()}>
              {isBusy("generate_site") ? <Loader2 size={14} className="spin" /> : <MonitorSmartphone size={14} />}
              {isBusy("generate_site") ? t.actSiteBusy : t.actSite}
            </button>
            {isBusy("generate_site") && <small className="lead-step-wait">{t.siteRunning}</small>}
          </div>}
        </li>}

        <li className={`lead-step ${!hasSite && canSite ? "is-locked" : latestReply ? "is-done" : "is-active"}`}>
          <div className="lead-step-head">
            <span className="lead-step-num">
              {!hasSite && canSite ? <Lock size={12} /> : latestReply ? <Check size={13} /> : (canBrand ? 1 : 0) + (canSite ? 1 : 0) + 1}
            </span>
            <div><strong>{t.step2}</strong><small>{t.step2Hint}</small></div>
          </div>
          {!hasSite && canSite ? <small className="lead-step-locked">{t.stepLocked}</small>
            : latestReply ? <>
              <pre className="lead-output-text lead-step-text">{latestReply.conteudo}</pre>
              <div className="lead-output-actions">
                <button type="button" className="button button-glass button-small" onClick={() => void copy(latestReply.conteudo)}>
                  <Copy size={14} />{t.copy}
                </button>
                {waMsgLink(latestReply.conteudo) && (
                  <a className="button button-primary button-small lead-wa-send"
                    href={waMsgLink(latestReply.conteudo)!} target="_blank" rel="noopener noreferrer">
                    <MessageCircle size={14} />{t.sendWa}
                  </a>
                )}
              </div>
            </> : <div className="lead-step-body">
              <button type="button" className="button button-primary button-small" disabled={isBusy("sales_reply")}
                onClick={() => generateOutreach()}>
                {isBusy("sales_reply") ? <Loader2 size={14} className="spin" /> : <MessageSquareText size={14} />}
                {isBusy("sales_reply") ? t.msgGenBusy : t.msgGen}
              </button>
            </div>}
        </li>

        {canImage && <li hidden data-support-image-step className={`lead-step ${!latestReply ? "is-locked" : latestImage ? "is-done" : "is-active"}`}>
          <div className="lead-step-head">
            <span className="lead-step-num">
              {!latestReply ? <Lock size={12} /> : latestImage ? <Check size={13} /> : (canBrand ? 1 : 0) + (canSite ? 1 : 0) + 2}
            </span>
            <div><strong>{t.step3}</strong><small>{t.step3Hint}</small></div>
          </div>
          {!latestReply ? <small className="lead-step-locked">{t.stepLocked}</small> : <div className="lead-step-body">
            <button type="button" className="button button-primary button-small"
              disabled={isBusy("generate_image")}
              onClick={() => void generateImage("generate_image", `post de WhatsApp divulgando o novo site de ${lead.nome}`)}>
              {isBusy("generate_image") ? <Loader2 size={14} className="spin" /> : <Sparkles size={14} />}
              {isBusy("generate_image") ? t.imgGenBusy : t.imgSupport}
            </button>
            <div className="lead-image-row">
              <input
                value={imagePrompt}
                maxLength={2000}
                placeholder={t.imgPh}
                onChange={(e) => setImagePrompt(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void generateImage(); } }}
              />
              <button type="button" className="button button-glass button-small" disabled={isBusy("image_prompt") || !imagePrompt.trim()}
                onClick={() => void generateImage("image_prompt")}>
                {isBusy("image_prompt") ? <Loader2 size={14} className="spin" /> : <FileText size={14} />}
                {isBusy("image_prompt") ? t.imgPromptBusy : t.imgPrompt}
              </button>
              <button type="button" className="button button-glass button-small" disabled={isBusy("generate_image") || !imagePrompt.trim()}
                onClick={() => void generateImage()}>
                {isBusy("generate_image") ? <Loader2 size={14} className="spin" /> : <ImagePlus size={14} />}
                {isBusy("generate_image") ? t.imgGenBusy : t.imgGen}
              </button>
            </div>
            {latestImage && <div className="lead-output-image lead-step-image">
              <Image src={latestImage.conteudo} alt={t.step3} width={640} height={640} unoptimized
                style={{ width: "100%", height: "auto", borderRadius: 10 }} />
              <a className="button button-glass button-small" href={latestImage.conteudo}
                download={`imagem-${latestImage.id.slice(0, 8)}.png`} target="_blank" rel="noopener noreferrer">
                <Download size={14} />{t.downloadImg}
              </a>
            </div>}
          </div>}
        </li>}

        {canImage && <li className="lead-step is-active">
          <div className="lead-step-head">
            <span className="lead-step-num"><Instagram size={13} /></span>
            <div><strong>{t.socialT}</strong><small>{t.socialHint}</small></div>
          </div>
          <div className="lead-step-body">
            {!socialWs ? (
              <button type="button" className="button button-primary button-small"
                disabled={socialBusy === "create"}
                onClick={() => void socialAction("create")}>
                {socialBusy === "create" ? <Loader2 size={14} className="spin" /> : <Instagram size={14} />}
                {t.socialCreate}
              </button>
            ) : (
              <a className="button button-primary button-small" href={`/app/criar?tab=social&ws=${socialWs.id}`}>
                <ExternalLink size={14} /> {t.socialOpen}
              </a>
            )}
          </div>
        </li>}

        <li className="lead-step is-active">
          <div className="lead-step-head">
            <span className="lead-step-num"><FileText size={13} /></span>
            <div><strong>{tc.builderT}</strong><small>{tc.builderSub}</small></div>
          </div>
          <div className="lead-step-body">
            <button type="button" className="button button-primary button-small"
              onClick={() => setContractOpen(true)}>
              <FileText size={14} /> {tc.builderT}
            </button>
          </div>
        </li>
      </ol>
    </section>

    <section className="lead-outputs">
      <div className="lead-outputs-head">
        <h2>{t.outTitle}</h2>
        {!hasStrategy && <button type="button" className="button button-glass button-small" disabled={isBusy("deep_strategy")}
          onClick={() => void generate("deep_strategy")}>
          {isBusy("deep_strategy") ? <Loader2 size={14} className="spin" /> : <FileText size={14} />}
          {isBusy("deep_strategy") ? t.actStrategyBusy : t.actStrategy}
        </button>}
      </div>
      {outputs.length === 0 && <p className="seek-empty">{t.outEmpty}</p>}
      {outputs.map((o) => <article key={o.id} className="lead-output">
        <button type="button" className="lead-output-head" onClick={() => setOpen((s) => ({ ...s, [o.id]: !s[o.id] }))}>
          <span>{OUTPUT_LABEL[o.tipo]}</span>
          <small>{new Date(o.created_at).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}{o.modelo ? ` · ${o.modelo}` : ""}</small>
        </button>
        {open[o.id] && <div className="lead-output-body">
          {o.tipo === "generate_brandkit" && (() => {
            let k: { cores?: Record<string, string>; fontes?: { titulo?: string; corpo?: string }; mood?: string; estilo?: string } | null = null;
            try { const j = JSON.parse(o.conteudo); if (j?.cores) k = j; } catch { /* JSON inesperado */ }
            return k ? <>
              <div className="lead-brandkit-swatches">
                {[k.cores!.fundo, k.cores!.painel, k.cores!.acento, k.cores!.secundaria, k.cores!.acentoInk, k.cores!.texto]
                  .filter((c): c is string => typeof c === "string" && c.length > 0)
                  .map((c, i) => <span key={`${c}-${i}`} className="lead-brandkit-dot" style={{ background: c }} title={c} />)}
              </div>
              {k.estilo && <p className="lead-brandkit-estilo">{k.estilo}</p>}
              <p className="lead-brandkit-fonts">
                {k.fontes?.titulo && <span>{k.fontes.titulo}</span>}
                {k.fontes?.corpo && <span>{k.fontes.corpo}</span>}
                {k.mood && <span>{k.mood === "dark" ? t.brandDark : t.brandLight}</span>}
              </p>
            </> : <pre className="lead-output-text">{o.conteudo}</pre>;
          })()}
          {o.tipo === "generate_site" && <>
            <iframe className="lead-site-preview" srcDoc={o.conteudo} sandbox="allow-scripts"
              title={`${OUTPUT_LABEL.generate_site} — ${lead.nome}`} loading="lazy" />
            <div className="lead-output-actions">
              {siteSlug
                ? <>
                  <a className="button button-glass button-small" href={`/site/${siteSlug}`} target="_blank" rel="noopener noreferrer"><ExternalLink size={14} />{`/site/${siteSlug}`}</a>
                  <a className="button button-glass button-small" href={`/app/dominios?site=${siteSlug}`}><Globe size={14} />{t.domBtn}</a>
                </>
                : null}
              <button type="button" className="button button-glass button-small" onClick={() => openSite(o.conteudo)}><Eye size={14} />{t.openSite}</button>
            </div>
          </>}
          {o.tipo === "generate_image" && <div className="lead-output-image">
            <Image src={o.conteudo} alt={OUTPUT_LABEL.generate_image} width={640} height={640} unoptimized
              style={{ width: "100%", height: "auto", borderRadius: 10 }} />
            <a className="button button-glass button-small" href={o.conteudo} download={`imagem-${o.id.slice(0, 8)}.png`} target="_blank" rel="noopener noreferrer">
              <Download size={14} />{t.downloadImg}
            </a>
          </div>}
          {o.tipo === "generate_post" && (() => {
            let post: { images?: string[]; caption?: string; hashtags?: string } | null = null;
            try { post = JSON.parse(o.conteudo); } catch { /* formato antigo/inesperado */ }
            const imgs = Array.isArray(post?.images) ? post!.images! : [];
            const cap = [post?.caption, post?.hashtags].filter(Boolean).join("\n\n");
            return <>
              {imgs.length > 0 && <div className="lead-post-grid">
                {imgs.map((u, i) => (
                  <a key={u} href={u} download={`post-${o.id.slice(0, 8)}-${i + 1}.png`}
                    target="_blank" rel="noopener noreferrer" className="lead-post-thumb">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img loading="lazy" decoding="async" src={u} alt={`${OUTPUT_LABEL.generate_post} ${i + 1}`} />
                    <span><Download size={12} /></span>
                  </a>
                ))}
              </div>}
              {cap && <pre className="lead-output-text">{cap}</pre>}
              <div className="lead-output-actions">
                {cap && <button type="button" className="button button-glass button-small" onClick={() => void copy(cap)}>
                  <Copy size={14} />{t.copy}
                </button>}
                <a className="button button-glass button-small" href={`/app/criar?tab=posts&post=${o.id}`}>
                  <Instagram size={14} />{t.postEdit}
                </a>
              </div>
            </>;
          })()}
          {(o.tipo === "sales_reply" || o.tipo === "deep_strategy" || o.tipo === "image_prompt") && <>
            <pre className="lead-output-text">{o.conteudo}</pre>
            <div className="lead-output-actions">
              <button type="button" className="button button-glass button-small" onClick={() => void copy(o.conteudo)}><Copy size={14} />{t.copy}</button>
              {o.tipo === "sales_reply" && waMsgLink(o.conteudo) && (
                <a className="button button-primary button-small lead-wa-send"
                  href={waMsgLink(o.conteudo)!} target="_blank" rel="noopener noreferrer">
                  <MessageCircle size={14} />{t.sendWa}
                </a>
              )}
            </div>
          </>}
        </div>}
      </article>)}
    </section>

    <section className="dash-panel lead-notes">
      <div className="dash-panel-heading"><h2><NotebookPen size={15} /> {t.notes}</h2></div>
      <textarea
        value={notas}
        maxLength={2000}
        placeholder={t.notesPh}
        onChange={(e) => setNotas(e.target.value)}
      />
      <div className="lead-notes-foot">
        <button type="button" className="button button-glass button-small"
          disabled={notas === (lead.notas ?? "")}
          onClick={() => void patch({ notas }).then((ok) => {
            if (!ok) { setError(t.saveErr); return; }
            setLead((l) => ({ ...l, notas })); setNotice(t.notesSaved);
          })}>
          {t.notesSave}
        </button>
      </div>
    </section>

    <LeadAssistant lead={lead} serviceName={serviceName} lang={lang} statusLabel={statusLabels[lead.status] ?? lead.status} t={t.copilot} />

    {contractOpen && <ContractBuilder lead={lead} t={tc} lang={lang} onClose={() => setContractOpen(false)} />}

    {wonOpen && <div className="pix-overlay" role="dialog" aria-modal="true" aria-label={t.wonTitle}
      onClick={() => { setWonOpen(false); wonPending.current = null; }}>
      <section className="pix-panel pix-modal lead-won-modal" onClick={(e) => e.stopPropagation()}>
        <h3>{t.wonTitle}</h3>
        <p className="seek-meta">{t.wonHint}</p>
        <div className="lead-won-input">
          <span>{currency.toUpperCase()}</span>
          <input
            inputMode="decimal"
            autoFocus
            value={wonValue}
            placeholder={t.wonPh}
            onChange={(e) => setWonValue(e.target.value.replace(/[^\d.,]/g, ""))}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void confirmWon(true); } }}
          />
        </div>
        <div className="seek-confirm-actions">
          <button type="button" className="button button-primary button-small"
            disabled={!wonValue.trim() || isBusy("stage")} onClick={() => void confirmWon(true)}>
            {isBusy("stage") ? <Loader2 size={14} className="spin" /> : <Sparkles size={14} />}
            {t.wonSave}
          </button>
          <button type="button" className="button button-glass button-small" onClick={() => void confirmWon(false)}>
            {t.wonSkip}
          </button>
        </div>
      </section>
    </div>}
  </>;
}
