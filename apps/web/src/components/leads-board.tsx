"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import * as Dialog from "@radix-ui/react-dialog";
import { CrmTools, LeadDetails, Pipeline } from "./lead-pipeline";
import { matchesLead, saleAmount, type Inventory } from "@/lib/lead-inventory";
import { crmMessages } from "@/lib/i18n/crm-messages";
import {
  ArrowUpRight, Building2, CheckCircle2, ChevronLeft, ChevronRight,
  Globe, X, Heart, Instagram, Loader2, MapPin,
  MessageSquareText, Phone, Sparkles, Star, Target, Users, FileCode2,
} from "lucide-react";
import { callAction, fmtCompact, igHandle, igUrl, LEAD_STATUS, placeImageSrc, TOUR_DEMO_LEAD_ID, type LeadRow } from "@/lib/app-client";
import { isCreditsError, OutOfCredits } from "./out-of-credits";
import { UpgradeModal } from "./upgrade-modal";
import { GenActivity, type GenEvent } from "./gen-activity";
import { promptFor } from "@/lib/ai-prompts";
import { getMessages, type Messages } from "@/lib/i18n/messages";
import { formatMoney, type Currency, type Lang } from "@/lib/i18n/shared";

const PAGE_SIZE = 9;

type ActionKind = "sales_reply" | "deep_strategy" | "generate_site";

const QUICK: { kind: ActionKind; icon: typeof Sparkles }[] = [
  { kind: "sales_reply", icon: MessageSquareText },
  { kind: "deep_strategy", icon: Target },
  { kind: "generate_site", icon: FileCode2 },
];

const KIND_LABEL: Record<ActionKind, keyof Messages["leadsPage"]> = {
  sales_reply: "actMessage",
  deep_strategy: "actStrategy",
  generate_site: "actSite",
};

export function LeadsBoard({ initialLeads, inventory = {}, serviceNames, serviceActions, costs, doneByLead = {}, lang = "pt", currency = "brl", trial = false, dailyActive = true, t = getMessages("pt").leadsPage }: {
  initialLeads: LeadRow[];
  inventory?: Record<string, Inventory>;
  serviceNames: Record<string, string>;
  serviceActions: Record<string, string[]>;
  costs: Record<string, number | null>;
  doneByLead?: Record<string, string[]>;
  lang?: Lang;
  currency?: Currency;
  trial?: boolean;
  dailyActive?: boolean;
  t?: Messages["leadsPage"];
}) {
  const m = crmMessages[lang];
  const [board, setBoard] = useState(true);
  const [query, setQuery] = useState({ search: "", assets: "materials", sort: "recent" });
  const [inspect, setInspect] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const lt = getMessages(lang).lead;

  // Limpa polls/streams de geração ao desmontar o quadro.
  useEffect(() => () => {
    for (const cur of Object.values(sitePollers.current)) {
      if (cur.poll) clearInterval(cur.poll);
      cur.stream?.close();
    }
  }, []);
  const [leads, setLeads] = useState(initialLeads);
  const [done, setDone] = useState<Record<string, Set<string>>>(() =>
    Object.fromEntries(Object.entries(doneByLead).map(([k, v]) => [k, new Set(v)])));
  const [filter, setFilter] = useState<string>("todos");
  const [page, setPage] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [paywallOpen, setPaywallOpen] = useState(false);
  const [notices, setNotices] = useState<Record<string, string>>({});
  // Geração em lote falhou por saldo → modal de oferta na hora.
  useEffect(() => {
    if (error && isCreditsError(error)) setPaywallOpen(true);
  }, [error]);
  const loc = { lang, currency, region: currency === "brl" ? "BR" : "US", isBrazil: currency === "brl" };
  const [wonLead, setWonLead] = useState<LeadRow | null>(null);
  const [wonValue, setWonValue] = useState("");
  // Tour guiado injeta um lead de exemplo quando o funil está vazio
  // (evento seeker:tour-demo) — nunca vai pro banco.
  const [tourDemo, setTourDemo] = useState<{ lead: LeadRow; board: boolean | null } | null>(null);
  useEffect(() => {
    const on = (e: Event) => setTourDemo(((e as CustomEvent).detail ?? null) as typeof tourDemo);
    window.addEventListener("seeker:tour-demo", on);
    return () => window.removeEventListener("seeker:tour-demo", on);
  }, []);
  useEffect(() => { if (tourDemo?.board != null) setBoard(tourDemo.board); }, [tourDemo]);
  const [siteJobs, setSiteJobs] = useState<Record<string, { progresso: number; etapa: string | null; eventos: GenEvent[] }>>({});
  const sitePollers = useRef<Record<string, { poll?: ReturnType<typeof setInterval>; stream?: EventSource }>>({});

  function markDone(leadId: string, kind: string) {
    setDone((d) => ({ ...d, [leadId]: new Set([...(d[leadId] ?? []), kind]) }));
  }

  function suggestion(lead: LeadRow): string {
    if (inventory[lead.id]?.sites?.some(site => site.publicado)) return m.shareSite;
    if (done[lead.id]?.has("generate_site")) return t.sugDefault;
    if (!lead.site && lead.whatsapp === "sim") return t.sugNoSiteWa;
    if (!lead.site) return t.sugNoSite;
    if (lead.whatsapp !== "sim") return t.sugDefault;
    if ((lead.avaliacao ?? 0) >= 4.5) return t.sugHigh;
    return t.sugDefault;
  }

  const statusLabel = (value: string) => t.status[value] ?? value;

  const matched = useMemo(() => {
    const rows = leads.filter(l => {
      if (query.search && !matchesLead(l, query.search)) return false;
      const data = inventory[l.id];
      const hasSite = data?.sites?.length || done[l.id]?.has("generate_site");
      switch (query.assets) {
        case "withSite": return !!hasSite;
        case "noSite": return data?.sites != null && !hasSite;
        case "withPosts": return !!data?.posts;
        case "withKit": return data?.kit === "aprovado" || data?.kit === "rascunho";
        case "noKit": return data?.kit === "none";
        default: return true;
      }
    });
    if (query.sort === "rating") rows.sort((a, b) => (b.avaliacao ?? 0) - (a.avaliacao ?? 0));
    if (query.sort === "name") rows.sort((a, b) => a.nome.localeCompare(b.nome, lang));
    return rows;
  }, [query, leads, inventory, done, lang]);

  const visible = filter === "todos" ? matched : matched.filter(l => l.status === filter);
  const pages = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
  const currentPage = Math.min(page, pages - 1);
  const pageItems = visible.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE);
  const inspected = leads.find(lead => lead.id === inspect);
  const counts: Record<string, number> = { todos: matched.length };
  for (const l of matched) counts[l.status] = (counts[l.status] ?? 0) + 1;
  // Lead de exemplo do tour — só aparece quando o funil está vazio de verdade.
  const demoLead = tourDemo && matched.length === 0 ? tourDemo.lead : null;

  function pick(f: string) { setFilter(f); setPage(0); }

  async function setStatus(id: string, status: LeadRow["status"], valorFechado?: number | null) {
    if (busy) return;
    setBusy(id);
    setError("");
    const previous = leads.find(l => l.id === id);
    if (!previous) { setBusy(null); return; }
    setLeads(rows => rows.map(l => l.id === id
      ? { ...l, status, valor_fechado: valorFechado ?? l.valor_fechado } : l));
    try {
      const res = await fetch(`/api/leads/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(valorFechado == null ? { status } : { status, valor_fechado: valorFechado }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.error || t.saveErr);
      }
      setAnnouncement(`${previous.nome} · ${statusLabel(status)}`);
    } catch (err) {
      setLeads(rows => rows.map(l => l.id === id ? previous : l));
      setError(err instanceof TypeError ? t.saveErr : err instanceof Error ? err.message : t.saveErr);
    } finally {
      setBusy(null);
    }
  }

  function pickStatus(lead: LeadRow, status: LeadRow["status"]) {
    if (busy || lead.status === status) return;
    setInspect(null);
    // Marcar como ganho abre o modal do valor da venda — o select fica
    // no status atual até confirmar (ou volta sozinho se cancelar).
    if (status === "ganho" && lead.status !== "ganho") {
      setWonLead(lead);
      setWonValue(lead.valor_fechado ? String(lead.valor_fechado) : "");
      return;
    }
    void setStatus(lead.id, status);
  }

  async function confirmWon(withValue: boolean) {
    const lead = wonLead;
    if (!lead) return;
    const value = withValue ? saleAmount(wonValue) : null;
    if (busy || (withValue && value === null)) return;
    setWonLead(null);
    await setStatus(lead.id, "ganho", value);
  }

  function notice(id: string, msg: string) {
    setNotices((n) => ({ ...n, [id]: msg }));
  }

  // Site roda como job (geração longa) — o resto vai direto na edge.
  async function generateSiteJob(lead: LeadRow, serviceName: string) {
    const res = await fetch("/api/ai-jobs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        leadId: lead.id, tipo: "generate_site", serviceSlug: lead.service_slug,
        requestRef: crypto.randomUUID(), lang,
        prompt: promptFor("generate_site", lead, serviceName, lang),
        context: {
          nome: lead.nome, categoria: lead.categoria, endereco: lead.endereco,
          cidade: lead.cidade, uf: lead.uf, telefone: lead.telefone, site: lead.site,
          avaliacao: lead.avaliacao, totalAvaliacoes: lead.total_avaliacoes,
          imagem: lead.imagem, mapsUrl: lead.maps_url, instagram: lead.instagram,
        },
      }),
    }).catch(() => null);
    const data = res ? (await res.json().catch(() => null)) as { jobId?: string; error?: string } | null : null;
    if (!res?.ok || !data?.jobId) {
      setBusy(null);
      setError(data?.error ?? t.saveErr);
      return;
    }
    notice(lead.id, `${t.actSite}…`);
    const setJob = (j: { progresso?: number; etapa?: string | null; eventos?: GenEvent[] }) =>
      setSiteJobs((m) => ({ ...m, [lead.id]: {
        progresso: j.progresso ?? 0, etapa: j.etapa ?? null, eventos: j.eventos ?? [],
      } }));
    const clearJob = () => {
      const cur = sitePollers.current[lead.id];
      if (cur?.poll) clearInterval(cur.poll);
      cur?.stream?.close();
      delete sitePollers.current[lead.id];
      setSiteJobs((m) => { const n = { ...m }; delete n[lead.id]; return n; });
      setBusy(null);
    };
    const check = async () => {
      const r = await fetch(`/api/ai-jobs/${data.jobId}`, { cache: "no-store" }).catch(() => null);
      const j = r ? (await r.json().catch(() => null)) as { job?: { status: string; erro?: string | null; progresso?: number; etapa?: string | null; eventos?: GenEvent[] } } | null : null;
      if (!j?.job) return;
      if (j.job.status === "running") {
        // Sem SSE (edge fallback), o poll alimenta o feed pelo banco.
        if (sitePollers.current[lead.id]?.stream?.readyState !== 1) setJob(j.job);
        return;
      }
      clearJob();
      if (j.job.status === "done") {
        markDone(lead.id, "generate_site");
        notice(lead.id, `${t.actSite} — ${t.generated}`);
      } else if (j.job.status === "error") {
        setError(j.job.erro ?? "Erro");
      }
    };
    // SSE do Gen Service — eventos em tempo real; falha quieta quando a
    // edge responde (sem serviço) e o poll cobre com os eventos do banco.
    const stream = new EventSource(`/api/gen-stream/${data.jobId}`);
    stream.onmessage = (m) => {
      try {
        const e = JSON.parse(m.data) as GenEvent & { done?: boolean };
        setSiteJobs((prev) => ({ ...prev, [lead.id]: {
          progresso: e.p ?? prev[lead.id]?.progresso ?? 0,
          etapa: e.etapa ?? prev[lead.id]?.etapa ?? null,
          eventos: [...(prev[lead.id]?.eventos ?? []), e],
        } }));
        if (typeof e.done === "boolean") void check();
      } catch { /* ping */ }
    };
    sitePollers.current[lead.id] = {
      stream,
      poll: setInterval(() => { void check(); }, 5000),
    };
  }

  // Social media não gera nada — resolve (ou cria, idempotente e grátis)
  // o espaço do lead e abre o Social Studio direto nele.
  async function openSocial(lead: LeadRow) {
    const key = `${lead.id}:social`;
    if (busy) return;
    setBusy(key);
    setError("");
    notice(lead.id, "");
    const res = await fetch("/api/social/workspaces", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ leadId: lead.id }),
    }).catch(() => null);
    const data = res ? (await res.json().catch(() => null)) as { workspaceId?: string; error?: string } | null : null;
    setBusy(null);
    if (!res?.ok || !data?.workspaceId) {
      setError(data?.error ?? t.saveErr);
      return;
    }
    window.location.href = `/app/criar?tab=social&space=${data.workspaceId}`;
  }

  async function generate(lead: LeadRow, kind: ActionKind) {
    const key = `${lead.id}:${kind}`;
    if (busy) return;
    setBusy(key);
    setError("");
    notice(lead.id, "");
    const serviceName = serviceNames[lead.service_slug] ?? lead.service_slug;
    if (kind === "generate_site") { await generateSiteJob(lead, serviceName); return; }
    const res = await callAction<{ conteudo?: string; imagens?: string[]; modelo?: string; creditosCobrados?: number }>(
      "ai-generate",
      {
        action: kind,
        serviceSlug: lead.service_slug,
        businessRef: lead.id,
        requestRef: crypto.randomUUID(),
        lang,
        prompt: promptFor(kind, lead, serviceName, lang),
        context: {
          nome: lead.nome, categoria: lead.categoria, endereco: lead.endereco,
          cidade: lead.cidade, uf: lead.uf, telefone: lead.telefone, site: lead.site,
          avaliacao: lead.avaliacao, totalAvaliacoes: lead.total_avaliacoes,
          imagem: lead.imagem, mapsUrl: lead.maps_url, instagram: lead.instagram,
        },
      },
    );
    if (!res.ok) {
      setBusy(null);
      setError(res.error);
      return;
    }
    const conteudo = res.data.conteudo ?? res.data.imagens?.[0] ?? null;
    if (conteudo) {
      await fetch(`/api/leads/${lead.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tipo: kind, conteudo, modelo: res.data.modelo ?? null }),
      }).catch(() => null);
    }
    setBusy(null);
    markDone(lead.id, kind);
    const label = t[KIND_LABEL[kind]] as string;
    notice(lead.id, `${label} — ${t.generated}`);
  }

  function card(lead: LeadRow) {
        const isDemo = lead.id === TOUR_DEMO_LEAD_ID;
        const actions = serviceActions[lead.service_slug] ?? [];
        const serviceName = serviceNames[lead.service_slug] ?? lead.service_slug;
        const ig = (lead.dados?.ig ?? null) as
          { seguidores?: number | null; posts?: number | null; curtidas?: number | null; foto?: string | null; bio?: string | null } | null;
        return <article key={lead.id} className="lead-card" data-demo={isDemo || undefined}>
          <div className="lead-card-media">
            {placeImageSrc(lead.imagem)
              // eslint-disable-next-line @next/next/no-img-element -- URL externa do provedor de lugares
              ? <img src={placeImageSrc(lead.imagem)!} alt={`Foto de ${lead.nome}`} loading="lazy" />
              : <span className="lead-card-fallback"><Building2 size={26} />{lead.nome.slice(0, 1)}</span>}
            <select
              aria-label={`${lead.nome}`}
              value={lead.status}
              disabled={busy !== null || isDemo}
              onChange={(e) => pickStatus(lead, e.target.value as LeadRow["status"])}
              className={`lead-status lead-status-${lead.status}`}
            >
              {LEAD_STATUS.map(([value]) => <option key={value} value={value}>{statusLabel(value)}</option>)}
            </select>
          </div>

          <div className="lead-card-body">
            <h3>{isDemo ? lead.nome : <Link href={`/app/leads/${lead.id}`}>{lead.nome}</Link>}</h3>
            <p className="lead-row-meta">
              {lead.categoria && <span>{lead.categoria}</span>}
              {[lead.cidade, lead.uf].filter(Boolean).length > 0 &&
                <span><MapPin size={11} />{[lead.cidade, lead.uf].filter(Boolean).join("/")}</span>}
              {lead.avaliacao !== null &&
                <span className="seek-score"><Star size={11} />{lead.avaliacao.toFixed(1)}{lead.total_avaliacoes ? ` (${lead.total_avaliacoes})` : ""}</span>}
              {lead.endereco && <span><MapPin size={11} />{lead.endereco}</span>}
              {lead.telefone && <a href={`tel:${lead.telefone.replace(/[^\d+]/g, "")}`}><Phone size={11} />{lead.telefone}</a>}
            </p>
            <p className="lead-row-tags">
              <span className="seek-badge">{serviceName}</span>
              {!lead.site && <span className="seek-badge seek-badge-gap">{m.noOriginal}</span>}
              {lead.site && <span className="seek-badge seek-badge-ok"><Globe size={10} />{m.original}</span>}
              {lead.whatsapp === "sim" && <span className="seek-badge seek-badge-ok">WhatsApp</span>}
              {lead.status === "ganho" && lead.valor_fechado != null &&
                <span className="seek-badge seek-badge-ok">{lt.wonBadge} {formatMoney(Math.round(lead.valor_fechado * 100), currency, lang)}</span>}
            </p>
            {lead.instagram && igUrl(lead.instagram) && <a className="seek-ig" href={igUrl(lead.instagram)!}
              target="_blank" rel="noopener noreferrer" title={ig?.bio ?? lead.instagram}>
              <span className="seek-ig-head">
                {ig?.foto
                  // eslint-disable-next-line @next/next/no-img-element -- CDN do Instagram
                  ? <img className="seek-ig-pic" src={ig.foto} alt="" loading="lazy" />
                  : <span className="seek-ig-pic seek-ig-pic-empty"><Instagram size={12} /></span>}
                <span className="seek-ig-handle">@{igHandle(lead.instagram)}</span>
                <ArrowUpRight className="seek-ig-ext" size={11} />
              </span>
              {ig && (ig.seguidores != null || ig.posts != null || ig.curtidas != null) && <span className="seek-ig-stats">
                {ig.seguidores != null &&
                  <span className="seek-ig-stat"><Users size={11} />{fmtCompact(ig.seguidores, lang)}</span>}
                {ig.posts != null &&
                  <span className="seek-ig-stat">{fmtCompact(ig.posts, lang)} {t.igPosts}</span>}
                {ig.curtidas != null &&
                  <span className="seek-ig-stat"><Heart size={11} />{fmtCompact(ig.curtidas, lang)} {t.igLikes}</span>}
              </span>}
            </a>}
            {!lead.instagram && <div className="seek-ig seek-ig-miss"><Instagram size={13} /><span>{t.igMiss}</span></div>}
            {ig?.bio && <p className="lead-ig-bio">{ig.bio}</p>}
            <LeadDetails lead={lead} inventory={inventory[lead.id]} lang={lang} generated={!!done[lead.id]?.has("generate_site")} />
            <p className="lead-tip"><Sparkles size={12} />{suggestion(lead)}</p>

            <div className="lead-actions" data-onboarding="lead-acoes">
              {QUICK.filter((q) => actions.includes(q.kind)).map(({ kind, icon: Icon }) => {
                const key = `${lead.id}:${kind}`;
                const label = t[KIND_LABEL[kind]] as string;
                if (done[lead.id]?.has(kind)) {
                  return <Link key={kind} className="lead-action lead-action-done"
                    href={`/app/leads/${lead.id}`} title={`${label} — ${t.generated}`}>
                    <CheckCircle2 size={13} />{label}
                  </Link>;
                }
                return <button key={kind} type="button" className="lead-action"
                  disabled={busy !== null || costs[kind] === null || isDemo}
                  title={label}
                  onClick={() => void generate(lead, kind)}>
                  {busy === key ? <Loader2 size={13} className="spin" /> : <Icon size={13} />}
                  {label}
                </button>;
              })}
              <button type="button" className="lead-action"
                disabled={busy !== null || isDemo}
                title={t.actSocial}
                onClick={() => void openSocial(lead)}>
                {busy === `${lead.id}:social` ? <Loader2 size={13} className="spin" /> : <Instagram size={13} />}
                {t.actSocial}
              </button>
              {isDemo
                ? <span className="lead-open" aria-disabled="true">{t.open} <ArrowUpRight size={13} /></span>
                : <Link className="lead-open" href={`/app/leads/${lead.id}`}>{t.open} <ArrowUpRight size={13} /></Link>}
            </div>
            {!board && siteJobs[lead.id] && <GenActivity events={siteJobs[lead.id].eventos} running lang={lang} />}
            {!board && notices[lead.id] && <p className="lead-notice"><CheckCircle2 size={12} />{notices[lead.id]}</p>}
          </div>
        </article>;
  }

  return <div className="crm">
    <CrmTools lang={lang} currency={currency} leads={matched} board={board} query={query}
      setBoard={v => { setBoard(v); pick("todos"); }}
      update={patch => { setQuery(q => ({ ...q, ...patch })); pick("todos"); }} />
    <span className="sr-only" role="status">{announcement}</span>
    {!board && <div className="lead-filters" role="group" aria-label={t.title}>
      <button className={filter === "todos" ? "active" : ""} onClick={() => pick("todos")}>
        {t.filterAll} ({counts.todos ?? 0})</button>
      {LEAD_STATUS.map(([value]) => counts[value] || filter === value ?
        <button key={value} className={filter === value ? "active" : ""} onClick={() => pick(value)}>
          {statusLabel(value)} ({counts[value] ?? 0})</button> : null)}
    </div>}
    {error && (isCreditsError(error)
      ? <OutOfCredits onPaid={() => setError("")} loc={loc} lang={lang} trial={trial} expired={trial && !dailyActive} />
      : <p role="alert" className="auth-error">{error}</p>)}
    {paywallOpen && <UpgradeModal loc={loc}
      onClose={() => setPaywallOpen(false)}
      onPaid={() => { setError(""); setPaywallOpen(false); }} />}
    {board && leads.map(l => siteJobs[l.id] || notices[l.id] ? <div key={l.id} className="lead-notice">
      <Link href={`/app/leads/${l.id}`}>{l.nome} · {notices[l.id]}</Link>
      {siteJobs[l.id] && <GenActivity events={siteJobs[l.id].eventos} running lang={lang} />}
    </div> : null)}
    {!visible.length && !demoLead ? <p className="seek-empty">{m.empty}</p> : board ?
      <div data-onboarding="pipeline"><Pipeline leads={demoLead ? [demoLead, ...matched] : matched} inventory={inventory} lang={lang} currency={currency}
        generated={id => !!done[id]?.has("generate_site")} busy={!!busy}
        choose={pickStatus} inspect={lead => setInspect(lead.id)} /></div>
      : <div className="lead-grid">{(demoLead ? [demoLead, ...pageItems] : pageItems).map(card)}</div>}
    {inspected && <Dialog.Root open onOpenChange={open => { if (!open) setInspect(null); }}>
      <Dialog.Portal><Dialog.Overlay className="crm-scrim" />
        <Dialog.Content className="crm-sheet">
          <Dialog.Title className="sr-only">{inspected.nome}</Dialog.Title>
          <Dialog.Description className="sr-only">{m.details}</Dialog.Description>
          <Dialog.Close className="crm-close" aria-label={m.close}><X size={17} /></Dialog.Close>
          {card(inspected)}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>}
    {!board && pages > 1 && (
      <nav className="lead-pager" aria-label={t.title}>
        <button type="button" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}><ChevronLeft size={14} /> {t.prev}</button>
        <span>{currentPage + 1} / {pages}</span>
        <button type="button" disabled={currentPage >= pages - 1} onClick={() => setPage(currentPage + 1)}>{t.next} <ChevronRight size={14} /></button>
      </nav>
    )}

    {wonLead && <Dialog.Root open onOpenChange={open => { if (!open) setWonLead(null); }}>
      <Dialog.Portal><Dialog.Overlay className="crm-scrim" />
      <Dialog.Content className="pix-panel lead-won-modal crm-win">
        <Dialog.Close className="crm-close" aria-label={m.close}><X size={17} /></Dialog.Close>
        <Dialog.Title>{lt.wonTitle}</Dialog.Title>
        <Dialog.Description className="seek-meta">{wonLead.nome} — {lt.wonHint}</Dialog.Description>
        <div className="lead-won-input">
          <span>{currency.toUpperCase()}</span>
          <input
            aria-label={lt.wonTitle} inputMode="decimal"
            autoFocus
            value={wonValue}
            placeholder={lt.wonPh}
            onChange={(e) => setWonValue(e.target.value.replace(/[^\d.,]/g, ""))}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void confirmWon(true); } }}
          />
        </div>
        {wonValue && saleAmount(wonValue) === null && <p role="alert">{m.amount}</p>}
        <div className="seek-confirm-actions">
          <button type="button" className="button button-primary button-small"
            disabled={saleAmount(wonValue) === null || busy !== null} onClick={() => void confirmWon(true)}>
            {busy === wonLead.id ? <Loader2 size={14} className="spin" /> : <Sparkles size={14} />}
            {lt.wonSave}
          </button>
          <button type="button" className="button button-glass button-small" onClick={() => void confirmWon(false)}>
            {lt.wonSkip}
          </button>
        </div>
      </Dialog.Content></Dialog.Portal>
    </Dialog.Root>}
  </div>;
}
