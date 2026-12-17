"use client";

// Onboarding dedicado (/app/onboarding): welcome narrado com o nome,
// pergunta "por onde conheceu" (voz via microfone transcrita pelo
// ElevenLabs Scribe, ou sugestões clicáveis), convite narrado pro tour,
// 4 etapas com demos embutidos (lead, Brand Kit e site de exemplo —
// visuais, não interativos) e encerramento com cupom → /app/planos.
// Substitui o quiz antigo e o tour overlay: tudo numa página só,
// carregando por fases — sem travar a navegação.
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { bellChime, stepTick } from "@/lib/notify-sound";
import { trackMeta } from "@/lib/meta";
import {
  Check, ChevronLeft, ChevronRight, CircleEllipsis, Facebook, Globe,
  Instagram, MapPin, MessageCircle, MessagesSquare, Mic, MicOff, Pause,
  Phone, Search, Share2, Sparkles, Square, Star,
  Volume2, VolumeX, Youtube, Zap,
} from "lucide-react";
import { toast } from "./toast-host";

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
type Phase = "boot" | "welcome" | "origem" | "invite" | "tour" | "finish";
type TourSearch = {
  status: "idle" | "running" | "done" | "error";
  etapa: string | null; progresso: number | null;
  results: { nome: string; categoria: string | null; cidade: string | null; avaliacao: number | null }[];
};

const post = (body: unknown) => fetch("/api/onboarding/tour", {
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
}).then((r) => r.json()).catch(() => ({}));

const ORIGENS = [
  { value: "instagram", label: "Instagram", icon: Instagram },
  { value: "tiktok", label: "TikTok", icon: Share2 },
  { value: "youtube", label: "YouTube", icon: Youtube },
  { value: "google", label: "Pesquisei no Google", icon: Search },
  { value: "indicacao", label: "Indicação de alguém", icon: MessagesSquare },
  { value: "whatsapp", label: "WhatsApp", icon: MessageCircle },
  { value: "facebook", label: "Facebook", icon: Facebook },
];

// Lead de exemplo mostrado nas etapas do CRM/arsenal — só visual.
const DEMO_LEAD = {
  nome: "Barbearia Estilo Norte", categoria: "Barbearia",
  endereco: "Rua Augusta, 1240 · São Paulo · SP",
  telefone: "+55 11 99876-5432", avaliacao: 4.7, instagram: "@estilonorte",
};

export function OnboardingFlow({ nome: nomeProp, plano }: { nome: string; plano: string | null }) {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>("boot");
  const [state, setState] = useState<State | null>(null);
  const [idx, setIdx] = useState(0);
  const [muted, setMuted] = useState(false);
  const [audioOn, setAudioOn] = useState(false);
  const [narrDone, setNarrDone] = useState(true);
  const [origem, setOrigem] = useState("");
  const [origemOutro, setOrigemOutro] = useState("");
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [micDenied, setMicDenied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState<TourSearch>({ status: "idle", etapa: null, progresso: null, results: [] });
  const searchStarted = useRef(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const recRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const idxRef = useRef(0);
  idxRef.current = idx;
  const steps = state?.steps ?? [];
  const step = steps[idx] ?? null;
  const nome = state?.nome || nomeProp;

  const stopAudio = useCallback(() => {
    audioRef.current?.pause();
    audioRef.current = null;
    setAudioOn(false);
  }, []);

  const playUrl = useCallback((url: string | null, onDone?: (ended: boolean) => void) => {
    stopAudio();
    if (!url || muted) { onDone?.(false); return; }
    const a = new Audio(url);
    a.onended = () => { setAudioOn(false); onDone?.(true); };
    a.onerror = () => { setAudioOn(false); onDone?.(false); };
    audioRef.current = a;
    void a.play().then(() => setAudioOn(true)).catch(() => { setAudioOn(false); onDone?.(false); });
  }, [muted, stopAudio]);

  const fetchVoice = useCallback(async (t: string) => {
    const r = await fetch(`/api/onboarding/voz?t=${t}`, { cache: "no-store" }).catch(() => null);
    return r?.ok ? ((await r.json().catch(() => ({})))?.audio ?? null) : null;
  }, []);

  // Boot: config + etapas + progresso.
  useEffect(() => {
    let live = true;
    trackMeta("CompleteRegistration");
    trackMeta("StartTrial", { content_name: "free-plan" });
    void fetch("/api/onboarding/tour", { cache: "no-store" })
      .then((r) => r.ok ? r.json() : null)
      .then((d: State | { enabled?: false } | null) => {
        if (!live) return;
        if (!d || !("enabled" in d) || d.enabled !== true) { router.replace("/app"); return; }
        const s = d as State;
        setState(s);
        if (s.progress?.status === "iniciado") { setIdx(Math.min(s.progress.etapa, s.steps.length - 1)); setPhase("tour"); }
        else if (s.progress?.status === "concluido") router.replace("/app");
        else setPhase("welcome");
      })
      .catch(() => router.replace("/app"));
    return () => { live = false; stopAudio(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Welcome: sino + frase com o nome; auto-avança quando termina.
  useEffect(() => {
    if (phase !== "welcome" || !state) return;
    if (!state.narracao || muted) { setNarrDone(true); return; }
    let cancelled = false;
    setNarrDone(false);
    void (async () => {
      bellChime();
      const url = await fetchVoice("nome");
      if (cancelled || muted) { setNarrDone(true); return; }
      if (!url && state.welcomeAudio) playUrl(state.welcomeAudio, (ended) => { if (ended) setNarrDone(true); else setNarrDone(true); });
      else if (!url) setNarrDone(true);
      else playUrl(url, () => { setNarrDone(true); window.setTimeout(() => { if (!cancelled) setPhase("origem"); }, 900); });
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, state, muted]);

  // Origem: narração da pergunta com o nome.
  useEffect(() => {
    if (phase !== "origem" || !state?.narracao || muted) return;
    let cancelled = false;
    void (async () => {
      const url = await fetchVoice("origem");
      if (!cancelled) playUrl(url);
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, state?.narracao, muted]);

  // Invite: narração com o nome — "quer conhecer? não precisa se não quiser".
  useEffect(() => {
    if (phase !== "invite" || !state?.narracao || muted) return;
    let cancelled = false;
    void (async () => {
      const url = await fetchVoice("invite");
      if (!cancelled) playUrl(url);
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, state?.narracao, muted]);

  // Busca real do tour: na etapa "busca" o radar roda de verdade —
  // mostra o progresso ao vivo e a etapa seguinte exibe os resultados.
  useEffect(() => {
    if (phase !== "tour" || step?.chave !== "busca" || searchStarted.current) return;
    searchStarted.current = true;
    setSearch((s) => ({ ...s, status: "running" }));
    let stop = false;
    void (async () => {
      const res = await fetch("/api/search-jobs", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query: "barbearias em São Paulo",
          serviceSlug: "sites",
          requestRef: crypto.randomUUID(),
          regionCode: "BR",
        }),
      }).catch(() => null);
      const data = res ? await res.json().catch(() => null) : null;
      const jobId = data?.jobId as string | undefined;
      if (!jobId) { if (!stop) setSearch((s) => ({ ...s, status: "error" })); return; }
      let tries = 0;
      const poll = async () => {
        if (stop) return;
        const r = await fetch(`/api/search-jobs/${jobId}`, { cache: "no-store" }).catch(() => null);
        const j = r?.ok ? await r.json().catch(() => null) : null;
        const job = j?.job;
        if (!job) { if (tries++ < 40) window.setTimeout(poll, 3000); else if (!stop) setSearch((s) => ({ ...s, status: "error" })); return; }
        if (job.status === "done") {
          const list = (Array.isArray(job.result?.leads) ? job.result.leads
            : Array.isArray(job.result?.results) ? job.result.results : []) as TourSearch["results"];
          if (!stop) setSearch({ status: "done", etapa: "Concluída", progresso: 100, results: list.slice(0, 4) });
          return;
        }
        if (job.status === "error") { if (!stop) setSearch((s) => ({ ...s, status: "error" })); return; }
        if (!stop) setSearch((s) => ({ ...s, status: "running", etapa: job.etapa ?? s.etapa, progresso: job.progresso ?? s.progresso }));
        if (tries++ < 40) window.setTimeout(poll, 3000);
        else if (!stop) setSearch((s) => ({ ...s, status: "error" }));
      };
      void poll();
    })();
    return () => { stop = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, step?.chave]);

  // Etapa do tour: tick + narração (arquivo pré-gerado ou audio_url do
  // admin); avanço travado até terminar — e aí avança sozinho.
  useEffect(() => {
    if (phase !== "tour" || !step || !state) return;
    stopAudio();
    const idxAtStep = idx;
    const wantsAudio = !!(state.narracao && !muted);
    if (wantsAudio) stepTick();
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
        if (!url) { setNarrDone(true); return; }
        playUrl(url, (ended) => {
          setNarrDone(true);
          if (ended) window.setTimeout(() => {
            if (idxRef.current !== idxAtStep) return;
            if (idxAtStep >= steps.length - 1) void finish(); else setIdx(idxAtStep + 1);
          }, 750);
        });
      })();
    }
    void post({ acao: "etapa", etapa: idx });
    return () => { cancelAudio = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, idx]);

  useEffect(() => { if (muted) setNarrDone(true); }, [muted]);

  const finish = useCallback(async () => {
    await post({ acao: "concluir", etapa: idx });
    stopAudio();
    setPhase("finish");
    if (state?.narracao && !muted) {
      bellChime();
      const url = await fetchVoice("finish");
      if (url) playUrl(url);
    }
  }, [idx, stopAudio, state?.narracao, muted, playUrl, fetchVoice]);

  const abandon = useCallback(async () => {
    await post({ acao: "abandonar", etapa: idx });
    stopAudio();
    router.replace("/app");
  }, [idx, stopAudio, router]);

  // Salva a origem (marca onboarding_visto_em) e vai pro convite.
  async function saveOrigem() {
    if (busy) return;
    setBusy(true);
    const value = origem === "outro" ? (origemOutro.trim().slice(0, 80) || "outro") : origem;
    await fetch("/api/onboarding", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(value ? { origem: value } : {}),
    }).catch(() => null);
    setBusy(false);
    stopAudio();
    if (state?.narracao && !muted) {
      const url = await fetchVoice("obrigado");
      playUrl(url, () => setPhase("invite"));
      if (!url) setPhase("invite");
    } else setPhase("invite");
  }

  async function toggleMic() {
    if (recording) { recRef.current?.stop(); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream, { mimeType: MediaRecorder.isTypeSupported("audio/webm") ? "audio/webm" : "audio/mp4" });
      chunksRef.current = [];
      rec.ondataavailable = (e) => { if (e.data.size) chunksRef.current.push(e.data); };
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        setRecording(false);
        const blob = new Blob(chunksRef.current, { type: rec.mimeType });
        if (blob.size < 800) return;
        setTranscribing(true);
        const fd = new FormData();
        fd.append("audio", blob, "resposta.webm");
        const r = await fetch("/api/onboarding/escuta", { method: "POST", body: fd }).catch(() => null);
        const d = r?.ok ? await r.json().catch(() => ({})) : null;
        setTranscribing(false);
        if (d?.texto) {
          setOrigem("outro");
          setOrigemOutro(String(d.texto).slice(0, 80));
          toast("Entendi: " + String(d.texto).slice(0, 60));
        }
      };
      recRef.current = rec;
      rec.start();
      setRecording(true);
    } catch {
      setMicDenied(true);
      setOrigem("outro");
    }
  }

  const advanceBlocked = !!(state?.narracao && !muted && !narrDone)
    // Na etapa do radar, espera a busca de verdade terminar (ou falhar).
    || (phase === "tour" && step?.chave === "busca" && search.status === "running");

  // Teclado no tour.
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

  if (phase === "boot" || !state) {
    return <div className="onbf-shell"><div className="onbf-boot"><span className="onb-eq"><i /><i /><i /></span></div></div>;
  }

  const audioControls = (
    <div className="onb-audio-row">
      <button type="button" className="onb-icon-btn" onClick={() => { setMuted(!muted); if (!muted) stopAudio(); }}
        title={muted ? "Ativar narração" : "Silenciar narração"} aria-pressed={muted}>
        {muted || !state.narracao ? <VolumeX size={15} /> : <Volume2 size={15} />}
      </button>
      {audioOn && <span className="onb-eq" aria-hidden="true"><i /><i /><i /></span>}
    </div>
  );

  // ── Welcome ──
  if (phase === "welcome") {
    return (
      <div className="onbf-shell" role="dialog" aria-modal="true" aria-label="Boas-vindas ao SeekerAI">
        <span className="onb-invite-glow" aria-hidden="true" />
        <div className="onb-card onb-invite">
          <svg className="splash-mark" viewBox="0 0 64 64" fill="none" aria-hidden="true">
            <circle className="splash-ring" cx="27" cy="27" r="17" />
            <path className="splash-handle" d="M39.5 39.5 54 54" />
            <circle className="splash-dot" cx="27" cy="27" r="4.5" />
          </svg>
          <h1 className="onb-welcome-title">
            Seja bem-vindo ao <span className="gradient-text">SeekerAI</span>
            {nome ? <>, <em className="onb-name">{nome}</em></> : null}!
          </h1>
          <p className="onb-welcome-sub">Sua máquina de encontrar e conquistar clientes.</p>
          {audioControls}
          <button type="button" className="onb-btn-yes" disabled={advanceBlocked}
            onClick={() => { stopAudio(); setPhase("origem"); }}>
            Continuar <ChevronRight size={15} />
          </button>
        </div>
      </div>
    );
  }

  // ── Pergunta: por onde conheceu? ──
  if (phase === "origem") {
    return (
      <div className="onbf-shell" role="dialog" aria-modal="true" aria-label="Como você conheceu o SeekerAI">
        <span className="onb-invite-glow" aria-hidden="true" />
        <div className="onb-card onb-invite onbf-origem">
          <span className="eyebrow"><Sparkles size={12} /> ANTES DE COMEÇARMOS</span>
          <h2>{nome ? `${nome}, me` : "Me"} conta: por onde você conheceu a nossa plataforma?</h2>
          <p>Pode <strong>falar</strong> — segura o microfone e me diz — ou toca numa opção.</p>
          {audioControls}
          <div className="onbf-origem-grid">
            {ORIGENS.map(({ value, label, icon: Icon }) => (
              <button key={value} type="button" aria-pressed={origem === value}
                className={origem === value ? "on" : ""} onClick={() => setOrigem(value)}>
                <Icon size={17} /><span>{label}</span>
              </button>
            ))}
            <button type="button" aria-pressed={origem === "outro"}
              className={origem === "outro" ? "on" : ""} onClick={() => setOrigem("outro")}>
              <CircleEllipsis size={17} /><span>Outro</span>
            </button>
          </div>
          {origem === "outro" && (
            <input className="onbf-outro" value={origemOutro} maxLength={80} autoFocus
              placeholder="Escreve aqui ou fala no microfone…"
              onChange={(e) => setOrigemOutro(e.target.value)} />
          )}
          <div className="onb-invite-btns">
            <button type="button" className={`onbf-mic${recording ? " rec" : ""}`} disabled={transcribing}
              onClick={() => void toggleMic()}
              title={micDenied ? "Microfone bloqueado — escreve ou toca numa opção" : recording ? "Parar e transcrever" : "Falar a resposta"}>
              {transcribing ? <span className="onb-eq mini"><i /><i /><i /></span>
                : recording ? <Square size={14} /> : micDenied ? <MicOff size={15} /> : <Mic size={15} />}
              {transcribing ? "Transcrevendo…" : recording ? "Parar" : "Falar"}
            </button>
            <button type="button" className="onb-btn-yes" disabled={busy || !origem || (origem === "outro" && !origemOutro.trim())}
              onClick={() => void saveOrigem()}>
              Continuar <ChevronRight size={15} />
            </button>
          </div>
          <button type="button" className="onb-link" disabled={busy} onClick={() => { setOrigem(""); void saveOrigem(); }}>
            Prefiro não dizer
          </button>
        </div>
      </div>
    );
  }

  // ── Convite ──
  if (phase === "invite") {
    return (
      <div className="onbf-shell" role="dialog" aria-modal="true">
        <div className="onb-card onb-invite">
          <span className="onb-invite-glow" aria-hidden="true" />
          <span className="onb-invite-mark" aria-hidden="true">
            <svg viewBox="0 0 64 64" fill="none"><circle cx="27" cy="27" r="17" /><path d="M39.5 39.5 54 54" /><circle cx="27" cy="27" r="4.5" /></svg>
          </span>
          <span className="eyebrow"><Sparkles size={12} /> TOUR GUIADO</span>
          <h2>Quer conhecer tudo o que o SeekerAI pode fazer por você{nome ? `, ${nome}` : ""}?</h2>
          <p>Preparamos uma apresentação rápida pra mostrar como encontrar oportunidades, conquistar clientes e transformar negócios com nossas ferramentas.</p>
          {audioControls}
          {state.bonus > 0 && <div className="onb-bonus-chip">
            <span className="onb-bonus-icon" aria-hidden="true"><Zap size={17} /></span>
            <div><strong>+{state.bonus} créditos de boas-vindas</strong>
              <small>A primeira busca sai por nossa conta — comece já.</small></div>
          </div>}
          <div className="onb-invite-btns">
            <button type="button" className="onb-btn-yes" onClick={async () => {
              stopAudio();
              const r = await post({ acao: "iniciar" });
              if (r.creditos > 0) toast(`+${r.creditos} créditos de boas-vindas!`);
              setIdx(0);
              setPhase("tour");
            }}>
              <Sparkles size={15} /> Sim, quero conhecer
            </button>
            <button type="button" className="onb-btn-no" onClick={async () => { stopAudio(); await post({ acao: "recusar" }); router.replace("/app"); }}>
              Não, obrigado
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ── Final ──
  if (phase === "finish") {
    return (
      <div className="onbf-shell" role="dialog" aria-modal="true">
        <div className="onb-card onb-finish">
          <div className="onb-finish-glow" />
          <Sparkles size={26} className="onb-finish-ic" />
          <h2>Agora você já conhece o potencial do <span className="gradient-text">SeekerAI</span>.</h2>
          {state.narracao && audioControls}
          <p>E aí — agora você já tem a melhor ferramenta na sua mão. Vamos começar a fazer dinheiro?</p>
          <div className="onb-invite-btns">
            <button type="button" className="onb-btn-yes" onClick={() => { stopAudio(); router.push(plano ? `/app/planos?plano=${plano}` : "/app/planos"); router.refresh(); }}>
              Começar a usar <ChevronRight size={15} />
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ── Tour (etapas com demo embutido) ──
  return (
    <div className="onbf-shell onbf-tour" role="dialog" aria-modal="true" aria-label={step?.titulo}>
      <div className="onbf-stage">
        <DemoPanel chave={step?.chave ?? ""} search={search} />
      </div>
      <div className="onb-tip onbf-tip">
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
          {state.narracao && (
            <button type="button" className="onb-icon-btn" title={muted ? "Ativar narração" : "Desativar narração"}
              aria-pressed={muted}
              onClick={() => { setMuted(!muted); if (!muted) stopAudio(); }}>
              {muted ? <VolumeX size={13} /> : audioOn ? <Pause size={13} /> : <Volume2 size={13} />}
            </button>
          )}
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
    </div>
  );
}

// ── Demos visuais por etapa — exibem lead, Brand Kit e site de exemplo.
// Tudo não-interativo: pointer-events desligado, sem handlers.
// Na etapa "busca" o radar roda de verdade — progresso e resultados reais.
function DemoPanel({ chave, search }: { chave: string; search: TourSearch }) {
  if (chave === "busca") {
    return (
      <div className="onbd-panel onbd-form" aria-hidden="true">
        <h3>Defina sua próxima oportunidade</h3>
        <div className="onbd-fields">
          <label><span>O que você vende</span><b>Criação de sites</b></label>
          <label><span>Nicho</span><b>Barbearias</b></label>
          <label><span>Cidade</span><b>São Paulo, SP</b></label>
        </div>
        {search.status === "running" ? (
          <div className="onbd-progress">
            <span className="onbd-progress-label"><Search size={13} /> {search.etapa ?? "Varrendo estabelecimentos da região…"}</span>
            <span className="onbd-progress-bar"><i style={{ width: `${Math.max(8, search.progresso ?? 30)}%` }} /></span>
          </div>
        ) : search.status === "done" ? (
          <div className="onbd-progress done"><Check size={14} /> {search.results.length > 0 ? `${search.results.length} oportunidades encontradas` : "Busca concluída"}</div>
        ) : (
          <span className="onbd-btn"><Search size={14} /> Buscar</span>
        )}
      </div>
    );
  }
  if (chave === "oportunidades") {
    const real = search.status === "done" && search.results.length > 0;
    return (
      <div className="onbd-panel" aria-hidden="true">
        <div className="onbd-lead">
          <span className="crm-photo">{DEMO_LEAD.nome.slice(0, 1)}</span>
          <div><strong>{real ? search.results[0].nome : DEMO_LEAD.nome}</strong>
            <small>{real ? (search.results[0].categoria ?? DEMO_LEAD.categoria) : DEMO_LEAD.categoria} <Star size={11} />{(real ? search.results[0].avaliacao : DEMO_LEAD.avaliacao)?.toFixed(1)}</small></div>
          <span className="onbd-score">82</span>
        </div>
        {real && search.results.length > 1 && (
          <ul className="onbd-signals">
            {search.results.slice(1).map((r, i) => (
              <li key={i}><Globe size={12} /> {r.nome}{r.cidade ? ` · ${r.cidade}` : ""}</li>
            ))}
          </ul>
        )}
        {!real && (
          <ul className="onbd-signals">
            <li><Globe size={12} /> Sem site próprio</li>
            <li><Instagram size={12} /> Instagram parado há 3 meses</li>
            <li><Phone size={12} /> WhatsApp verificado</li>
          </ul>
        )}
        <span className="onbd-btn">Salvar lead</span>
      </div>
    );
  }
  if (chave === "pipeline") {
    return (
      <div className="onbd-panel onbd-lane" aria-hidden="true">
        <header className="onbd-lane-head"><i />Novo <b>1</b></header>
        <article className="crm-ticket" data-demo>
          <div className="crm-ticket-top">
            <span className="crm-photo">{DEMO_LEAD.nome.slice(0, 1)}</span>
            <div><strong className="crm-title">{DEMO_LEAD.nome}</strong>
              <small>{DEMO_LEAD.categoria} <span><Star size={11} />{DEMO_LEAD.avaliacao.toFixed(1)}</span></small></div>
          </div>
          <span className="crm-field"><MapPin /><span>{DEMO_LEAD.endereco}</span></span>
          <span className="crm-field"><Phone /><span>{DEMO_LEAD.telefone}</span><i>WhatsApp</i></span>
          <span className="crm-field"><Instagram /><span>{DEMO_LEAD.instagram}</span></span>
        </article>
      </div>
    );
  }
  // arsenal / fallback: Brand Kit + site + mensagem prontos no lead.
  return (
    <div className="onbd-panel" aria-hidden="true">
      <div className="onbd-lead">
        <span className="crm-photo">{DEMO_LEAD.nome.slice(0, 1)}</span>
        <div><strong>{DEMO_LEAD.nome}</strong>
          <small>{DEMO_LEAD.categoria} <Star size={11} />{DEMO_LEAD.avaliacao.toFixed(1)}</small></div>
      </div>
      <div className="onbd-assets">
        <span><Check size={12} /> Brand Kit aprovado</span>
        <span><Globe size={12} /> Site de demonstração</span>
        <span><MessageCircle size={12} /> Mensagem WhatsApp</span>
      </div>
      <div className="onbd-kit">
        <i style={{ background: "#6d4ff2" }} /><i style={{ background: "#22d3ee" }} /><i style={{ background: "#f4c779" }} />
        <b>Aa</b><span>Inter Tight · identidade do Estilo Norte</span>
      </div>
      <div className="onbd-msg">
        <small>Mensagem gerada pela IA</small>
        "Oi, vi a Barbearia Estilo Norte no Instagram — montei uma prévia de site que valoriza o trabalho de vocês. Posso te mostrar?"
      </div>
    </div>
  );
}
