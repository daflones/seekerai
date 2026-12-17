"use client";

// Tour guiado do onboarding: welcome com voz (ElevenLabs server-side),
// convite, spotlight nas páginas reais (data-onboarding), narração por
// etapa, recompensa no início e cupom final. Só aparece pra quem ainda
// não decidiu nesta versão — estado persiste em onboarding_progress.
import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { bellChime, stepTick } from "@/lib/notify-sound";
import { TOUR_DEMO_LEAD_ID, type LeadRow } from "@/lib/app-client";
import {
  ChevronLeft, ChevronRight, Copy, Pause, Play, Sparkles, Ticket,
  Volume2, VolumeX, X, Zap,
} from "lucide-react";
import { copyText, toast } from "./toast-host";

type Step = {
  id: number; ordem: number; chave: string; titulo: string; texto: string;
  rota: string | null; seletor: string | null;
  audio_url: string | null; narracao_texto: string | null;
};
type State = {
  enabled: boolean; versao: string; narracao: boolean;
  bonus: number; couponPct: number; welcomeAudio: string | null;
  nome: string; steps: Step[];
  progress: { status: string; etapa: number; bonus_creditos: number } | null;
};
type Phase = "boot" | "welcome" | "invite" | "tour" | "finish" | "hidden" | "resume-chip";
type Rect = { top: number; left: number; width: number; height: number };

const post = (body: unknown) => fetch("/api/onboarding/tour", {
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
}).then((r) => r.json()).catch(() => ({}));

// Lead de exemplo exibido no CRM durante as etapas em /app/leads —
// o funil vazio ficava feio; agora o tour mostra um lead realista.
const TOUR_DEMO_LEAD: LeadRow = {
  id: TOUR_DEMO_LEAD_ID, service_slug: "sites", place_id: null,
  nome: "Barbearia Estilo Norte", endereco: "Rua Augusta, 1240",
  bairro: "Consolação", cidade: "São Paulo", uf: "SP",
  telefone: "+55 11 99876-5432", site: null, avaliacao: 4.7,
  total_avaliacoes: 128, categoria: "Barbearia", maps_url: null,
  imagem: null, instagram: "@estilonorte", status: "novo",
  whatsapp: "sim", notas: null, valor_fechado: null,
  created_at: new Date().toISOString(),
};

function tourDemo(detail: { lead: LeadRow; board: boolean | null } | null) {
  window.dispatchEvent(new CustomEvent("seeker:tour-demo", { detail }));
}

export function OnboardingTour() {
  const router = useRouter();
  const pathname = usePathname();
  const [phase, setPhase] = useState<Phase>("boot");
  const [state, setState] = useState<State | null>(null);
  const [idx, setIdx] = useState(0);
  const [rect, setRect] = useState<Rect | null>(null);
  const [muted, setMuted] = useState(false);
  const [audioOn, setAudioOn] = useState(false);
  const [narrDone, setNarrDone] = useState(true);
  const [stepAudio, setStepAudio] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const idxRef = useRef(0);
  idxRef.current = idx;
  const steps = state?.steps ?? [];
  const step = steps[idx] ?? null;

  const stopAudio = useCallback(() => {
    audioRef.current?.pause();
    audioRef.current = null;
    setAudioOn(false);
  }, []);

  // onDone(ended): true só quando a narração terminou de verdade
  // (erro/falha de play não conta — libera o avanço sem pular sozinho).
  const playUrl = useCallback((url: string | null, onDone?: (ended: boolean) => void) => {
    stopAudio();
    if (!url || muted) { onDone?.(false); return; }
    const a = new Audio(url);
    a.onended = () => { setAudioOn(false); onDone?.(true); };
    a.onerror = () => { setAudioOn(false); onDone?.(false); };
    audioRef.current = a;
    void a.play().then(() => setAudioOn(true)).catch(() => { setAudioOn(false); onDone?.(false); });
  }, [muted, stopAudio]);

  // Boot: busca config + progresso. Sem decisão nesta versão → welcome.
  useEffect(() => {
    let live = true;
    void fetch("/api/onboarding/tour", { cache: "no-store" })
      .then((r) => r.ok ? r.json() : null)
      .then((d: State | { enabled?: false } | null) => {
        if (!live || !d?.enabled) return;
        const s = d as State;
        setState(s);
        if (!s.progress) setPhase("welcome");
        else if (s.progress.status === "iniciado") { setIdx(s.progress.etapa); setPhase("resume-chip"); }
      })
      .catch(() => {});
    return () => { live = false; stopAudio(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Welcome: efeito sonoro (sino) + frase personalizada com o nome via
  // voz clonada; fallback pro áudio fixo do admin se a voz falhar.
  useEffect(() => {
    if (phase !== "welcome" || !state?.narracao || muted) return;
    let cancelled = false;
    const seq = async () => {
      bellChime();
      const urls: string[] = [];
      const r = await fetch("/api/onboarding/voz?t=nome", { cache: "no-store" }).catch(() => null);
      if (r?.ok) {
        const d = await r.json().catch(() => ({}));
        if (d?.audio) urls.push(d.audio);
      }
      if (!urls.length && state.welcomeAudio) urls.push(state.welcomeAudio);
      for (const u of urls) {
        if (cancelled || muted) return;
        await new Promise<void>((res) => {
          const a = new Audio(u);
          audioRef.current = a;
          a.onended = () => res();
          a.onerror = () => res();
          void a.play().then(() => setAudioOn(true)).catch(() => res());
        });
      }
      if (!cancelled) setAudioOn(false);
    };
    void seq();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, state, muted]);

  const findRect = useCallback((sel: string | null): Rect | null => {
    if (!sel) return null;
    const el = document.querySelector(sel);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    if (r.width < 8 || r.height < 8) return null;
    return { top: r.top, left: r.left, width: r.width, height: r.height };
  }, []);

  // Ao entrar numa etapa: injeta o lead de exemplo nas telas de leads,
  // navega/localiza o elemento e resolve a narração (audio_url do admin
  // ou TTS sob demanda do texto da etapa). O avanço só libera quando a
  // narração termina — e aí a etapa avança sozinha.
  useEffect(() => {
    if (phase !== "tour" || !step) return;
    stopAudio();
    setStepAudio(null);

    // Funil: simula lead realista no quadro (kanban pro CRM, grade pro arsenal).
    if (step.rota === "/app/leads") {
      tourDemo({ lead: TOUR_DEMO_LEAD, board: step.chave === "pipeline" ? true : step.chave === "arsenal" ? false : null });
    } else {
      tourDemo(null);
    }

    const idxAtStep = idx;
    const wantsAudio = !!(state?.narracao && !muted);
    if (wantsAudio) stepTick(); // efeito sonoro de transição
    setNarrDone(!wantsAudio);
    let cancelAudio = false;
    if (wantsAudio) {
      void (async () => {
        let url = step.audio_url;
        if (!url) {
          const r = await fetch(`/api/onboarding/voz?t=step&step=${encodeURIComponent(step.chave)}`, { cache: "no-store" }).catch(() => null);
          if (cancelAudio || idxRef.current !== idxAtStep) return;
          url = r?.ok ? ((await r.json().catch(() => ({})))?.audio ?? null) : null;
        }
        if (cancelAudio || idxRef.current !== idxAtStep) return;
        setStepAudio(url);
        if (!url) { setNarrDone(true); return; }
        playUrl(url, (ended) => {
          setNarrDone(true);
          // Narração terminou → avança sozinho pro próximo passo.
          if (ended) window.setTimeout(() => {
            if (idxRef.current !== idxAtStep) return;
            if (idxAtStep >= steps.length - 1) void finish(); else setIdx(idxAtStep + 1);
          }, 750);
        });
      })();
    }
    let tries = 0;
    const locate = () => {
      const r = findRect(step.seletor);
      if (r) {
        const el = document.querySelector(step.seletor!);
        el?.scrollIntoView({ block: "center", behavior: "smooth" });
        window.setTimeout(() => setRect(findRect(step.seletor)), 420);
      } else if (tries++ < 14) {
        window.setTimeout(locate, 300);
      } else {
        setRect(null); // seletor ausente → tooltip centralizada
      }
    };
    if (step.rota && !pathname.startsWith(step.rota)) {
      router.push(step.rota);
      window.setTimeout(locate, 500);
    } else {
      locate();
    }
    void post({ acao: "etapa", etapa: idx });
    const onMove = () => setRect(findRect(step.seletor));
    window.addEventListener("resize", onMove);
    window.addEventListener("scroll", onMove, true);
    return () => {
      cancelAudio = true;
      window.removeEventListener("resize", onMove);
      window.removeEventListener("scroll", onMove, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, idx]);

  // Mutar no meio da etapa libera o avanço (áudio não roda mesmo).
  useEffect(() => { if (muted) setNarrDone(true); }, [muted]);

  const close = useCallback(() => { stopAudio(); tourDemo(null); setPhase("hidden"); }, [stopAudio]);

  const finish = useCallback(async () => {
    await post({ acao: "concluir", etapa: idx });
    stopAudio();
    tourDemo(null);
    setPhase("finish");
    // Narração do encerramento: cupom + planos/créditos, tom caloroso.
    if (state?.narracao && !muted) {
      bellChime();
      const r = await fetch("/api/onboarding/voz?t=finish", { cache: "no-store" }).catch(() => null);
      const url = r?.ok ? ((await r.json().catch(() => ({})))?.audio ?? null) : null;
      if (url) playUrl(url);
    }
  }, [idx, stopAudio, state?.narracao, muted, playUrl]);

  const abandon = useCallback(async () => {
    await post({ acao: "abandonar", etapa: idx });
    close();
  }, [idx, close]);

  // Avanço travado enquanto a narração da etapa não termina (narração
  // ligada + etapa atual — narDone vira true quando o áudio acaba,
  // falha ou a etapa simplesmente não tem áudio).
  const advanceBlocked = !!(state?.narracao && !muted && !narrDone);

  // Teclado: →/Enter avança (quando liberado), ← volta, Esc sai.
  useEffect(() => {
    if (phase !== "tour") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") void abandon();
      else if (e.key === "ArrowRight" || e.key === "Enter") {
        if (advanceBlocked) return;
        if (idx >= steps.length - 1) void finish(); else setIdx(idx + 1);
      } else if (e.key === "ArrowLeft" && idx > 0) setIdx(idx - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phase, idx, steps.length, abandon, finish, advanceBlocked]);

  if (phase === "boot" || phase === "hidden" || !state) return null;

  // Chip de retomada — quem começou e saiu volta do ponto salvo.
  if (phase === "resume-chip") {
    return (
      <button type="button" className="onb-resume" onClick={() => setPhase("tour")}>
        <Sparkles size={14} /> Continuar o tour guiado
      </button>
    );
  }

  // ── Welcome ──
  if (phase === "welcome") {
    return (
      <div className="onb-full" role="dialog" aria-modal="true" aria-label="Boas-vindas ao SeekerAI">
        <div className="splash-glow" />
        <div className="onb-welcome">
          <svg className="splash-mark" viewBox="0 0 64 64" fill="none" aria-hidden="true">
            <circle className="splash-ring" cx="27" cy="27" r="17" />
            <path className="splash-handle" d="M39.5 39.5 54 54" />
            <circle className="splash-dot" cx="27" cy="27" r="4.5" />
          </svg>
          <h1 className="onb-welcome-title">
            Seja bem-vindo ao <span className="gradient-text">Seeker</span>
            {state.nome ? <>, <em className="onb-name">{state.nome}</em></> : null}!
          </h1>
          <p className="onb-welcome-sub">Sua máquina de encontrar e conquistar clientes.</p>
          <div className="onb-audio-row">
            <button type="button" className="onb-icon-btn" onClick={() => { setMuted(!muted); if (!muted) stopAudio(); }}
              title={muted ? "Ativar narração" : "Silenciar narração"} aria-pressed={muted}>
              {muted || !state.narracao ? <VolumeX size={15} /> : <Volume2 size={15} />}
            </button>
            {audioOn && <span className="onb-eq" aria-hidden="true"><i /><i /><i /></span>}
          </div>
          <button type="button" className="button button-primary" onClick={() => { stopAudio(); setPhase("invite"); }}>
            Continuar <ChevronRight size={15} />
          </button>
        </div>
      </div>
    );
  }

  // ── Convite ──
  if (phase === "invite") {
    return (
      <div className="onb-dim-full" role="dialog" aria-modal="true">
        <div className="onb-card onb-invite">
          <span className="onb-invite-glow" aria-hidden="true" />
          <span className="onb-invite-mark" aria-hidden="true">
            <svg viewBox="0 0 64 64" fill="none"><circle cx="27" cy="27" r="17" /><path d="M39.5 39.5 54 54" /><circle cx="27" cy="27" r="4.5" /></svg>
          </span>
          <span className="eyebrow"><Sparkles size={12} /> TOUR GUIADO</span>
          <h2>Quer conhecer tudo o que o Seeker pode fazer por você?</h2>
          <p>Preparamos uma apresentação rápida pra mostrar como encontrar oportunidades, conquistar clientes e transformar negócios com nossas ferramentas.</p>
          {state.bonus > 0 && <div className="onb-bonus-chip">
            <span className="onb-bonus-icon" aria-hidden="true"><Zap size={17} /></span>
            <div><strong>+{state.bonus} créditos de boas-vindas</strong>
              <small>A primeira busca sai por nossa conta — comece já.</small></div>
          </div>}
          <div className="onb-invite-btns">
            <button type="button" className="onb-btn-yes" onClick={async () => {
              const r = await post({ acao: "iniciar" });
              if (r.creditos > 0) toast(`+${r.creditos} créditos de boas-vindas!`);
              setIdx(0);
              setPhase("tour");
            }}>
              <Sparkles size={15} /> Sim, quero conhecer
            </button>
            <button type="button" className="onb-btn-no" onClick={async () => { await post({ acao: "recusar" }); close(); }}>
              Não, obrigado
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ── Tela final ──
  if (phase === "finish") {
    return (
      <div className="onb-dim-full" role="dialog" aria-modal="true">
        <div className="onb-card onb-finish">
          <div className="onb-finish-glow" />
          <Sparkles size={26} className="onb-finish-ic" />
          <h2>Agora você já conhece o potencial do <span className="gradient-text">Seeker</span>.</h2>
          {state.narracao && (
            <div className="onb-audio-row">
              <button type="button" className="onb-icon-btn" onClick={() => { setMuted(!muted); if (!muted) stopAudio(); }}
                title={muted ? "Ativar narração" : "Silenciar narração"} aria-pressed={muted}>
                {muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
              </button>
              {audioOn && <span className="onb-eq" aria-hidden="true"><i /><i /><i /></span>}
            </div>
          )}
          <p>Está na hora de transformar oportunidades em clientes!</p>
          {state.couponPct > 0 && (
            <div className="onb-coupon">
              <Ticket size={16} />
              <div>
                <strong>{state.couponPct}% OFF no primeiro plano</strong>
                <small>Desconto aplicado automaticamente no checkout — ou compre pacotes de créditos avulsos, sem mensalidade.</small>
              </div>
            </div>
          )}
          <div className="onb-invite-btns">
            <button type="button" className="button button-primary" onClick={() => { close(); router.push("/app/planos"); router.refresh(); }}>
              Conhecer os planos <ChevronRight size={15} />
            </button>
            <button type="button" className="button button-glass" onClick={() => { close(); router.refresh(); }}>
              Começar a usar
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ── Tour (spotlight) ──
  const pad = 10;
  const vw = typeof window === "undefined" ? 1200 : window.innerWidth;
  const vh = typeof window === "undefined" ? 800 : window.innerHeight;
  const spot = rect ? {
    top: rect.top - pad, left: rect.left - pad,
    width: rect.width + pad * 2, height: rect.height + pad * 2,
  } : null;
  const clip = spot
    ? `polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${spot.left}px ${spot.top}px, ${spot.left}px ${spot.top + spot.height}px, ${spot.left + spot.width}px ${spot.top + spot.height}px, ${spot.left + spot.width}px ${spot.top}px, ${spot.left}px ${spot.top}px)`
    : undefined;
  const tipW = Math.min(360, vw - 24);
  const below = spot ? spot.top + spot.height + 14 + 240 < vh : true;
  const tipStyle: React.CSSProperties = spot ? {
    width: tipW,
    top: below ? spot.top + spot.height + 14 : Math.max(12, spot.top - 14 - 240),
    left: Math.max(12, Math.min(vw - tipW - 12, spot.left + spot.width / 2 - tipW / 2)),
  } : { width: tipW, top: "50%", left: "50%", transform: "translate(-50%,-50%)" };

  const tipLeft = typeof tipStyle.left === "number" ? tipStyle.left : vw / 2 - tipW / 2;
  const arrowLeft = spot ? Math.max(18, Math.min(tipW - 18, spot.left + spot.width / 2 - tipLeft)) : tipW / 2;

  return (
    <div className="onb-tour" role="dialog" aria-modal="true" aria-label={step?.titulo}>
      <div className="onb-dim" style={clip ? { clipPath: clip } : undefined} />
      {spot && <div className="onb-spot" style={spot} />}
      <div className="onb-tip" style={tipStyle}>
        {spot && <span className={`onb-arrow ${below ? "up" : "down"}`} style={{ left: arrowLeft }} aria-hidden="true" />}
        <div className="onb-tip-top">
          <strong>{step?.titulo}</strong>
          <span className="onb-tip-count">{idx + 1} / {steps.length}</span>
        </div>
        <p>{step?.narracao_texto || step?.texto}</p>
        <div className="onb-tip-dots">
          {steps.map((s, i) => <i key={s.id} className={i === idx ? "on" : i < idx ? "done" : ""} />)}
        </div>
        <div className="onb-tip-btns">
          <button type="button" className="onb-link" onClick={() => void abandon()}>Pular tour</button>
          <span className="onb-tip-spacer" />
          {state.narracao && (<>
            <button type="button" className="onb-icon-btn" title={audioOn ? "Pausar narração" : "Ouvir narração"}
              onClick={() => {
                if (audioOn) { stopAudio(); return; }
                const url = stepAudio ?? step?.audio_url;
                if (url) { setNarrDone(false); playUrl(url, (ended) => setNarrDone(true)); }
              }}>
              {audioOn ? <Pause size={13} /> : <Play size={13} />}
            </button>
            <button type="button" className="onb-icon-btn" title={muted ? "Ativar narração" : "Desativar narração"}
              aria-pressed={muted}
              onClick={() => { setMuted(!muted); if (!muted) stopAudio(); }}>
              {muted ? <VolumeX size={13} /> : <Volume2 size={13} />}
            </button>
          </>)}
          {idx > 0 && <button type="button" className="button button-glass button-small" onClick={() => setIdx(idx - 1)}>
            <ChevronLeft size={14} /> Voltar
          </button>}
          <button type="button" className="button button-primary button-small" disabled={advanceBlocked}
            title={advanceBlocked ? "Ouça a explicação até o fim pra continuar" : undefined}
            onClick={() => idx >= steps.length - 1 ? void finish() : setIdx(idx + 1)}>
            {advanceBlocked && <span className="onb-eq mini" aria-hidden="true"><i /><i /><i /></span>}
            {idx >= steps.length - 1 ? "Concluir" : "Próximo"} <ChevronRight size={14} />
          </button>
        </div>
      </div>
      <button type="button" className="onb-close" onClick={() => void abandon()} aria-label="Encerrar tour"><X size={15} /></button>
    </div>
  );
}
