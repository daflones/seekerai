"use client";

// Onboarding dedicado /onboarding): welcome narrado com o nome,
// pergunta "por onde conheceu" (voz via microfone transcrita pelo
// ElevenLabs Scribe, ou sugestões clicáveis), convite narrado pro tour,
// 4 etapas com demos embutidos (lead, Brand Kit e site de exemplo —
// visuais, não interativos) e encerramento com cupom → /app/planos.
// Substitui o quiz antigo e o tour overlay: tudo numa página só,
// carregando por fases — sem travar a navegação.
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { useRouter } from "next/navigation";
import { bellChime, stepTick } from "@/lib/notify-sound";
import { trackMeta } from "@/lib/meta";
import { ONB, onbLang, type OnbStrings } from "@/lib/onboarding-i18n";
import { landingPosts, landingPostSrc } from "@/lib/landing-posts";
import type { Lang } from "@/lib/i18n/shared";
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

// Cache por sessão (sessionStorage): config/etapas e URLs assinadas
// das narrações não refetcham a cada entrada — alivia o servidor.
const cacheGet = (k: string) => { try { const v = sessionStorage.getItem(k); return v ? JSON.parse(v) : null; } catch { return null; } };
const cacheSet = (k: string, v: unknown) => { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch { /* modo privado */ } };

const ORIGENS = [
  { value: "instagram", icon: Instagram },
  { value: "tiktok", icon: Share2 },
  { value: "youtube", icon: Youtube },
  { value: "google", icon: Search },
  { value: "indicacao", icon: MessagesSquare },
  { value: "whatsapp", icon: MessageCircle },
  { value: "facebook", icon: Facebook },
];

// Lead de exemplo mostrado nas etapas do CRM/arsenal — a barbearia da
// landing, com a foto do Instagram (logo) dela. Só visual.
const DEMO_LEAD = {
  nome: "Horizonte Barbearia",
  endereco: "Pinheiros · São Paulo · SP",
  telefone: "+55 11 99876-5432", avaliacao: 4.8, instagram: "@horizontebarbearia",
  site: "horizontebarbearia.com.br",
};
const DEMO_PHOTO = "/images/landing/post-horizonte-barbearia.webp";
// A foto do Instagram como avatar — enquadra o rosto do post do Brand Kit.
const demoPhotoStyle: CSSProperties = {
  backgroundImage: `url(${DEMO_PHOTO})`, backgroundSize: "330%", backgroundPosition: "26% 12%",
};
const DemoPhoto = ({ big = false }: { big?: boolean }) => (
  <span className={`crm-photo onbd-photo${big ? " big" : ""}`} style={demoPhotoStyle} />
);

export function OnboardingFlow({ nome: nomeProp, plano, lang: langProp }: { nome: string; plano: string | null; lang?: string }) {
  const router = useRouter();
  const lang = onbLang(langProp);
  const L: OnbStrings = ONB[lang];
  const [phase, setPhase] = useState<Phase>("boot");
  const [state, setState] = useState<State | null>(null);
  const [idx, setIdx] = useState(0);
  const [muted, setMuted] = useState(false);
  const [rate, setRate] = useState(() => {
    try { const v = Number(sessionStorage.getItem("onb:rate")); return v >= 0.5 && v <= 2 ? v : 1; }
    catch { return 1; }
  });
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
  const stepText = (s: Step | null) => {
    const t = s && lang !== "pt" ? L.steps[s.chave as keyof typeof L.steps] : undefined;
    return { titulo: t?.titulo ?? s?.titulo ?? "", corpo: t?.texto ?? s?.narracao_texto ?? s?.texto ?? "" };
  };

  const stopAudio = useCallback(() => {
    audioRef.current?.pause();
    audioRef.current = null;
    setAudioOn(false);
  }, []);

  // Troca de velocidade no meio da narração — aplica no áudio em curso.
  useEffect(() => {
    if (audioRef.current) audioRef.current.playbackRate = rate;
    try { sessionStorage.setItem("onb:rate", String(rate)); } catch { /* storage indisponível */ }
  }, [rate]);

  const playUrl = useCallback((url: string | null, onDone?: (ended: boolean) => void) => {
    stopAudio();
    if (!url || muted) { onDone?.(false); return; }
    const a = new Audio(url);
    a.playbackRate = rate;
    a.onended = () => { setAudioOn(false); onDone?.(true); };
    a.onerror = () => { setAudioOn(false); onDone?.(false); };
    audioRef.current = a;
    void a.play().then(() => setAudioOn(true)).catch(() => { setAudioOn(false); onDone?.(false); });
  }, [muted, rate, stopAudio]);

  const fetchVoice = useCallback(async (q: string) => {
    // URLs assinadas valem 1h — reuso por 50min dentro da sessão.
    const vk = `onb:v:${q}:${lang}`;
    const hit = cacheGet(vk);
    if (hit?.u && Date.now() - hit.t < 50 * 60 * 1000) return hit.u as string;
    const r = await fetch(`/api/onboarding/voz?${q}&lang=${lang}`, { cache: "no-store" }).catch(() => null);
    const url = r?.ok ? ((await r.json().catch(() => ({})))?.audio ?? null) : null;
    if (url) cacheSet(vk, { u: url, t: Date.now() });
    return url;
  }, [lang]);

  // TTS pode falhar por timeout transitório — tenta uma segunda vez
  // antes de desistir da narração daquela fase.
  const fetchVoiceTwice = useCallback(async (q: string) => {
    const url = await fetchVoice(q);
    if (url) return url;
    await new Promise((r) => setTimeout(r, 900));
    return fetchVoice(q);
  }, [fetchVoice]);

  // Boot: config + etapas + progresso.
  useEffect(() => {
    let live = true;
    trackMeta("CompleteRegistration");
    trackMeta("StartTrial", { content_name: "free-plan" });
    const sp = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
    const replay = !!sp && (sp.has("replay") || sp.has("reset"));
    if (sp?.has("reset")) {
      // Reset de verdade (admin/teste): apaga caches de sessão do
      // onboarding pra simular uma primeira vez sem vestígios.
      try {
        const kill: string[] = [];
        for (let i = 0; i < sessionStorage.length; i++) {
          const k = sessionStorage.key(i);
          if (k?.startsWith("onb:")) kill.push(k);
        }
        kill.forEach((k) => sessionStorage.removeItem(k));
      } catch { /* storage indisponível */ }
    }
    const ck = `onb:cfg:${lang}`;
    const apply = (d: State | { enabled?: false } | null) => {
      if (!live) return;
      if (!d || !("enabled" in d) || d.enabled !== true) { router.replace("/app"); return; }
      const s = d as State;
      setState(s);
      // replay=1 (teste): ignora progresso e recomeça do welcome sempre.
      if (!replay && s.progress?.status === "iniciado") { setIdx(Math.min(s.progress.etapa, s.steps.length - 1)); setPhase("tour"); }
      else if (!replay && s.progress?.status === "concluido") router.replace("/app");
      else setPhase("welcome");
    };
    const cached = replay ? null : (cacheGet(ck) as State | null);
    if (cached) apply(cached);
    else void fetch("/api/onboarding/tour", { cache: "no-store" })
      .then((r) => r.ok ? r.json() : null)
      .then((d) => { if (d?.enabled) cacheSet(ck, d); apply(d); })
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
      const url = await fetchVoiceTwice("t=nome");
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
      const url = await fetchVoiceTwice("t=origem");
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
      const url = await fetchVoiceTwice("t=invite");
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
          query: "estúdios de tatuagem em São Paulo",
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
          const r = await fetch(`/api/onboarding/voz?t=step&step=${encodeURIComponent(step.chave)}&lang=${lang}`, { cache: "no-store" }).catch(() => null);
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
      const url = await fetchVoiceTwice("t=finish");
      if (url) playUrl(url);
    }
  }, [idx, stopAudio, state?.narracao, muted, playUrl, fetchVoice]);

  const abandon = useCallback(async () => {
    await post({ acao: "abandonar", etapa: idx });
    stopAudio();
    router.replace("/app");
  }, [idx, stopAudio, router]);

  // Responde em voz ao que a pessoa disse, salva a origem e vai pro
  // convite. A resposta ("que legal que você veio pelo X!") é gerada
  // na hora se não existir — e fica cacheada pra próxima pessoa que
  // falar igual.
  async function respondOrigem(value: string) {
    void fetch("/api/onboarding", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ origem: value || "nao_informado" }),
    }).catch(() => null);
    stopAudio();
    if (state?.narracao && !muted) {
      const url = await fetchVoiceTwice(`t=resposta&o=${encodeURIComponent(value || "nao_informado")}`);
      playUrl(url, () => setPhase("invite"));
    } else setPhase("invite");
  }

  // Salva a origem (marca onboarding_visto_em) e vai pro convite.
  async function saveOrigem() {
    if (busy) return;
    setBusy(true);
    const value = origem === "outro" ? (origemOutro.trim().slice(0, 80) || "outro") : origem;
    setBusy(false);
    void respondOrigem(value);
  }

  const ORIGEM_VALUES = new Set(ORIGENS.map((o) => o.value));

  async function toggleMic() {
    if (recording) { recRef.current?.stop(); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream, { mimeType: MediaRecorder.isTypeSupported("audio/webm") ? "audio/webm" : "audio/mp4" });
      chunksRef.current = [];
      rec.ondataavailable = (e) => { if (e.data.size) chunksRef.current.push(e.data); };
      // Detecção de voz: analisa o volume em tempo real — quando a
      // pessoa começa a falar e depois fica ~1.4s em silêncio, a
      // gravação corta sozinha e vai direto pra transcrição. Sem fala
      // por 12s ou passou de 25s → encerra também.
      const ctx = new AudioContext();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      ctx.createMediaStreamSource(stream).connect(analyser);
      const buf = new Uint8Array(analyser.fftSize);
      let heard = false, lastSpeech = 0;
      const t0 = Date.now();
      let raf = 0;
      const watch = () => {
        analyser.getByteTimeDomainData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i++) { const d = buf[i] - 128; sum += d * d; }
        const rms = Math.sqrt(sum / buf.length);
        const now = Date.now();
        if (rms > 9) { heard = true; lastSpeech = now; }
        if ((heard && now - lastSpeech > 1400) || now - t0 > 25000 || (!heard && now - t0 > 12000)) {
          if (rec.state !== "inactive") rec.stop();
          return;
        }
        raf = requestAnimationFrame(watch);
      };
      raf = requestAnimationFrame(watch);
      rec.onstop = async () => {
        cancelAnimationFrame(raf);
        void ctx.close().catch(() => {});
        stream.getTracks().forEach((t) => t.stop());
        setRecording(false);
        const blob = new Blob(chunksRef.current, { type: rec.mimeType });
        if (blob.size < 800 || !heard) return;
        setTranscribing(true);
        const fd = new FormData();
        fd.append("audio", blob, "resposta.webm");
        const r = await fetch(`/api/onboarding/escuta?lang=${lang}`, { method: "POST", body: fd }).catch(() => null);
        const d = r?.ok ? await r.json().catch(() => ({})) : null;
        setTranscribing(false);
        if (d?.texto) {
          const txt = String(d.texto).slice(0, 80);
          const o = ORIGEM_VALUES.has(d.origem) ? d.origem : "outro";
          setOrigem(o);
          if (o === "outro") setOrigemOutro(txt);
          toast(L.heardToast(txt.slice(0, 60)));
          // Entendeu → responde em voz, salva e segue pro convite.
          void respondOrigem(o === "outro" ? txt : o);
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
      <label className="onb-rate" title={L.speedTitle}>
        <input type="range" min={0.5} max={2} step={0.25} value={rate}
          aria-label={L.speedTitle}
          onChange={(e) => setRate(Math.min(2, Math.max(0.5, Number(e.target.value))))} />
        <span>{rate}×</span>
      </label>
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
            {L.welcomePre} <span className="gradient-text">SeekerAI</span>
            {nome ? <>, <em className="onb-name">{nome}</em></> : null}!
          </h1>
          <p className="onb-welcome-sub">{L.welcomeSub}</p>
          {audioControls}
          <button type="button" className="onb-btn-yes" disabled={advanceBlocked}
            onClick={() => { stopAudio(); setPhase("origem"); }}>
            {L.continueBtn} <ChevronRight size={15} />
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
          <span className="eyebrow"><Sparkles size={12} /> {L.origemEyebrow}</span>
          <h2>{L.origemTitle(nome)}</h2>
          <p>{L.origemSub}</p>
          {audioControls}
          <div className="onbf-origem-grid">
            {ORIGENS.map(({ value, icon: Icon }) => (
              <button key={value} type="button" aria-pressed={origem === value}
                className={origem === value ? "on" : ""} onClick={() => setOrigem(value)}>
                <Icon size={17} /><span>{L.origemLabels[value] ?? value}</span>
              </button>
            ))}
            <button type="button" aria-pressed={origem === "outro"}
              className={origem === "outro" ? "on" : ""} onClick={() => setOrigem("outro")}>
              <CircleEllipsis size={17} /><span>{L.outroLabel}</span>
            </button>
          </div>
          {origem === "outro" && (
            <input className="onbf-outro" value={origemOutro} maxLength={80} autoFocus
              placeholder={L.outroPh}
              onChange={(e) => setOrigemOutro(e.target.value)} />
          )}
          <div className="onb-invite-btns">
            <button type="button" className={`onbf-mic${recording ? " rec" : ""}`} disabled={transcribing}
              onClick={() => void toggleMic()}
              title={micDenied ? L.micDenied : recording ? L.micStop : L.micTalk}>
              {transcribing ? <span className="onb-eq mini"><i /><i /><i /></span>
                : recording ? <Square size={14} /> : micDenied ? <MicOff size={15} /> : <Mic size={15} />}
              {transcribing ? L.micTranscribing : recording ? L.micStop : L.micTalk}
            </button>
            <button type="button" className="onb-btn-yes" disabled={busy || !origem || (origem === "outro" && !origemOutro.trim())}
              onClick={() => void saveOrigem()}>
              {L.continueBtn} <ChevronRight size={15} />
            </button>
          </div>
          <button type="button" className="onb-link" disabled={busy} onClick={() => { setBusy(true); void respondOrigem(""); }}>
            {L.noSay}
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
          <span className="eyebrow"><Sparkles size={12} /> {L.inviteEyebrow}</span>
          <h2>{L.inviteTitle(nome)}</h2>
          <p>{L.inviteSub}</p>
          {audioControls}
          {state.bonus > 0 && <div className="onb-bonus-chip">
            <span className="onb-bonus-icon" aria-hidden="true"><Zap size={17} /></span>
            <div><strong>{L.bonusTitle(state.bonus)}</strong>
              <small>{L.bonusSub}</small></div>
          </div>}
          <div className="onb-invite-btns">
            <button type="button" className="onb-btn-yes" onClick={async () => {
              stopAudio();
              const r = await post({ acao: "iniciar" });
              if (r.creditos > 0) toast(L.bonusTitle(r.creditos) + "!");
              setIdx(0);
              setPhase("tour");
            }}>
              <Sparkles size={15} /> {L.yesBtn}
            </button>
            <button type="button" className="onb-btn-no" onClick={async () => { stopAudio(); await post({ acao: "recusar" }); router.replace("/app"); }}>
              {L.noBtn}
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
          <h2>{L.finishTitle}</h2>
          {state.narracao && audioControls}
          <p>{L.finishSub}</p>
          <div className="onb-invite-btns">
            <button type="button" className="onb-btn-yes" onClick={() => { stopAudio(); router.push(plano ? `/app/planos?plano=${plano}` : "/app/planos"); router.refresh(); }}>
              {L.finishCta} <ChevronRight size={15} />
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
        <DemoPanel chave={step?.chave ?? ""} search={search} L={L} lang={lang} />
      </div>
      <div className="onb-tip onbf-tip">
        <div className="onb-tip-top">
          <strong>{stepText(step).titulo}</strong>
          <span className="onb-tip-count">{idx + 1} / {steps.length}</span>
        </div>
        <p>{stepText(step).corpo}</p>
        <div className="onb-tip-dots">
          {steps.map((s, i) => <i key={s.id} className={i === idx ? "on" : i < idx ? "done" : ""} />)}
        </div>
        <div className="onb-tip-btns">
          <button type="button" className="onb-link" onClick={() => void abandon()}>{L.skipTour}</button>
          <span className="onb-tip-spacer" />
          {state.narracao && (
            <button type="button" className="onb-icon-btn" title={L.listenHint}
              aria-pressed={muted}
              onClick={() => { setMuted(!muted); if (!muted) stopAudio(); }}>
              {muted ? <VolumeX size={13} /> : audioOn ? <Pause size={13} /> : <Volume2 size={13} />}
            </button>
          )}
          {idx > 0 && <button type="button" className="button button-glass button-small" onClick={() => setIdx(idx - 1)}>
            <ChevronLeft size={14} /> {L.back}
          </button>}
          <button type="button" className="button button-primary button-small" disabled={advanceBlocked}
            title={advanceBlocked ? L.listenHint : undefined}
            onClick={() => idx >= steps.length - 1 ? void finish() : setIdx(idx + 1)}>
            {advanceBlocked && <span className="onb-eq mini" aria-hidden="true"><i /><i /><i /></span>}
            {idx >= steps.length - 1 ? L.conclude : L.next} <ChevronRight size={14} />
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Demos visuais por etapa — exibem lead, Brand Kit e site de exemplo.
// Tudo não-interativo: pointer-events desligado, sem handlers.
// Na etapa "busca" o radar roda de verdade — progresso e resultados reais.
function DemoPanel({ chave, search, L, lang }: { chave: string; search: TourSearch; L: OnbStrings; lang: string }) {
  if (chave === "busca") {
    return (
      <div className="onbd-panel onbd-form" aria-hidden="true">
        <h3>{L.demoFormTitle}</h3>
        <div className="onbd-fields">
          <label><span>{L.demoWhat}</span><b>{L.demoWhatVal}</b></label>
          <label><span>{L.demoNiche}</span><b>{L.demoNicheVal}</b></label>
          <label><span>{L.demoCity}</span><b>{L.demoCityVal}</b></label>
        </div>
        {search.status === "running" ? (
          <div className="onbd-progress">
            <span className="onbd-progress-label"><Search size={13} /> {search.etapa ?? L.demoScanning}</span>
            <span className="onbd-progress-bar"><i style={{ width: `${Math.max(8, search.progresso ?? 30)}%` }} /></span>
          </div>
        ) : search.status === "done" ? (
          <div className="onbd-progress done"><Check size={14} /> {search.results.length > 0 ? L.demoFound(search.results.length) : L.demoDone}</div>
        ) : (
          <span className="onbd-btn"><Search size={14} /> {L.demoBtn}</span>
        )}
      </div>
    );
  }
  if (chave === "oportunidades") {
    const real = search.status === "done" && search.results.length > 0;
    return (
      <div className="onbd-panel" aria-hidden="true">
        <div className="onbd-lead">
          <DemoPhoto big />
          <div><strong>{real ? search.results[0].nome : DEMO_LEAD.nome}</strong>
            <small>{real ? (search.results[0].categoria ?? L.leadCat) : L.leadCat} <Star size={11} />{(real ? search.results[0].avaliacao : DEMO_LEAD.avaliacao)?.toFixed(1)}</small></div>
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
            <li><Globe size={12} /> {L.sigNoSite}</li>
            <li><Instagram size={12} /> {L.sigIg}</li>
            <li><Phone size={12} /> {L.sigWa}</li>
          </ul>
        )}
        <span className="onbd-btn">{L.saveLead}</span>
      </div>
    );
  }
  if (chave === "pipeline") return <DemoBoard L={L} />;
  // arsenal / fallback: Brand Kit + site + mensagem prontos no lead —
  // com os posts de exemplo girando sozinhos e o site rolando a página.
  return (
    <div className="onbd-panel" aria-hidden="true">
      <div className="onbd-lead">
        <DemoPhoto big />
        <div><strong>{DEMO_LEAD.nome}</strong>
          <small>{L.leadCat} <Star size={11} />{DEMO_LEAD.avaliacao.toFixed(1)}</small></div>
      </div>
      <div className="onbd-assets">
        <span><Check size={12} /> {L.kitOk}</span>
        <span><Globe size={12} /> {L.siteDemo}</span>
        <span><MessageCircle size={12} /> {L.msgWa}</span>
      </div>
      <div className="onbd-duo">
        <DemoSite L={L} />
        <DemoPosts lang={lang} />
      </div>
      <div className="onbd-msg">
        <small>{L.msgLabel}</small>
        {L.msgText}
      </div>
    </div>
  );
}

// Kanban de exemplo — o card do lead pode ser arrastado entre as 3
// colunas do funil, igual ao board real (só que todo local, nada salva).
function DemoBoard({ L }: { L: OnbStrings }) {
  const [lane, setLane] = useState(0);
  const [pos, setPos] = useState<{ dx: number; dy: number } | null>(null);
  const [over, setOver] = useState(-1);
  const boardRef = useRef<HTMLDivElement>(null);
  const grab = useRef<{ x: number; y: number } | null>(null);
  const lanes = [L.laneNew, L.laneContato, L.laneFechado];

  const laneAt = (x: number) => {
    const cols = boardRef.current?.querySelectorAll<HTMLElement>(".onbd-lane-col");
    if (!cols) return -1;
    for (let i = 0; i < cols.length; i++) {
      const r = cols[i].getBoundingClientRect();
      if (x >= r.left - 6 && x <= r.right + 6) return i;
    }
    return -1;
  };

  const card = (
    <article className={`crm-ticket onbd-drag${pos ? " dragging" : ""}`}
      style={pos ? { transform: `translate(${pos.dx}px, ${pos.dy}px)` } : undefined}
      onPointerDown={(e) => {
        e.preventDefault();
        (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
        grab.current = { x: e.clientX, y: e.clientY };
        setPos({ dx: 0, dy: 0 });
      }}
      onPointerMove={(e) => {
        if (!grab.current) return;
        setPos({ dx: e.clientX - grab.current.x, dy: e.clientY - grab.current.y });
        setOver(laneAt(e.clientX));
      }}
      onPointerUp={(e) => {
        const j = laneAt(e.clientX);
        if (j >= 0) setLane(j);
        grab.current = null; setPos(null); setOver(-1);
      }}
      onPointerCancel={() => { grab.current = null; setPos(null); setOver(-1); }}>
      <div className="crm-ticket-top">
        <DemoPhoto />
        <div><strong className="crm-title">{DEMO_LEAD.nome}</strong>
          <small>{L.leadCat} <span><Star size={11} />{DEMO_LEAD.avaliacao.toFixed(1)}</span></small></div>
      </div>
      <span className="crm-field"><MapPin /><span>{DEMO_LEAD.endereco}</span></span>
      <span className="crm-field"><Phone /><span>{DEMO_LEAD.telefone}</span><i>WhatsApp</i></span>
      <span className="crm-field"><Instagram /><span>{DEMO_LEAD.instagram}</span></span>
    </article>
  );

  return (
    <div className="onbd-panel onbd-live">
      <div className="onbd-board" ref={boardRef}>
        {lanes.map((name, i) => (
          <section key={name} className={`onbd-lane-col${over === i ? " over" : ""}`}>
            <header className="onbd-lane-head"><i />{name}<b>{i === lane ? 1 : 0}</b></header>
            {i === lane ? card : <span className="onbd-lane-slot" />}
          </section>
        ))}
      </div>
    </div>
  );
}

// Site de demonstração rolando sozinho — a cada ~2.2s desce uma seção
// inteira com scroll suave; no fim volta pro topo e recomeça.
function DemoSite({ L }: { L: OnbStrings }) {
  const viewRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const secs = Array.from(view.querySelectorAll<HTMLElement>(".onbd-site-sec"));
    let i = 0;
    const t = window.setInterval(() => {
      i = (i + 1) % (secs.length + 1);
      const top = i === secs.length ? 0 : secs[i].offsetTop - view.offsetTop;
      view.scrollTo({ top, behavior: "smooth" });
    }, 2200);
    return () => window.clearInterval(t);
  }, []);
  return (
    <div className="onbd-site">
      <div className="onbd-site-bar"><i /><i /><i /><span>{DEMO_LEAD.site}</span></div>
      <div className="onbd-site-view" ref={viewRef}>
        <div className="onbd-site-sec hero">
          <b>HORIZONTE</b><strong>{L.leadCat}</strong><span>{L.siteCta}</span>
        </div>
        <div className="onbd-site-sec grid3"><i /><i /><i /></div>
        <div className="onbd-site-sec txt"><b>{L.siteServ}</b><i /><i /><i /></div>
        <div className="onbd-site-sec band"><b>{L.siteBand}</b></div>
        <div className="onbd-site-sec foot"><i /><i /></div>
      </div>
    </div>
  );
}

// Posts de exemplo dos Brand Kits — giram sozinhos de 2.4s em 2.4s.
function DemoPosts({ lang }: { lang: string }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    const t = window.setInterval(() => setI((v) => (v + 1) % landingPosts.length), 2400);
    return () => window.clearInterval(t);
  }, []);
  const l = (["pt", "en", "es", "fr", "de", "it"].includes(lang) ? lang : "pt") as Lang;
  return (
    <div className="onbd-posts">
      {landingPosts.map((p, j) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={p.file} src={landingPostSrc(l, p.file)} alt={p.name}
          className={j === i ? "on" : ""} loading="lazy" decoding="async" />
      ))}
      <b>{landingPosts[i].name}</b>
    </div>
  );
}
