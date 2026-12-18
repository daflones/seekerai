"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BookmarkPlus, BriefcaseBusiness, Building2, CheckCircle2, ChevronLeft, ChevronRight, ExternalLink, LayoutGrid, List,
  AlarmClock, Globe, Heart, Instagram, Loader2, MapPin, MessageCircle, Phone,
  Radar, Search, SlidersHorizontal, Sparkles, Star, Users, XCircle,
} from "lucide-react";
import { fmtCompact, igHandle, igUrl, placeImageSrc, type PlaceResult } from "@/lib/app-client";
import { isCreditsError, OutOfCredits } from "./out-of-credits";
import { UpgradeModal } from "./upgrade-modal";
import { clearPendingSearch, readPendingSearch, writePendingSearch } from "./pending-search-resume";
import { formatPotential, potentialEstimate } from "@/lib/catalog";
import { cityGroupsFor, nicheGroupsFor, serviceCategory, serviceName } from "@/lib/catalog-i18n";
import { getMessages, type Messages } from "@/lib/i18n/messages";
import type { Locale } from "@/lib/i18n/shared";
import { FancySelect } from "./fancy-select";
import { GenActivity, type GenEvent } from "./gen-activity";
import { SearchEmptyState, SearchFormHeading } from "./search-ui-parts";
import { getSearchUiMessages } from "@/lib/i18n/search-ui-messages";

const PAGE_SIZE = 9;
const STORE_KEY = "seekerai_search_v1";
// Proteção de espera: avisa aos 40s (busca continua), cancela depois de
// 8min — a busca inteligente expande pra região vizinha e pode levar
// vários minutos; o feed ao vivo (SSE) mostra o progresso real.
const SLOW_MS = 70_000;
// O aviso "demorando" só aparece se o radar ESTAGNAR — evento ou card
// novo zera o relógio. Busca ativa encontrando leads nunca mostra o aviso.
const STALL_MS = 75_000;
const DEAD_MS = 480_000;
// Com SSE aberto, o poll ao banco vira rede de segurança espaçada.
const SSE_POLL_MS = 15_000;

interface SearchResponse {
  resultados: PlaceResult[];
  provedor?: string;
  replay?: boolean;
  runOriginal?: string;
  creditosCobrados?: number;
}

interface SearchJob {
  id: string;
  status: "running" | "done" | "error";
  result?: SearchResponse | null;
  erro?: string | null;
  progresso?: number | null;
  etapa?: string | null;
  eventos?: GenEvent[] | null;
  created_at: string;
}

interface StoredState {
  jobId: string | null;
  results: PlaceResult[] | null;
  meta: { provedor?: string; replay?: boolean; creditos?: number } | null;
}

function siteCheckBadge(check: NonNullable<PlaceResult["siteCheck"]>, t: Messages["seek"]) {
  const label = {
    bom: t.siteBom,
    ok: t.siteOk,
    desatualizado: t.siteOld,
    fora: t.siteOut,
  }[check.estado];
  const cls = check.estado === "bom" ? "seek-badge-ok"
    : check.estado === "ok" ? ""
    : "seek-badge-gap";
  return { label, cls, sinais: check.sinais.join(" · ") };
}

export function SearchConsole({
  services,
  canSearch = true,
  subscribed = true,
  dailyActive = true,
  firstSearch = false,
  checkoutReturn = false,
  forcePaywall = false,
  planIntent = null,
  t = getMessages("pt").seek,
  loc,
}: {
  services: { slug: string; nome: string; categoria: string }[];
  canSearch?: boolean;
  subscribed?: boolean;
  dailyActive?: boolean;
  firstSearch?: boolean;
  /** Voltou de um checkout hospedado — retoma a busca configurada antes de pagar. */
  checkoutReturn?: boolean;
  /** ?paywall=1 — abre o modal de oferta mesmo com saldo/plano (preview). */
  forcePaywall?: boolean;
  /** Plano escolhido na landing — o modal abre com o card dele expandido. */
  planIntent?: string | null;
  t?: Messages["seek"];
  loc?: Locale;
}) {
  const locale: Locale = loc ?? { lang: "pt", region: "BR", currency: "brl", isBrazil: true };
  const lang = locale.lang;
  const ui = getSearchUiMessages(lang);
  const [view, setView] = useState<"grid" | "list">("grid");
  const nGroups = nicheGroupsFor(lang);
  const cGroups = cityGroupsFor(locale);
  // Nicho/cidade exibidos localizados; o canônico PT alimenta pesos e a query pro provedor.
  const canonicalNiche = (label: string) =>
    nGroups.flatMap((g) => g.options).find((o) => o.label === label)?.canonical ?? label;
  const router = useRouter();
  // Serviço pré-selecionado: "Criação de sites" (nicho principal do
  // produto) — o catálogo é alfabético e o primeiro seria Atendimento.
  const [service, setService] = useState(
    (services.find((s) => s.slug === "sites") ?? services[0])?.slug ?? "");
  const [niche, setNiche] = useState(nGroups[0].options[0].label);
  const [city, setCity] = useState(
    cGroups.flatMap((g) => g.cities).find((c) => c.label.startsWith("São Paulo"))?.label
      ?? cGroups[0].cities[0].label,
  );
  const [refine, setRefine] = useState("");
  const [results, setResults] = useState<PlaceResult[] | null>(null);
  const [meta, setMeta] = useState<{ provedor?: string; replay?: boolean; creditos?: number } | null>(null);
  const [saved, setSaved] = useState<Record<number, string>>({});
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState(false);
  // ?primeira=1 sai da URL logo no auto-start (re-render do server
  // component zera a prop) — trava o flag do mount pra primeira busca
  // inteira. Enquanto ela roda, o log da IA fica escondido: só o radar
  // aparece e os leads chegam direto; depois o log volta ao normal.
  const firstSearchMode = useRef(firstSearch).current;
  const [firstDone, setFirstDone] = useState(false);
  const [saving, setSaving] = useState<number | "all" | null>(null);
  const [page, setPage] = useState(1);
  const [error, setError] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [chips, setChips] = useState<Set<string>>(new Set());
  const [sort, setSort] = useState("oportunidade");
  const [slow, setSlow] = useState(false);
  const [timedOut, setTimedOut] = useState(false);
  const [upgradeOpen, setUpgradeOpen] = useState(forcePaywall || Boolean(planIntent));
  // Retomada pós-checkout: re-tenta a busca algumas vezes enquanto o
  // webhook do provedor ainda não creditou (latência de segundos).
  const resumeTries = useRef(0);
  const [resumeTick, setResumeTick] = useState(0);
  // Feed ao vivo da busca inteligente: etapas (chat) + estabelecimentos
  // confirmados aparecendo em tempo real via SSE.
  const [liveEvents, setLiveEvents] = useState<GenEvent[]>([]);
  const [livePlaces, setLivePlaces] = useState<PlaceResult[]>([]);
  const [jobStart, setJobStart] = useState<number | null>(null);
  const poller = useRef<ReturnType<typeof setInterval> | null>(null);
  const deadTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sseRef = useRef<EventSource | null>(null);
  const lastPoll = useRef(0);
  const pollNow = useRef<() => void>(() => {});
  // Última atividade real do job (evento ou estabelecimento ao vivo).
  const lastAct = useRef<number>(0);

  // Persistência: resultado e job ativo sobrevivem a troca de página/aba.
  function store(state: StoredState) {
    try { sessionStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch { /* quota */ }
  }

  function stopPolling() {
    if (poller.current) { clearInterval(poller.current); poller.current = null; }
    if (deadTimer.current) { clearTimeout(deadTimer.current); deadTimer.current = null; }
    sseRef.current?.close();
    sseRef.current = null;
  }

  function clearLive() {
    setLiveEvents([]);
    setLivePlaces([]);
    setJobStart(null);
  }

  // SSE e polling entregam o MESMO evento (o `at` difere: ISO do Node vs
  // timestamp do Postgres) — dedup por p+etapa, senão tudo aparece 2x.
  const eventKey = (e: GenEvent) => `${e.p ?? ""}|${e.etapa ?? ""}`;
  function mergeEvents(cur: GenEvent[], add: GenEvent[]): GenEvent[] {
    const seen = new Set(cur.map(eventKey));
    const fresh = add.filter((e) => e.etapa && !seen.has(eventKey(e)));
    return fresh.length ? [...cur, ...fresh].slice(-60) : cur;
  }

  // SSE do gen-service: etapas da busca + estabelecimentos confirmados.
  // Se o stream cair, o polling de 3s continua cobrindo (eventos do banco).
  function openStream(jobId: string) {
    sseRef.current?.close();
    try {
      const es = new EventSource(`/api/gen-stream/${jobId}`);
      sseRef.current = es;
      es.onmessage = (m) => {
        try {
          const e = JSON.parse(m.data) as GenEvent & { achados?: PlaceResult[]; done?: boolean };
          // Evento terminal: o próximo tick do poll busca o resultado na hora.
          if (typeof e.done === "boolean") pollNow.current();
          if ((Array.isArray(e.achados) && e.achados.length) || e.etapa) {
            lastAct.current = Date.now();
          }
          if (Array.isArray(e.achados) && e.achados.length) {
            setLivePlaces((cur) => {
              const seen = new Set(cur.map((p) => p.id ?? `${p.nome}|${p.imagem}`));
              const add = e.achados!.filter((p) =>
                !seen.has(p.id ?? `${p.nome}|${p.imagem}`));
              return add.length ? [...cur, ...add].slice(-60) : cur;
            });
          }
          if (e.etapa) setLiveEvents((cur) => mergeEvents(cur, [e]));
        } catch { /* evento malformado — ignora */ }
      };
      es.onerror = () => { es.close(); if (sseRef.current === es) sseRef.current = null; };
    } catch { /* sem SSE — polling cobre */ }
  }

  // Cancela a espera no cliente (o job segue no servidor, mas some da tela).
  function cancelSearch(timed: boolean) {
    stopPolling();
    setBusy(false);
    setFirstDone(true);
    setSlow(false);
    setTimedOut(timed);
    clearLive();
    store({ jobId: null, results: null, meta: null });
  }

  // Resultados que já são lead salvo vêm com leadId — pré-marca o mapa.
  function savedFromResults(list: PlaceResult[]): Record<number, string> {
    const init: Record<number, string> = {};
    list.forEach((p, i) => { if (p.leadId) init[i] = p.leadId; });
    return init;
  }

  function applyDone(data: SearchResponse) {
    const list = data.resultados ?? [];
    const m = { provedor: data.provedor, replay: data.replay, creditos: data.creditosCobrados };
    stopPolling();
    clearLive();
    setResults(list);
    setMeta(m);
    setBusy(false);
    setSlow(false);
    setTimedOut(false);
    setSaved(savedFromResults(list));
    setSelected(new Set());
    setPage(1);
    setFirstDone(true);
    // Limpa o jobId: com resultados na tela, voltar à página não
    // retoma polling dum job encerrado (apagaria os resultados).
    store({ jobId: null, results: list, meta: m });
    router.refresh(); // atualiza o chip de créditos
  }

  function pollJob(jobId: string) {
    stopPolling();
    setBusy(true);
    setTimedOut(false);
    clearLive();
    setJobStart(Date.now());
    lastAct.current = Date.now();
    setSlow(false);
    openStream(jobId);
    // Backstop: se nenhum tick responder, corta mesmo assim.
    deadTimer.current = setTimeout(() => cancelSearch(true), DEAD_MS);
    lastPoll.current = 0;
    pollNow.current = () => { lastPoll.current = 0; };
    poller.current = setInterval(() => {
      // Com o SSE do gen-service vivo, o banco só é consultado a cada 15s
      // (rede de segurança) ou quando o SSE avisa que terminou.
      const sseOpen = sseRef.current?.readyState === EventSource.OPEN;
      if (sseOpen && Date.now() - lastPoll.current < SSE_POLL_MS) return;
      lastPoll.current = Date.now();
      void (async () => {
        try {
          const res = await fetch(`/api/search-jobs/${jobId}`, { cache: "no-store" });
          const data = (await res.json().catch(() => null)) as { job?: SearchJob } | null;
          if (!res.ok || !data?.job) return;
          const job = data.job;
          // Fallback sem SSE: eventos persistidos no banco alimentam o chat.
          if (Array.isArray(job.eventos) && job.eventos.length) {
            setLiveEvents((cur) => {
              const next = mergeEvents(cur, job.eventos!);
              if (next !== cur) lastAct.current = Date.now();
              return next;
            });
          }
          // Idade real do job — restaurado de outra aba já conta o tempo certo.
          const elapsed = Date.now() - new Date(job.created_at).getTime();
          // Aviso só com radar parado: passou do mínimo E nada novo há
          // STALL_MS. Job encontrando coisas ao vivo nunca dispara.
          setSlow(elapsed >= SLOW_MS && Date.now() - lastAct.current > STALL_MS);
          if (elapsed >= DEAD_MS) { cancelSearch(true); return; }
          if (job.status === "done" && job.result) {
            applyDone(job.result);
          } else if (job.status === "error") {
            stopPolling();
            clearLive();
            setBusy(false);
            setFirstDone(true);
            setSlow(false);
            setError(job.erro ?? t.errSearch);
            store({ jobId: null, results: null, meta: null });
          }
        } catch { /* tenta de novo no próximo tick */ }
      })();
    }, 3000);
  }

  function search() {
    // Sem saldo/plano: botão continua normal — a venda acontece no modal.
    if (!canSearch) { setUpgradeOpen(true); return; }
    if (!service || busy) return;
    // Resultados não salvos na tela: pergunta se quer guardar antes de sumir com eles.
    const unsaved = results?.some((_, i) => !saved[i]);
    if (unsaved) { setConfirming(true); return; }
    void doSearch();
  }

  async function doSearch(cityOverride?: string) {
    const cityName = cityOverride ?? city;
    const q = `${niche} ${lang === "pt" ? "em" : "in"} ${cityName}${refine.trim() ? `, ${refine.trim()}` : ""}`;
    if (cityOverride) setCity(cityOverride);
    setConfirming(false);
    setResults(null);
    setMeta(null);
    setSaved({});
    setSelected(new Set());
    setPage(1);
    setBusy(true);
    setSlow(false);
    setTimedOut(false);
    setError("");
    try {
      const res = await fetch("/api/search-jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query: q,
          serviceSlug: service,
          requestRef: crypto.randomUUID(),
          regionCode: locale.region,
        }),
      });
      const data = (await res.json().catch(() => null)) as { jobId?: string; error?: string } | null;
      if (!res.ok || !data?.jobId) {
        const msg = data?.error ?? t.errSearch;
        // Pós-checkout: o webhook pode levar alguns segundos pra creditar —
        // se a falha for de saldo, espera e tenta de novo em vez de erro.
        if (resumeTries.current > 0 && isCreditsError(msg)) {
          resumeTries.current -= 1;
          setTimeout(() => setResumeTick((x) => x + 1), 4_000);
          return;
        }
        resumeTries.current = 0;
        clearPendingSearch();
        setBusy(false);
        setFirstDone(true);
        // Saldo zerado (ex.: 2ª busca sem plano): o modal de oferta abre
        // direto — paga ali sem sair da tela.
        if (isCreditsError(msg)) setUpgradeOpen(true);
        setError(msg);
        return;
      }
      resumeTries.current = 0;
      clearPendingSearch();
      store({ jobId: data.jobId, results: null, meta: null });
      pollJob(data.jobId);
    } catch {
      setBusy(false);
      setFirstDone(true);
      setError(t.errNet);
    }
  }

  // Ao voltar pra página: retoma o job em andamento ou restaura o último resultado.
  useEffect(() => {
    let restored: StoredState | null = null;
    try {
      restored = JSON.parse(sessionStorage.getItem(STORE_KEY) ?? "null") as StoredState | null;
    } catch { /* ignora */ }
    if (restored?.results) {
      // Resultados em mãos: só restaura — não retoma job antigo.
      setResults(restored.results);
      setMeta(restored.meta);
      setSaved(savedFromResults(restored.results));
      if (restored.jobId) store({ jobId: null, results: restored.results, meta: restored.meta });
      return stopPolling;
    }
    if (restored?.jobId) {
      pollJob(restored.jobId);
      return stopPolling;
    }
    // Sem estado salvo: pergunta se há job recente rodando (ex.: abriu em outra aba).
    void (async () => {
      try {
        const res = await fetch("/api/search-jobs?latest=1", { cache: "no-store" });
        const data = (await res.json().catch(() => null)) as { job?: SearchJob | null } | null;
        if (data?.job?.status === "running") {
          store({ jobId: data.job.id, results: null, meta: null });
          pollJob(data.job.id);
        }
      } catch { /* sem job */ }
    })();
    return stopPolling;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Recém-saído do onboarding (?primeira=1): a primeira busca sai rodando
  // sozinha com o radar pré-configurado — sem saldo, a vitrine do banco
  // cobre de graça e qualquer erro de crédito abre o modal de oferta.
  // O param sai da URL pra um refresh não disparar a busca de novo.
  const autoStarted = useRef(false);
  useEffect(() => {
    if (!firstSearch || autoStarted.current) return;
    autoStarted.current = true;
    const url = new URL(window.location.href);
    url.searchParams.delete("primeira");
    router.replace(url.pathname + url.search);
    if (service) void doSearch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firstSearch]);

  // Volta do checkout: o config guardado antes de pagar vira busca sozinho.
  // resumeTries cobre a latência do webhook (o POST falharia "sem créditos"
  // se o provedor ainda não confirmou — retenta por ~30s).
  useEffect(() => {
    if (!checkoutReturn) return;
    const pending = readPendingSearch();
    if (!pending) return;
    if (pending.service && services.some((s) => s.slug === pending.service)) {
      setService(pending.service);
    }
    if (pending.niche) setNiche(pending.niche);
    if (pending.city) setCity(pending.city);
    if (typeof pending.refine === "string") setRefine(pending.refine);
    resumeTries.current = 8;
    setResumeTick(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checkoutReturn]);

  useEffect(() => {
    if (resumeTick > 0) void doSearch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resumeTick]);

  function toggleSelect(index: number) {
    setSelected((cur) => {
      const next = new Set(cur);
      if (next.has(index)) next.delete(index); else next.add(index);
      return next;
    });
  }

  function toggleSelectAll() {
    if (!results) return;
    const selectable = results.map((_, i) => i).filter((i) => !saved[i]);
    setSelected((cur) => cur.size === selectable.length ? new Set() : new Set(selectable));
  }

  async function saveLead(place: PlaceResult, index: number) {
    if (saving !== null || saved[index]) return;
    setSaving(index);
    const res = await fetch("/api/leads", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...place, serviceSlug: service, dados: place }),
    });
    const data = (await res.json().catch(() => null)) as { lead?: { id: string }; error?: string } | null;
    setSaving(null);
    if (!res.ok || !data?.lead) {
      setError(data?.error ?? t.errSave);
      return;
    }
    setSaved((s) => ({ ...s, [index]: data.lead!.id }));
  }

  async function saveIndexes(indexes: number[]): Promise<boolean> {
    if (!results || indexes.length === 0) return true;
    setSaving("all");
    const items = indexes.map((i) => results[i]).filter(Boolean);
    const res = await fetch("/api/leads", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ serviceSlug: service, leads: items }),
    });
    const data = (await res.json().catch(() => null)) as
      { leads?: (string | null)[]; salvos?: number; error?: string } | null;
    setSaving(null);
    if (!res.ok || !data?.leads) {
      setError(data?.error ?? t.errSave);
      return false;
    }
    setSaved((s) => {
      const next = { ...s };
      indexes.forEach((idx, k) => {
        const id = data.leads![k];
        if (id) next[idx] = id;
      });
      return next;
    });
    setSelected((cur) => { const next = new Set(cur); indexes.forEach((i) => next.delete(i)); return next; });
    return true;
  }

  function unsavedIndexes(): number[] {
    return (results ?? []).map((_, i) => i).filter((i) => !saved[i]);
  }

  // Filtros de oportunidade — dados do Instagram vem do scrape da busca.
  const FILTER_CHIPS: { key: string; label: string; test: (p: PlaceResult) => boolean }[] = [
    { key: "semSite", label: t.fNoSite, test: (p) => !p.site },
    { key: "comWa", label: t.fWa, test: (p) => p.whatsapp === true },
    { key: "semIg", label: t.fNoIg, test: (p) => !p.instagram },
    { key: "igFraco", label: t.fIgWeak, test: (p) => Boolean(p.instagram) && (p.ig?.seguidores ?? 0) < 5000 },
    { key: "poucasCurtidas", label: t.fLowLikes, test: (p) => Boolean(p.instagram) && (p.ig?.curtidas ?? 0) < 30 },
  ];
  const SORTS: { value: string; label: string; by: (a: PlaceResult, b: PlaceResult) => number }[] = [
    { value: "oportunidade", label: t.sortOpp, by: () => 0 },
    { value: "seguidores", label: t.sortFollowers, by: (a, b) => (a.ig?.seguidores ?? Infinity) - (b.ig?.seguidores ?? Infinity) },
    { value: "curtidas", label: t.sortLikes, by: (a, b) => (a.ig?.curtidas ?? Infinity) - (b.ig?.curtidas ?? Infinity) },
    { value: "nota", label: t.sortRating, by: (a, b) => (b.avaliacao ?? 0) - (a.avaliacao ?? 0) },
  ];
  function toggleChip(key: string) {
    setChips((cur) => {
      const next = new Set(cur);
      if (next.has(key)) next.delete(key); else next.add(key);
      return next;
    });
    setPage(1);
  }
  const filtered = (results ?? [])
    .filter((p) => FILTER_CHIPS.every((c) => !chips.has(c.key) || c.test(p)))
    .sort(SORTS.find((s) => s.value === sort)?.by ?? SORTS[0].by);

  const pageCount = results ? Math.max(1, Math.ceil(filtered.length / PAGE_SIZE)) : 1;
  const pageItems = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const selectableCount = results ? results.filter((_, i) => !saved[i]).length : 0;

  // Sugestão pro timeout: cidade com maior potencial estimado pro
  // nicho+serviço escolhidos, diferente da atual.
  const suggestedCity = (() => {
    const canon = canonicalNiche(niche);
    let best: { label: string; e: number } | null = null;
    for (const g of cGroups) {
      for (const c of g.cities) {
        if (c.label === city) continue;
        const e = potentialEstimate(c, canon, service);
        if (!best || e > best.e) best = { label: c.label, e };
      }
    }
    return best;
  })();

  return <div className="seek-console seek-console-v3">
    {firstSearchMode && <div className="seek-first" role="note">
      <span className="seek-first-ic"><Sparkles size={20} /></span>
      <div>
        <strong>{t.firstT}</strong>
        <p>{t.firstP}</p>
      </div>
    </div>}
    <form className="seek-form" data-onboarding="busca" onSubmit={(e) => { e.preventDefault(); void search(); }}>
      <SearchFormHeading lang={lang} />
      <label className="seek-field">
        <span>{t.fService}</span>
        <FancySelect ariaLabel={t.fServiceAria} icon={<BriefcaseBusiness size={17} />} value={service} onChange={setService}
          groups={[...new Set(services.map((s) => s.categoria))].map((categoria) => ({
            label: serviceCategory(categoria, lang),
            options: services.filter((s) => s.categoria === categoria)
              .map((s) => ({ value: s.slug, label: serviceName(s.slug, s.nome, lang) })),
          }))} />
      </label>
      <label className="seek-field">
        <span>{t.fNiche}</span>
        <FancySelect ariaLabel={t.fNicheAria} icon={<Building2 size={17} />} value={niche} onChange={setNiche}
          groups={nGroups.map((group) => ({
            label: group.label,
            options: group.options.map((o) => ({ value: o.label, label: o.label })),
          }))} />
      </label>
      <label className="seek-field seek-field-grow">
        <span>{t.fCity}</span>
        <FancySelect ariaLabel={t.fCity} value={city} onChange={setCity} icon={<MapPin size={14} />}
          searchPlaceholder={t.search}
          groups={cGroups.map((group) => ({
            label: group.region,
            options: group.cities.map((item) => ({
              value: item.label,
              label: item.label,
              badge: formatPotential(item, canonicalNiche(niche), service),
            })),
          }))} />
      </label>
      <label className="seek-field seek-field-refine">
        <span>{t.fRefine} <em>{t.fRefineOpt}</em></span>
        <input
          value={refine}
          onChange={(e) => setRefine(e.target.value)}
          placeholder={t.fRefinePh}
          maxLength={120}
        />
      </label>
      <button type="submit" className="button button-primary" disabled={busy}>
        {busy ? <Loader2 size={16} className="spin" /> : <Search size={16} />}
        {busy ? t.searching : t.search}
      </button>
    </form>

    {busy && <div className="seek-live">
      <div className="seek-live-head">
        <div className="seek-radar seek-radar-sm" aria-hidden="true"><span /><span /><span /><i /><b /><b /><b /></div>
        <div className="seek-live-head-txt">
          <strong>{t.liveWorking}</strong>
          <p>{liveEvents[liveEvents.length - 1]?.etapa ?? t.liveThinking}</p>
          <span>
            {livePlaces.length > 0 && <>{livePlaces.length} {t.liveFound} · </>}
            {jobStart && `${Math.floor((Date.now() - jobStart) / 1000)}s`}
          </span>
        </div>
      </div>
      {!(firstSearchMode && !firstDone) && <GenActivity events={liveEvents} running={busy} lang={lang} title={t.liveLog} />}
      {livePlaces.length > 0 && <>
        <p className="seek-live-title"><Radar size={13} /> {t.liveTitle} · {livePlaces.length}</p>
        <div className="seek-live-grid" data-onboarding="busca-resultados">
          {[...livePlaces].reverse().slice(0, 12).map((p) => (
            <div key={p.id ?? `${p.nome}|${p.imagem}`} className="seek-live-card">
              <div className="seek-live-side">
                <div className="seek-live-img">
                  <MapPin size={15} className="seek-live-img-fb" />
                  {p.imagem && <>
                    {/* eslint-disable-next-line @next/next/no-img-element -- thumbnail externo do Maps */}
                    <img src={placeImageSrc(p.imagem) ?? ""} alt="" loading="lazy"
                      onError={(e) => { e.currentTarget.style.display = "none"; }} />
                  </>}
                </div>
                {/* Status do site centralizado embaixo da logo. */}
                {p.prioridade !== "alta" && (!p.site
                  ? <em className="seek-live-gap"><Globe size={9} /> {t.noSite}</em>
                  : p.siteCheck?.estado === "fora" || p.siteCheck?.estado === "desatualizado"
                  ? <em className="seek-live-site"><Globe size={9} /> {p.siteCheck.estado === "fora" ? t.siteOut : t.siteOld}</em>
                  : <em className="seek-live-site"><Globe size={9} /> {t.hasSite}</em>)}
              </div>
              <div className="seek-live-body">
                <strong>{p.nome ?? "—"}</strong>
                <span>{[p.cidade, p.uf].filter(Boolean).join(" · ")}</span>
                <span className="seek-live-tags">
                  {p.prioridade === "alta" && <em className="seek-live-hot">{t.prioAlta}</em>}
                  {p.prioridade === "media" && <em>{t.prioMedia}</em>}
                  {p.instagram && <em><Instagram size={10} /> @{igHandle(p.instagram)}</em>}
                </span>
              </div>
            </div>
          ))}
        </div>
      </>}
    </div>}

    {upgradeOpen && <UpgradeModal loc={locale}
      initialOpen={planIntent ? `plan:${planIntent}` : null}
      beforeCheckout={() => writePendingSearch({ service, niche, city, refine })}
      onClose={() => setUpgradeOpen(false)}
      onPaid={() => void doSearch()} />}

    {busy && slow && <div className="seek-slow" role="status">
      <div className="seek-slow-text">
        <strong><AlarmClock size={15} /> {t.slowT}</strong>
        <p>{t.slowP}{suggestedCity ? ` ${t.slowCity} ${suggestedCity.label}.` : ""}</p>
      </div>
      <div className="seek-slow-actions">
        {suggestedCity && (
          <button type="button" className="button button-primary button-small"
            onClick={() => void doSearch(suggestedCity.label)}>
            <Search size={13} /> {t.slowTry} {suggestedCity.label}
          </button>
        )}
        <button type="button" className="button button-glass button-small"
          onClick={() => cancelSearch(false)}>
          <XCircle size={13} /> {t.slowCancel}
        </button>
      </div>
    </div>}

    {timedOut && !busy && <div className="seek-slow" role="alert">
      <div className="seek-slow-text">
        <strong><AlarmClock size={15} /> {t.timeoutT}</strong>
        <p>{t.timeoutP}</p>
      </div>
      <div className="seek-slow-actions">
        {suggestedCity && (
          <button type="button" className="button button-primary button-small"
            onClick={() => void doSearch(suggestedCity.label)}>
            <Search size={13} /> {t.slowTry} {suggestedCity.label}
          </button>
        )}
      </div>
    </div>}

    {error && (isCreditsError(error)
      ? <OutOfCredits onPaid={() => void doSearch()} beforeCheckout={() => writePendingSearch({ service, niche, city, refine })} loc={locale} lang={locale.lang} trial={!subscribed} expired={!subscribed && !dailyActive} />
      : <p role="alert" className="auth-error">{error}</p>)}

    {results === null && !busy && !error && <SearchEmptyState lang={lang} />}

    {results !== null && !busy && <div className="seek-results-heading"><div><h2>{ui.results}</h2>{meta && <p className="seek-meta">{results.length} {results.length === 1 ? t.foundOne : t.found}</p>}</div>{results.length > 0 && <div className="seek-view-toggle" role="group" aria-label={`${ui.grid} / ${ui.list}`}><button type="button" aria-label={ui.grid} aria-pressed={view === "grid"} onClick={() => setView("grid")}><LayoutGrid size={17} /></button><button type="button" aria-label={ui.list} aria-pressed={view === "list"} onClick={() => setView("list")}><List size={17} /></button></div>}</div>}

    {results !== null && results.length === 0 && !error && !busy &&
      <p className="seek-empty">{t.empty}</p>}

    {results !== null && results.length > 0 && <div className="seek-bulkbar">
      <label className="seek-check">
        <input type="checkbox"
          checked={selectableCount > 0 && selected.size === selectableCount}
          onChange={toggleSelectAll} />
        <span>{selected.size === 0 ? t.selectAll : `${selected.size} ${t.selected}`}</span>
      </label>
      {selected.size > 0 && <button type="button" className="button button-primary button-small"
        disabled={saving !== null} onClick={() => void saveIndexes([...selected])}>
        {saving === "all" ? <Loader2 size={13} className="spin" /> : <BookmarkPlus size={13} />}
        {t.saveLeads} {selected.size} {t.leadsW}
      </button>}
    </div>}

    {results !== null && results.length > 0 && <div className="seek-filters" role="group" aria-label={t.filters}>
      <span className="seek-filters-label"><SlidersHorizontal size={12} />{t.filters}</span>
      {FILTER_CHIPS.map((c) => (
        <button key={c.key} type="button"
          className={`seek-chip${chips.has(c.key) ? " active" : ""}`}
          aria-pressed={chips.has(c.key)}
          onClick={() => toggleChip(c.key)}>
          {c.label}<span className="seek-chip-total">{results.filter(c.test).length}</span>
        </button>
      ))}
      <span className="seek-filters-sort">
        <FancySelect ariaLabel={t.sortBy} value={sort} onChange={(v) => { setSort(v); setPage(1); }}
          groups={[{ label: t.sortBy, options: SORTS.map((s) => ({ value: s.value, label: s.label })) }]} />
      </span>
    </div>}
    {results !== null && filtered.length === 0 && !busy && <p className="seek-empty">{t.noneHere}</p>}

    <div className={`seek-grid${view === "list" ? " seek-grid-list" : ""}`}>
      {pageItems.map((p) => {
        const i = results!.indexOf(p);
        const check = p.siteCheck ? siteCheckBadge(p.siteCheck, t) : null;
        return <article key={p.id ?? i} className={`seek-card${selected.has(i) ? " selected" : ""}`}>
          <button type="button" className="seek-card-check" aria-label={`${ui.select}: ${p.nome ?? "—"}`}
            aria-pressed={selected.has(i)} onClick={() => toggleSelect(i)}>
            {selected.has(i) ? <CheckCircle2 size={17} /> : <span className="seek-check-dot" />}
          </button>
          <div className="seek-cover">
            {p.imagem
              ? <div className="seek-card-img" style={{ backgroundImage: `url(${JSON.stringify(placeImageSrc(p.imagem))})` }} role="img" aria-label={p.nome ?? ui.results} />
              : <div className="seek-card-img seek-card-img-empty" aria-hidden>
                  <span className="seek-monogram">{p.nome?.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join("").toUpperCase() || <Building2 size={22} />}</span>
                </div>}
            {p.prioridade === "alta" && <span className="seek-priority"><Sparkles size={12} />{t.prioAlta}</span>}
          </div>
          <div className="seek-card-body">
            <div className="seek-card-top">
              <h3>{p.nome ?? "Sem nome"}</h3>
              {p.avaliacao !== null && <span className="seek-score"><Star size={12} />{p.avaliacao.toFixed(1)}{p.totalAvaliacoes ? ` (${p.totalAvaliacoes})` : ""}</span>}
            </div>
            {p.categoria && <span className="seek-category">{p.categoria}</span>}
            {p.endereco && <p className="seek-line"><MapPin size={12} /><span>{[p.endereco, p.cidade, p.uf].filter(Boolean).join(" · ")}</span></p>}
            {p.telefone && <a className="seek-line" href={`tel:${p.telefone.replace(/[^\d+]/g, "")}`}><Phone size={12} /><span>{p.telefone}</span></a>}
            <div className="seek-badges">
              {p.prioridade === "media" && <span className="seek-badge">{t.prioMedia}</span>}
              {/* prioridade "alta" = Instagram sem site — o selo já diz tudo. */}
              {p.prioridade !== "alta" && (p.site && check
                ? <a className={`seek-badge ${check.cls}`} href={p.site} target="_blank" rel="noopener noreferrer" title={check.sinais}><Globe size={11} />{check.label}</a>
                : p.site
                ? <a className="seek-badge seek-badge-ok" href={p.site} target="_blank" rel="noopener noreferrer"><Globe size={11} />{t.hasSite}</a>
                : <span className="seek-badge seek-badge-gap">{t.noSite}</span>)}
              {check && check.sinais && p.siteCheck!.estado !== "bom" &&
                <span className="seek-badge seek-site-note" title={check.sinais}>{check.sinais.split(" · ")[0]}</span>}
              {p.whatsapp === true && <span className="seek-badge seek-badge-ok"><MessageCircle size={11} />{t.waOk}</span>}
              {p.whatsapp === false && p.telefone && <span className="seek-badge">{t.waNo}</span>}
              {p.sitePronto && <span className="seek-badge seek-badge-ok">{t.siteDone}</span>}
              {p.status === "CLOSED_PERMANENTLY" && <span className="seek-badge">{t.closed}</span>}
            </div>
            {p.instagram && igUrl(p.instagram) && <a className="seek-ig" href={igUrl(p.instagram)!}
              target="_blank" rel="noopener noreferrer" title={p.ig?.bio ?? p.instagram ?? ""}>
              <span className="seek-ig-head">
                {p.ig?.foto
                  // eslint-disable-next-line @next/next/no-img-element -- CDN do Instagram
                  ? <img className="seek-ig-pic" src={p.ig.foto} alt="" loading="lazy" />
                  : <span className="seek-ig-pic seek-ig-pic-empty"><Instagram size={12} /></span>}
                <span className="seek-ig-handle">@{igHandle(p.instagram)}</span>
                <ExternalLink className="seek-ig-ext" size={11} />
              </span>
              {p.ig && (p.ig.seguidores !== null || p.ig.posts !== null || p.ig.curtidas !== null) && <span className="seek-ig-stats">
                {p.ig.seguidores !== null && <span className="seek-ig-stat"><Users size={11} />{fmtCompact(p.ig.seguidores, lang)} {t.igFollowers}</span>}
                {p.ig.posts !== null && <span className="seek-ig-stat">{fmtCompact(p.ig.posts, lang)} {t.igPosts}</span>}
                {p.ig.curtidas !== null && <span className="seek-ig-stat"><Heart size={11} />{fmtCompact(p.ig.curtidas, lang)} {t.igLikes}</span>}
              </span>}
            </a>}
            {!p.instagram && <div className="seek-ig seek-ig-miss"><Instagram size={13} /><span>{t.igMiss}</span></div>}
            <div className="seek-card-actions" data-saved={!!saved[i]}>
              {saved[i]
                ? <Link className="button button-glass button-small" href={`/app/leads/${saved[i]}`}><CheckCircle2 size={14} />{t.viewLead}</Link>
                : <button type="button" className="button button-glass button-small" disabled={saving !== null}
                    onClick={() => void saveLead(p, i)}>
                    {saving === i ? <Loader2 size={14} className="spin" /> : <BookmarkPlus size={14} />}{t.saveLead}</button>}
              {p.mapsUrl && <a className="text-link" href={p.mapsUrl} target="_blank" rel="noopener noreferrer">Maps<ExternalLink size={12} /></a>}
            </div>
          </div>
        </article>;
      })}
    </div>

    {pageCount > 1 && <nav className="lead-pager" aria-label={t.pagerAria}>
      <button type="button" className="button button-glass button-small" disabled={page <= 1}
        onClick={() => setPage((p) => Math.max(1, p - 1))}>
        <ChevronLeft size={14} /> {t.prev}
      </button>
      <span className="lead-pager-info">{page} / {pageCount}</span>
      <button type="button" className="button button-glass button-small" disabled={page >= pageCount}
        onClick={() => setPage((p) => Math.min(pageCount, p + 1))}>
        {t.next} <ChevronRight size={14} />
      </button>
    </nav>}

    {confirming && <div className="pix-overlay" role="dialog" aria-modal="true" aria-label={t.confirmT}
      onClick={() => setConfirming(false)}>
      <section className="pix-panel seek-confirm" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="pix-close" aria-label="×" onClick={() => setConfirming(false)}>×</button>
        <h2><Search size={18} /> {t.confirmT}</h2>
        <p className="seek-meta">
          <strong>{unsavedIndexes().length}</strong> {t.confirmP}
        </p>
        <div className="seek-confirm-actions">
          {selected.size > 0 && <button type="button" className="button button-primary"
            disabled={saving !== null}
            onClick={() => void (async () => {
              if (await saveIndexes([...selected])) void doSearch();
            })()}>
            {saving === "all" ? <Loader2 size={14} className="spin" /> : <BookmarkPlus size={14} />}
            {t.saveLeads} {selected.size} {t.confirmSaveSel}
          </button>}
          <button type="button" className="button button-primary"
            disabled={saving !== null}
            onClick={() => void (async () => {
              if (await saveIndexes(unsavedIndexes())) void doSearch();
            })()}>
            {saving === "all" ? <Loader2 size={14} className="spin" /> : <BookmarkPlus size={14} />}
            {t.confirmSaveAll}
          </button>
          <button type="button" className="button button-glass"
            disabled={saving !== null}
            onClick={() => void doSearch()}>
            {t.confirmSkip}
          </button>
        </div>
      </section>
    </div>}
  </div>;
}
