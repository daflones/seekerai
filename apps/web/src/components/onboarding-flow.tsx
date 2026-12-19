"use client";

// Onboarding dedicado (/onboarding), redesenhado (dez/2026): palco em
// tela cheia com aurora animada, orbe de voz que reage à narração e ao
// microfone, textos que entram palavra por palavra e trilha de progresso.
// Fases: welcome narrado com o nome → pergunta "por onde conheceu" (o
// microfone é pedido assim que a pergunta aparece e a fala é transcrita
// AO VIVO pelo ElevenLabs Scribe Realtime) → convite com +créditos →
// tour de 4 etapas com demos (radar real, resultados, CRM arrastável e o
// arsenal: Brand Kit, posts, site PRONTO de verdade e mensagem) → final.
// Os áudios continuam iguais: arquivos fixos por etapa + falas com o nome.
import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { bellChime, stepTick } from "@/lib/notify-sound";
import { trackMeta } from "@/lib/meta";
import { ONB, onbLang, speakify, type OnbStrings } from "@/lib/onboarding-i18n";
import { ORIGEM_KEYTERMS, origemDaFala } from "@/lib/onboarding-origem";
import { startRealtimeScribe, type ScribeSession } from "@/lib/realtime-scribe";
import { landingPostSrc } from "@/lib/landing-posts";
import type { Lang } from "@/lib/i18n/shared";
import { UX, type UxStrings } from "./onboarding-ux";
import {
  ArrowUpRight, BookmarkPlus, BriefcaseBusiness, Building2, Check,
  ChevronDown, ChevronLeft, ChevronRight, CircleEllipsis, ExternalLink,
  Facebook, Globe, GripVertical, Images, Instagram, Loader2, MapPin, MessageCircle,
  MessagesSquare, Mic, MicOff, Palette, Phone, Radar, Search, Share2,
  ShieldCheck, Sparkles, Star, Users, Volume2, VolumeX, Wand2, Youtube, Zap,
} from "lucide-react";
import { toast } from "./toast-host";
import "./onboarding-x.css";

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
// Segundo cliente do board e resultados extras do radar — usados quando a
// busca de verdade do tour retorna poucos (ou nenhum) estabelecimento.
const DEMO_LEAD2 = {
  nome: "Navalha Barbearia", endereco: "Vila Madalena · São Paulo · SP",
  telefone: "+55 11 98765-4321", avaliacao: 4.6, instagram: "@navalhabarbearia",
};
const DEMO_RESULTS = [
  { nome: "Dom Capelli Barber", categoria: null, cidade: "Pinheiros · São Paulo", avaliacao: 4.7 },
  { nome: "Barba & Navalha Club", categoria: null, cidade: "Itaim Bibi · São Paulo", avaliacao: 4.5 },
  { nome: "Cortês Barber Co.", categoria: null, cidade: "Perdizes · São Paulo", avaliacao: 4.9 },
];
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
  // Escolheu plano pago na landing → qualquer saída do onboarding cai
  // na tela de pagamento desse plano (Pix ou cartão) em vez do painel.
  const exitTo = plano && plano !== "gratis" ? `/app/planos?plano=${plano}` : "/app";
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
  // Microfone ao vivo da etapa "origem": a permissão é pedida assim que a
  // pergunta aparece; a escuta começa quando a narração termina. O texto
  // parcial do ElevenLabs aparece enquanto a pessoa fala.
  const [micState, setMicState] = useState<"idle" | "asking" | "ready" | "listening" | "heard">("idle");
  const [liveText, setLiveText] = useState("");
  const streamRef = useRef<MediaStream | null>(null);
  const scribeRef = useRef<ScribeSession | null>(null);
  const tokenRef = useRef<Promise<string | null> | null>(null);
  const silenceRef = useRef<number | null>(null);
  const answeredRef = useRef(false);
  const narrBarRef = useRef<HTMLSpanElement>(null);
  const U = UX[lang];
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState<TourSearch>({ status: "idle", etapa: null, progresso: null, results: [] });
  const searchStarted = useRef(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  // finish() pode disparar por 3 caminhos ao mesmo tempo (timer de auto-
  // avanço + clique no Concluir + Enter) — o ref o torna idempotente e
  // também impede a narração de uma etapa começar depois do encerramento.
  const finishingRef = useRef(false);
  const recRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  // Mic da etapa "origem": abre sozinho quando a narração termina (uma
  // vez só). recDiscard marca paradas que devem jogar o áudio fora (a
  // pessoa já respondeu clicando). micLvlRef recebe o nível de voz ao
  // vivo pra animar as barras "estou ouvindo".
  const micAutoRef = useRef(false);
  const recDiscardRef = useRef(false);
  const micLvlRef = useRef<HTMLSpanElement>(null);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const idxRef = useRef(0);
  idxRef.current = idx;
  const steps = state?.steps ?? [];
  const step = steps[idx] ?? null;
  const nome = state?.nome || nomeProp;
  const primeiro = nome.trim().split(/\s+/)[0] ?? "";
  const stepText = (s: Step | null) => {
    const t = s && (lang !== "pt" || s.chave === "arsenal") ? L.steps[s.chave as keyof typeof L.steps] : undefined;
    return { titulo: t?.titulo ?? s?.titulo ?? "", corpo: t?.texto ?? s?.narracao_texto ?? s?.texto ?? "" };
  };

  const stopAudio = useCallback(() => {
    audioRef.current?.pause();
    audioRef.current = null;
    try { window.speechSynthesis?.cancel(); } catch { /* sem voz nativa */ }
    setAudioOn(false);
  }, []);

  // Voz de emergência: quando o servidor não consegue gerar o áudio
  // (quota da ElevenLabs, timeout), narra com a voz nativa do navegador
  // — o tour nunca fica mudo. Volta pro ElevenLabs sozinho no próximo
  // fetch bem-sucedido.
  const speakFallback = useCallback((texto: string, onDone?: (ended: boolean) => void) => {
    if (muted || typeof window === "undefined" || !window.speechSynthesis) { onDone?.(false); return; }
    const BCP47: Record<string, string> = { pt: "pt-BR", en: "en-US", es: "es-ES", fr: "fr-FR", de: "de-DE", it: "it-IT" };
    stopAudio();
    const u = new SpeechSynthesisUtterance(speakify(texto, lang as Parameters<typeof speakify>[1]));
    u.lang = BCP47[lang] ?? "pt-BR";
    u.rate = Math.min(2, Math.max(0.5, rate));
    u.onend = () => { setAudioOn(false); onDone?.(true); };
    u.onerror = () => { setAudioOn(false); onDone?.(false); };
    window.speechSynthesis.speak(u);
    setAudioOn(true);
  }, [muted, lang, rate, stopAudio]);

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
    narrBarRef.current?.style.setProperty("--p", "0");
    a.ontimeupdate = () => {
      if (a.duration > 0) narrBarRef.current?.style.setProperty("--p", (a.currentTime / a.duration).toFixed(3));
    };
    a.onended = () => { narrBarRef.current?.style.setProperty("--p", "1"); setAudioOn(false); onDone?.(true); };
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
      if (!d || !("enabled" in d) || d.enabled !== true) { router.replace(exitTo); return; }
      const s = d as State;
      setState(s);
      // replay=1 (teste): ignora progresso e recomeça do welcome sempre.
      if (!replay && s.progress?.status === "iniciado") { setIdx(Math.min(s.progress.etapa, s.steps.length - 1)); setPhase("tour"); }
      else if (!replay && s.progress?.status === "concluido") router.replace(exitTo);
      else setPhase("welcome");
    };
    const cached = replay ? null : (cacheGet(ck) as State | null);
    if (cached) apply(cached);
    else void fetch("/api/onboarding/tour", { cache: "no-store" })
      .then((r) => r.ok ? r.json() : null)
      .then((d) => { if (d?.enabled) cacheSet(ck, d); apply(d); })
      .catch(() => router.replace(exitTo));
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
      if (!url && state.welcomeAudio) playUrl(state.welcomeAudio, () => setNarrDone(true));
      else if (!url) speakFallback(L.narr.nome(primeiro), (ended) => {
        setNarrDone(true);
        if (ended) window.setTimeout(() => { if (!cancelled) setPhase("origem"); }, 900);
      });
      else playUrl(url, () => { setNarrDone(true); window.setTimeout(() => { if (!cancelled) setPhase("origem"); }, 900); });
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, state, muted]);

  // Origem: assim que a pergunta aparece, pede o microfone (o aviso do
  // navegador surge na hora) e já busca o token da transcrição ao vivo.
  // A narração da pergunta toca; quando termina, a escuta começa sozinha.
  // Com a narração desligada, escuta ~1s depois.
  useEffect(() => {
    if (phase !== "origem" || !state) return;
    let cancelled = false;
    micAutoRef.current = false;
    answeredRef.current = false;
    void prepareMic();
    const autoMic = () => {
      if (cancelled || micAutoRef.current || answeredRef.current) return;
      micAutoRef.current = true;
      void startListening();
    };
    if (!state.narracao || muted) {
      const t = window.setTimeout(autoMic, 1000);
      return () => { cancelled = true; window.clearTimeout(t); };
    }
    void (async () => {
      const url = await fetchVoiceTwice("t=origem");
      if (cancelled) return;
      if (url) playUrl(url, autoMic); else speakFallback(L.narr.origem(primeiro), autoMic);
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, state?.narracao, muted]);

  // Saiu da pergunta (ou da página): fecha escuta e libera o microfone.
  useEffect(() => {
    if (phase === "origem") return;
    stopListening(true);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
     
  }, [phase]);
  useEffect(() => () => {
    scribeRef.current?.stop();
    streamRef.current?.getTracks().forEach((t) => t.stop());
  }, []);

  // Invite: narração com o nome — "quer conhecer? não precisa se não quiser".
  useEffect(() => {
    if (phase !== "invite" || !state?.narracao || muted) return;
    let cancelled = false;
    void (async () => {
      const url = await fetchVoiceTwice("t=invite");
      if (cancelled) return;
      if (url) playUrl(url); else speakFallback(L.narr.invite(primeiro));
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
      const done = (ended: boolean) => {
        setNarrDone(true);
        if (ended) window.setTimeout(() => {
          if (idxRef.current !== idxAtStep) return;
          if (idxAtStep >= steps.length - 1) void finish(); else setIdx(idxAtStep + 1);
        }, 750);
      };
      void (async () => {
        // "arsenal" tem roteiro novo no código — ignora áudio antigo do admin.
        let url = step.chave === "arsenal" ? null : step.audio_url;
        if (!url) {
          url = await fetchVoiceTwice(`t=step&step=${encodeURIComponent(step.chave)}`);
          if (cancelAudio || idxRef.current !== idxAtStep || finishingRef.current || mutedRef.current) return;
        }
        if (!url) {
          // Sem áudio no servidor (quota/timeout) → voz nativa do navegador.
          const narrTexto = lang !== "pt"
            ? (L.steps[step.chave as keyof typeof L.steps]?.narracao ?? step.texto ?? "")
            : (step.narracao_texto ?? step.texto ?? "");
          speakFallback(narrTexto, done);
          return;
        }
        playUrl(url, done);
      })();
    }
    void post({ acao: "etapa", etapa: idx });
    return () => { cancelAudio = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, idx]);

  useEffect(() => { if (muted) setNarrDone(true); }, [muted]);

  const finish = useCallback(async () => {
    // Idempotente: timer de auto-avanço, clique no Concluir e Enter podem
    // disparar juntos — sem o guard a narração de encerramento reinicia
    // no meio (segundo playUrl pausa e toca de novo) e soa como "dois áudios".
    if (finishingRef.current) return;
    finishingRef.current = true;
    stopAudio();
    setPhase("finish");
    void post({ acao: "concluir", etapa: idx });
    if (state?.narracao && !muted) {
      bellChime();
      const url = await fetchVoiceTwice("t=finish");
      if (url) playUrl(url); else speakFallback(L.narr.finish);
    }
  }, [idx, stopAudio, state?.narracao, muted, playUrl, fetchVoiceTwice, speakFallback, L]);

  const abandon = useCallback(async () => {
    await post({ acao: "abandonar", etapa: idx });
    stopAudio();
    router.replace(exitTo);
  }, [idx, stopAudio, router, exitTo]);

  // Responde em voz ao que a pessoa disse, salva a origem e vai pro
  // convite. A resposta ("que legal que você veio pelo X!") é gerada
  // na hora se não existir — e fica cacheada pra próxima pessoa que
  // falar igual.
  async function respondOrigem(value: string) {
    answeredRef.current = true;
    stopListening(true);
    // Se o mic ainda estiver aberto (resposta por clique/"não quero
    // falar" durante a gravação), para e descarta sem transcrever.
    if (recRef.current) {
      recDiscardRef.current = true;
      try { if (recRef.current.state !== "inactive") recRef.current.stop(); } catch { /* já parado */ }
      recRef.current = null;
    }
    void fetch("/api/onboarding", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ origem: value || "nao_informado" }),
    }).catch(() => null);
    stopAudio();
    if (state?.narracao && !muted) {
      const url = await fetchVoiceTwice(`t=resposta&o=${encodeURIComponent(value || "nao_informado")}`);
      if (url) { playUrl(url, () => setPhase("invite")); return; }
      const o = value || "nao_informado";
      const texto = o in L.resp.origens ? L.resp.origens[o] : L.resp.outro(o);
      speakFallback(texto, () => setPhase("invite"));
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

  // Pede o microfone (aviso do navegador) e busca o token da transcrição
  // ao vivo em paralelo. Idempotente: chamado ao entrar na pergunta e de
  // novo pelo botão.
  async function prepareMic(): Promise<MediaStream | null> {
    if (!tokenRef.current) {
      tokenRef.current = fetch("/api/onboarding/escuta/token", { method: "POST" })
        .then((r) => (r.status === 200 ? r.json() : null))
        .then((d) => (typeof d?.token === "string" ? d.token : null))
        .catch(() => null);
    }
    if (streamRef.current?.active) return streamRef.current;
    if (!navigator.mediaDevices?.getUserMedia) { setMicDenied(true); return null; }
    setMicState("asking");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      streamRef.current = stream;
      setMicDenied(false);
      setMicState((m) => (m === "asking" ? "ready" : m));
      return stream;
    } catch {
      setMicDenied(true);
      setMicState("idle");
      return null;
    }
  }

  function stopListening(discard = false) {
    if (silenceRef.current) { window.clearTimeout(silenceRef.current); silenceRef.current = null; }
    scribeRef.current?.stop();
    scribeRef.current = null;
    if (recRef.current) {
      recDiscardRef.current = discard;
      try { if (recRef.current.state !== "inactive") recRef.current.stop(); } catch { /* já parado */ }
      recRef.current = null;
    }
    setRecording(false);
    setMicState((m) => (m === "listening" ? "ready" : m));
  }

  // Entendeu a fala: mostra o que ouviu, responde em voz e segue.
  function handleSpeech(texto: string, origemHint?: string | null) {
    if (answeredRef.current) return;
    const txt = texto.trim().slice(0, 80);
    if (!txt) return;
    const hint = origemHint === undefined ? origemDaFala(txt) : origemHint;
    if (hint === "skip") { void respondOrigem(""); return; }
    const o = hint && ORIGEM_VALUES.has(hint) ? hint : "outro";
    setOrigem(o);
    if (o === "outro") setOrigemOutro(txt);
    setLiveText(txt);
    setMicState("heard");
    void respondOrigem(o === "outro" ? txt : o);
  }

  // Escuta: tempo real (ElevenLabs Scribe Realtime) quando há token; sem
  // token ou se o WebSocket falhar, grava e transcreve em lote como antes.
  async function startListening() {
    if (answeredRef.current || scribeRef.current || recRef.current) return;
    const stream = await prepareMic();
    if (!stream || answeredRef.current) return;
    stopAudio();
    setLiveText("");
    const token = await (tokenRef.current ?? Promise.resolve(null));
    if (answeredRef.current) return;
    // Sem fala em 14s → para de ouvir (o botão reabre).
    const armSilence = (ms: number) => {
      if (silenceRef.current) window.clearTimeout(silenceRef.current);
      silenceRef.current = window.setTimeout(() => { stopListening(true); toast(L.micEmpty); }, ms);
    };
    if (token) {
      try {
        tokenRef.current = null; // token é de uso único
        let lastPartial = "";
        scribeRef.current = await startRealtimeScribe(stream, {
          token, lang, keyterms: ORIGEM_KEYTERMS,
        }, {
          onPartial: (t) => {
            lastPartial = t;
            setLiveText(t);
            if (t.trim()) armSilence(9000);
            // Reconheceu a plataforma no meio da frase → já responde.
            const hint = origemDaFala(t);
            if (hint && hint !== "skip" && t.trim().split(/\s+/).length >= 2) handleSpeech(t, hint);
          },
          onCommit: (t) => handleSpeech(t),
          onLevel: (lvl) => micLvlRef.current?.style.setProperty("--lvl", lvl.toFixed(2)),
          onError: () => {
            const had = lastPartial;
            stopListening(true);
            if (had.trim()) handleSpeech(had); else void startBatch(stream);
          },
        });
        setRecording(true);
        setMicState("listening");
        armSilence(14000);
        return;
      } catch { scribeRef.current = null; }
    }
    void startBatch(stream);
  }

  // Plano B: grava até a pessoa parar de falar (VAD local) e transcreve
  // em lote no /api/onboarding/escuta.
  async function startBatch(stream: MediaStream) {
    if (answeredRef.current || recRef.current) return;
    try {
      const rec = new MediaRecorder(stream, { mimeType: MediaRecorder.isTypeSupported("audio/webm") ? "audio/webm" : "audio/mp4" });
      chunksRef.current = [];
      rec.ondataavailable = (e) => { if (e.data.size) chunksRef.current.push(e.data); };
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
        micLvlRef.current?.style.setProperty("--lvl", String(Math.min(1, rms / 20).toFixed(2)));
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
        setRecording(false);
        recRef.current = null;
        setMicState((m) => (m === "listening" ? "ready" : m));
        const blob = new Blob(chunksRef.current, { type: rec.mimeType });
        if (recDiscardRef.current) { recDiscardRef.current = false; return; }
        if (blob.size < 800 || !heard) { toast(L.micEmpty); return; }
        setTranscribing(true);
        const fd = new FormData();
        fd.append("audio", blob, "resposta.webm");
        const r = await fetch(`/api/onboarding/escuta?lang=${lang}`, { method: "POST", body: fd }).catch(() => null);
        const d = r?.ok ? await r.json().catch(() => ({})) : null;
        setTranscribing(false);
        if (d?.texto) handleSpeech(String(d.texto), d.origem ?? null);
      };
      recRef.current = rec;
      rec.start();
      setRecording(true);
      setMicState("listening");
    } catch {
      setMicDenied(true);
      setOrigem("outro");
    }
  }

  async function toggleMic() {
    // Uso manual conta como "mic já acionado": o auto-start não reabre.
    micAutoRef.current = true;
    if (recording) {
      const wasLive = !!scribeRef.current;
      const heardSoFar = liveText;
      stopListening(false);
      if (wasLive && heardSoFar.trim()) handleSpeech(heardSoFar);
      return;
    }
    await startListening();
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

  const phaseIdx = phase === "welcome" ? 0 : phase === "origem" ? 1 : phase === "invite" ? 1 : phase === "tour" ? 2 : 3;
  const orbMode: OrbMode = recording ? "listening" : transcribing ? "thinking" : audioOn ? "speaking" : "idle";

  const audioControls = state ? (
    <div className="onx-audio">
      <button type="button" className="onx-icon" onClick={() => { setMuted(!muted); if (!muted) stopAudio(); }}
        title={muted ? "Ativar narração" : "Silenciar narração"} aria-pressed={muted}>
        {muted || !state.narracao ? <VolumeX size={15} /> : <Volume2 size={15} />}
      </button>
      <label className="onx-rate" title={L.speedTitle}>
        <input type="range" min={0.5} max={2} step={0.25} value={rate}
          aria-label={L.speedTitle}
          onChange={(e) => setRate(Math.min(2, Math.max(0.5, Number(e.target.value))))} />
        <span>{rate}×</span>
      </label>
    </div>
  ) : null;

  const shell = (body: ReactNode, opts: { label?: string; wide?: boolean } = {}) => (
    <div className={`onx${opts.wide ? " onx-wide" : ""}`} data-phase={phase} role="dialog" aria-modal="true" aria-label={opts.label}>
      <Backdrop />
      <header className="onx-top">
        <span className="onx-brand">
          <svg viewBox="0 0 64 64" fill="none" aria-hidden="true"><circle cx="27" cy="27" r="17" /><path d="M39.5 39.5 54 54" /><circle cx="27" cy="27" r="4.5" /></svg>
          SeekerAI
        </span>
        {phase !== "boot" && (
          <ol className="onx-rail" aria-label="Progresso">
            {U.rail.map((r, i) => (
              <li key={r} className={i < phaseIdx ? "done" : i === phaseIdx ? "on" : ""}>
                <i>{i < phaseIdx ? <Check size={11} /> : i + 1}</i><span>{r}</span>
              </li>
            ))}
          </ol>
        )}
        {audioControls}
      </header>
      <main className="onx-main" key={phase}>{body}</main>
    </div>
  );

  if (phase === "boot" || !state) {
    return shell(<div className="onx-boot"><VoiceOrb mode="thinking" /></div>);
  }

  // ── Welcome ──
  if (phase === "welcome") {
    return shell(
      <section className="onx-hero">
        <VoiceOrb mode={orbMode} />
        <span className="onx-eyebrow"><Sparkles size={12} /> {U.rail[0]}</span>
        <h1 className="onx-title">
          <Words text={`${L.welcomePre} SeekerAI${primeiro ? "," : "!"}`} />
          {primeiro ? <span className="onx-name"><Words text={`${primeiro}!`} delay={5} /></span> : null}
        </h1>
        <p className="onx-sub onx-rise" style={{ "--d": "0.9s" } as CSSProperties}>{L.welcomeSub}</p>
        <button type="button" className="onx-cta onx-rise" style={{ "--d": "1.1s" } as CSSProperties} disabled={advanceBlocked}
          onClick={() => { stopAudio(); setPhase("origem"); }}>
          {advanceBlocked ? <span className="onx-eq" aria-hidden="true"><i /><i /><i /></span> : null}
          {L.continueBtn} <ChevronRight size={16} />
        </button>
      </section>,
      { label: "Boas-vindas ao SeekerAI" },
    );
  }

  // ── Pergunta: por onde conheceu? ──
  if (phase === "origem") {
    const status = micDenied ? U.micBlocked
      : micState === "asking" ? U.micAsking
      : transcribing ? L.micTranscribing
      : micState === "heard" ? U.micHeard
      : recording ? U.micListening
      : audioOn ? U.micWaiting
      : U.micTapToTalk;
    return shell(
      <section className="onx-hero onx-origem">
        <span className="onx-eyebrow"><Sparkles size={12} /> {L.origemEyebrow}</span>
        <h2 className="onx-title sm"><Words text={L.origemTitle(primeiro)} /></h2>
        <p className="onx-sub onx-rise" style={{ "--d": "0.6s" } as CSSProperties}>{L.origemSub}</p>

        <div className={`onx-listen${recording ? " live" : ""}${micState === "heard" ? " heard" : ""}`}>
          <button type="button" className="onx-mic" onClick={() => void toggleMic()} disabled={transcribing}
            aria-pressed={recording} title={micDenied ? L.micDenied : recording ? L.micStop : L.micTalk}>
            <span ref={micLvlRef} className="onx-mic-core">
              {transcribing ? <Loader2 size={22} className="onx-spin" />
                : micDenied ? <MicOff size={22} /> : <Mic size={22} />}
            </span>
            <span className="onx-mic-ring" aria-hidden="true" /><span className="onx-mic-ring r2" aria-hidden="true" />
          </button>
          <div className="onx-live">
            <small className="onx-live-status">
              {recording && <span className="onx-wave" aria-hidden="true"><i /><i /><i /><i /><i /></span>}
              {status}
            </small>
            <p className={`onx-live-text${liveText ? "" : " empty"}`} aria-live="polite">
              {liveText || U.liveHint}{recording && <span className="onx-caret" aria-hidden="true" />}
            </p>
          </div>
        </div>

        <div className="onx-chips">
          {ORIGENS.map(({ value, icon: Icon }, i) => (
            <button key={value} type="button" aria-pressed={origem === value} style={{ "--i": i } as CSSProperties}
              className={origem === value ? "on" : ""} onClick={() => setOrigem(value)}>
              <Icon size={16} /><span>{L.origemLabels[value] ?? value}</span>
            </button>
          ))}
          <button type="button" aria-pressed={origem === "outro"} style={{ "--i": ORIGENS.length } as CSSProperties}
            className={origem === "outro" ? "on" : ""} onClick={() => setOrigem("outro")}>
            <CircleEllipsis size={16} /><span>{L.outroLabel}</span>
          </button>
        </div>
        {origem === "outro" && (
          <input className="onx-input" value={origemOutro} maxLength={80} autoFocus
            placeholder={L.outroPh} onChange={(e) => setOrigemOutro(e.target.value)} />
        )}
        <div className="onx-actions">
          <button type="button" className="onx-cta" disabled={busy || !origem || (origem === "outro" && !origemOutro.trim())}
            onClick={() => void saveOrigem()}>
            {L.continueBtn} <ChevronRight size={16} />
          </button>
          <button type="button" className="onx-ghost" disabled={busy} onClick={() => { setBusy(true); void respondOrigem(""); }}>
            {L.noSay}
          </button>
        </div>
      </section>,
      { label: "Como você conheceu o SeekerAI" },
    );
  }

  // ── Convite ──
  if (phase === "invite") {
    return shell(
      <section className="onx-hero">
        <VoiceOrb mode={orbMode} small />
        <span className="onx-eyebrow"><Sparkles size={12} /> {L.inviteEyebrow}</span>
        <h2 className="onx-title sm"><Words text={L.inviteTitle(primeiro)} /></h2>
        <p className="onx-sub onx-rise" style={{ "--d": "0.7s" } as CSSProperties}>{L.inviteSub}</p>
        {state.bonus > 0 && (
          <div className="onx-gift onx-rise" style={{ "--d": "0.9s" } as CSSProperties}>
            <span className="onx-gift-ic" aria-hidden="true"><Zap size={20} /></span>
            <div>
              <small>{U.creditsEyebrow}</small>
              <strong>+<CountUp to={state.bonus} /> {L.bonusTitle(state.bonus).replace(/^\+\d+\s*/, "")}</strong>
              <span>{L.bonusSub}</span>
            </div>
          </div>
        )}
        <div className="onx-actions onx-rise" style={{ "--d": "1.1s" } as CSSProperties}>
          <button type="button" className="onx-cta" onClick={async () => {
            stopAudio();
            const r = await post({ acao: "iniciar" });
            if (r.creditos > 0) toast(L.bonusTitle(r.creditos) + "!");
            setIdx(0);
            setPhase("tour");
          }}>
            <Sparkles size={15} /> {L.yesBtn}
          </button>
          <button type="button" className="onx-ghost" onClick={async () => { stopAudio(); await post({ acao: "recusar" }); router.replace(exitTo); }}>
            {L.noBtn}
          </button>
        </div>
      </section>,
    );
  }

  // ── Final ──
  if (phase === "finish") {
    return shell(
      <section className="onx-hero onx-finish">
        <Confetti />
        <VoiceOrb mode={orbMode} small />
        <span className="onx-eyebrow"><Check size={12} /> {U.finishEyebrow}</span>
        <h2 className="onx-title"><Words text={L.finishTitle} /></h2>
        <p className="onx-sub onx-rise" style={{ "--d": "0.7s" } as CSSProperties}>{L.finishSub}</p>
        <ul className="onx-done">
          {U.finishDone.map((d, i) => (
            <li key={d} style={{ "--i": i } as CSSProperties}><i><Check size={13} /></i>{d}</li>
          ))}
          {state.bonus > 0 && <li className="gift" style={{ "--i": 3 } as CSSProperties}><i><Zap size={13} /></i>{U.bonusReady(state.bonus)}</li>}
        </ul>
        <button type="button" className="onx-cta big onx-rise" style={{ "--d": "1.2s" } as CSSProperties}
          onClick={() => { stopAudio(); router.push(plano ? `/app/planos?plano=${plano}` : "/app/planos"); router.refresh(); }}>
          {L.finishCta} <ChevronRight size={17} />
        </button>
      </section>,
    );
  }

  // ── Tour (etapas com demo embutido) ──
  const st = stepText(step);
  const STEP_ICONS = [Radar, Sparkles, Users, Wand2];
  return shell(
    <section className="onx-tour">
      <div className="onx-stage" key={step?.chave}>
        <DemoPanel chave={step?.chave ?? ""} search={search} L={L} U={U} lang={lang} />
      </div>
      <aside className="onx-guide">
        <div className="onx-guide-head">
          <VoiceOrb mode={orbMode} tiny />
          <small>{U.stepOf(idx + 1, steps.length)}</small>
        </div>
        <h2 key={`t${idx}`}><Words text={st.titulo} /></h2>
        <p key={`p${idx}`} className="onx-rise" style={{ "--d": "0.35s" } as CSSProperties}>{st.corpo}</p>
        <span className={`onx-narr${audioOn ? " on" : ""}`} aria-hidden="true"><span ref={narrBarRef} /></span>
        <ol className="onx-steps">
          {steps.map((s, i) => {
            const Ic = STEP_ICONS[i % STEP_ICONS.length];
            return (
              <li key={s.id} className={i === idx ? "on" : i < idx ? "done" : ""}>
                <i>{i < idx ? <Check size={12} /> : <Ic size={12} />}</i>
                <span>{stepText(s).titulo}</span>
              </li>
            );
          })}
        </ol>
        <div className="onx-guide-btns">
          <button type="button" className="onx-ghost sm" onClick={() => void abandon()}>{L.skipTour}</button>
          <span className="onx-spacer" />
          {idx > 0 && <button type="button" className="onx-icon" aria-label={L.back} onClick={() => setIdx(idx - 1)}>
            <ChevronLeft size={16} />
          </button>}
          <button type="button" className="onx-cta sm" disabled={advanceBlocked}
            title={advanceBlocked ? L.listenHint : undefined}
            onClick={() => idx >= steps.length - 1 ? void finish() : setIdx(idx + 1)}>
            {advanceBlocked && <span className="onx-eq" aria-hidden="true"><i /><i /><i /></span>}
            {idx >= steps.length - 1 ? L.conclude : L.next} <ChevronRight size={15} />
          </button>
        </div>
      </aside>
    </section>,
    { label: st.titulo, wide: true },
  );
}

// ── Peças visuais ─────────────────────────────────────────────────────

type OrbMode = "idle" | "speaking" | "listening" | "thinking";

// Orbe da voz do Seeker: respira parado, pulsa com ondas quando narra,
// gira quando pensa. Puro CSS (data-mode).
function VoiceOrb({ mode, small, tiny }: { mode: OrbMode; small?: boolean; tiny?: boolean }) {
  return (
    <span className={`onx-orb${small ? " small" : ""}${tiny ? " tiny" : ""}`} data-mode={mode} aria-hidden="true">
      <span className="onx-orb-wave" /><span className="onx-orb-wave w2" /><span className="onx-orb-wave w3" />
      <span className="onx-orb-ring" />
      <span className="onx-orb-core" />
    </span>
  );
}

// Texto que entra palavra por palavra (desfoque → nítido), em cascata.
function Words({ text, delay = 0 }: { text: string; delay?: number }) {
  return (
    <>
      {text.split(/(\s+)/).map((w, i) => (/^\s+$/.test(w) ? w : (
        <span key={i} className="onx-w" style={{ "--i": i / 2 + delay } as CSSProperties}>{w}</span>
      )))}
    </>
  );
}

// Fundo vivo: aurora em movimento + grade com máscara + grão.
function Backdrop() {
  return (
    <div className="onx-bg" aria-hidden="true">
      <span className="onx-blob b1" /><span className="onx-blob b2" /><span className="onx-blob b3" />
      <span className="onx-grid" /><span className="onx-noise" />
    </div>
  );
}

function CountUp({ to, ms = 1100 }: { to: number; ms?: number }) {
  const [v, setV] = useState(0);
  useEffect(() => {
    const t0 = performance.now();
    let raf = 0;
    const tick = (t: number) => {
      const k = Math.min(1, (t - t0) / ms);
      setV(Math.round(to * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [to, ms]);
  return <>{v}</>;
}

// Chuva curta de confete no encerramento (CSS, sem lib).
function Confetti() {
  const pieces = Array.from({ length: 28 }, (_, i) => i);
  return (
    <div className="onx-confetti" aria-hidden="true">
      {pieces.map((i) => (
        <i key={i} style={{
          "--x": `${(i * 37) % 100}%`, "--r": `${(i * 53) % 360}deg`,
          "--d": `${(i % 7) * 0.12}s`, "--c": i % 3,
        } as CSSProperties} />
      ))}
    </div>
  );
}

// Select falso com a cara do FancySelect fechado (o real é interativo).
function FakeSelect({ icon, value }: { icon: React.ReactNode; value: string }) {
  return (
    <span className="fancy-select"><span className="fancy-trigger">
      {icon}<span className="fancy-value">{value}</span>
      <ChevronDown size={13} className="fancy-chevron" />
    </span></span>
  );
}

function DemoPanel({ chave, search, L, U, lang }: { chave: string; search: TourSearch; L: OnbStrings; U: UxStrings; lang: string }) {
  if (chave === "busca") {
    return (
      <div className="onbd-panel onbd-real" aria-hidden="true">
        <div className="workspace-v3"><div className="seek-console seek-console-v3">
          <div className="seek-form">
            <div className="seek-form-heading">
              <div><h2>{L.demoFormTitle}</h2></div>
              <span className="seek-data-label"><ShieldCheck size={14} />{L.publicData}</span>
            </div>
            <label className="seek-field"><span>{L.demoWhat}</span>
              <FakeSelect icon={<BriefcaseBusiness size={17} />} value={L.demoWhatVal} />
            </label>
            <label className="seek-field"><span>{L.demoNiche}</span>
              <FakeSelect icon={<Building2 size={17} />} value={L.demoNicheVal} />
            </label>
            <label className="seek-field seek-field-grow"><span>{L.demoCity}</span>
              <FakeSelect icon={<MapPin size={14} />} value={L.demoCityVal} />
            </label>
            <label className="seek-field seek-field-refine"><span>{L.demoRefine} <em>{L.demoRefineOpt}</em></span>
              <input readOnly tabIndex={-1} placeholder={L.demoRefinePh} />
            </label>
            <span className="button button-primary"><Search size={16} />{L.demoBtn}</span>
          </div>
          {search.status === "running" ? (
            <div className="seek-live">
              <div className="seek-live-head">
                <div className="seek-radar seek-radar-sm" aria-hidden="true"><span /><span /><span /><i /><b /><b /><b /></div>
                <div className="seek-live-head-txt">
                  <strong>{search.etapa ?? L.demoScanning}</strong>
                  <p>{L.demoScanning}</p>
                  <span>{Math.max(8, search.progresso ?? 30)}%</span>
                </div>
              </div>
              <span className="onbd-progress-bar"><i style={{ width: `${Math.max(8, search.progresso ?? 30)}%` }} /></span>
            </div>
          ) : search.status === "done" ? (
            <div className="onbd-progress done"><Check size={14} /> {search.results.length > 0 ? L.demoFound(search.results.length) : L.demoDone}</div>
          ) : null}
        </div></div>
      </div>
    );
  }
  if (chave === "oportunidades") {
    const real = search.status === "done" && search.results.length > 0;
    // Resultados reais primeiro; completa com exemplos pra grid nunca ficar vazia.
    const rest = [...(real ? search.results.slice(1, 4) : []), ...DEMO_RESULTS].slice(0, 3);
    return (
      <div className="onbd-panel onbd-real" aria-hidden="true">
        <div className="workspace-v3"><div className="seek-console seek-console-v3">
          <div className="seek-results-heading"><div>
            <h2>{L.resultsT}</h2>
            <p className="seek-meta">{real ? L.demoFound(search.results.length) : L.resultsMeta}</p>
          </div></div>
          <div className="seek-grid onbd-grid">
            <article className="seek-card">
              <div className="seek-cover">
                {real
                  ? <div className="seek-card-img seek-card-img-empty"><span className="seek-monogram">{search.results[0].nome.slice(0, 1)}</span></div>
                  : <div className="seek-card-img" style={demoPhotoStyle} role="img" />}
                <span className="seek-priority"><Sparkles size={12} />{L.prioHigh}</span>
              </div>
              <div className="seek-card-body">
                <div className="seek-card-top">
                  <h3>{real ? search.results[0].nome : DEMO_LEAD.nome}</h3>
                  <span className="seek-score"><Star size={12} />{(real ? search.results[0].avaliacao : DEMO_LEAD.avaliacao)?.toFixed(1)}</span>
                </div>
                <span className="seek-category">{real ? (search.results[0].categoria ?? L.leadCat) : L.leadCat}</span>
                <p className="seek-line"><MapPin size={12} /><span>{real ? (search.results[0].cidade ?? DEMO_LEAD.endereco) : DEMO_LEAD.endereco}</span></p>
                {!real && <a className="seek-line"><Phone size={12} /><span>{DEMO_LEAD.telefone}</span></a>}
                <div className="seek-badges">
                  <span className="seek-badge seek-badge-gap"><Globe size={11} />{L.sigNoSite}</span>
                  <span className="seek-badge seek-site-note"><Instagram size={11} />{L.sigIg}</span>
                  <span className="seek-badge seek-badge-ok"><MessageCircle size={11} />{L.sigWa}</span>
                </div>
                {!real && <a className="seek-ig">
                  <span className="seek-ig-head">
                    {/* eslint-disable-next-line @next/next/no-img-element -- asset local da landing */}
                    <img className="seek-ig-pic" src={DEMO_PHOTO} alt="" />
                    <span className="seek-ig-handle">{DEMO_LEAD.instagram}</span>
                    <ExternalLink className="seek-ig-ext" size={11} />
                  </span>
                  <span className="seek-ig-stats">
                    <span className="seek-ig-stat"><Users size={11} />2,4 mil {L.igFollow}</span>
                    <span className="seek-ig-stat">186 {L.igPostsLbl}</span>
                  </span>
                </a>}
                <div className="seek-card-actions">
                  <span className="button button-glass button-small"><BookmarkPlus size={14} />{L.saveLead}</span>
                  <span className="text-link">Maps<ExternalLink size={12} /></span>
                </div>
              </div>
            </article>
            {rest.map((r, i) => (
              <article key={i} className="seek-card onbd-mini">
                <div className="seek-cover"><div className="seek-card-img seek-card-img-empty"><span className="seek-monogram">{r.nome.slice(0, 1)}</span></div></div>
                <div className="seek-card-body">
                  <div className="seek-card-top"><h3>{r.nome}</h3>
                    {r.avaliacao != null && <span className="seek-score"><Star size={12} />{r.avaliacao.toFixed(1)}</span>}
                  </div>
                  <span className="seek-category">{r.categoria ?? L.leadCat}</span>
                  {r.cidade && <p className="seek-line"><MapPin size={12} /><span>{r.cidade}</span></p>}
                  <div className="seek-card-actions">
                    <span className="button button-glass button-small"><BookmarkPlus size={14} />{L.saveLead}</span>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div></div>
      </div>
    );
  }
  if (chave === "pipeline") return <DemoBoard L={L} results={search.results} />;
  // arsenal / fallback: a IA montando tudo em sequência, na frente da pessoa.
  return <ArsenalDemo L={L} U={U} lang={lang} />;
}

// Kanban de exemplo — mesma marcação do CRM real (crm-track/crm-lane/
// crm-ticket), com dois clientes e cards arrastáveis entre as colunas.
// O drag usa position:fixed (o transform antigo era cortado pelo
// overflow das colunas — o CRM real faz o mesmo via crm-ghost).
const LANE_VARS = ["violet-light", "info", "ok"] as const;

type BoardCard = {
  nome: string; cat: string; nota: number | null;
  endereco?: string; telefone?: string; instagram?: string;
  photo: boolean; assetsReady: boolean;
};

function DemoBoard({ L, results }: { L: OnbStrings; results: TourSearch["results"] }) {
  const lanes = [L.laneNew, L.laneContato, L.laneFechado];
  const second = results.length > 1
    ? { nome: results[1].nome, cat: results[1].categoria ?? L.leadCat, nota: results[1].avaliacao,
        endereco: results[1].cidade ?? undefined, photo: false, assetsReady: false }
    : { nome: DEMO_LEAD2.nome, cat: L.leadCat, nota: DEMO_LEAD2.avaliacao,
        endereco: DEMO_LEAD2.endereco, telefone: DEMO_LEAD2.telefone, instagram: DEMO_LEAD2.instagram,
        photo: false, assetsReady: false };
  const deck: BoardCard[] = [
    { nome: DEMO_LEAD.nome, cat: L.leadCat, nota: DEMO_LEAD.avaliacao,
      endereco: DEMO_LEAD.endereco, telefone: DEMO_LEAD.telefone, instagram: DEMO_LEAD.instagram,
      photo: true, assetsReady: true },
    second,
  ];
  const [laneOf, setLaneOf] = useState([0, 1]);
  const [drag, setDrag] = useState<{ i: number; x: number; y: number; w: number; ox: number; oy: number } | null>(null);
  const [over, setOver] = useState(-1);
  const boardRef = useRef<HTMLDivElement>(null);

  const laneAt = (x: number) => {
    const cols = boardRef.current?.querySelectorAll<HTMLElement>(".crm-lane");
    if (!cols) return -1;
    for (let i = 0; i < cols.length; i++) {
      const r = cols[i].getBoundingClientRect();
      if (x >= r.left - 6 && x <= r.right + 6) return i;
    }
    return -1;
  };

  const countIn = (li: number) => laneOf.filter((l, i) => l === li && drag?.i !== i).length;

  const renderCard = (c: BoardCard, i: number) => {
    const isDrag = drag?.i === i;
    return (
      <article key={i} className={`crm-ticket onbd-drag${isDrag ? " dragging" : ""}`}
        style={isDrag ? { position: "fixed", left: drag.x, top: drag.y, width: drag.w, zIndex: 70 } : undefined}
        onPointerDown={(e) => {
          if (e.button !== 0 && e.pointerType === "mouse") return;
          if ((e.target as HTMLElement).closest("select,button,a,input")) return;
          e.preventDefault();
          const el = e.currentTarget as HTMLElement;
          const r = el.getBoundingClientRect();
          el.setPointerCapture?.(e.pointerId);
          setDrag({ i, x: r.left, y: r.top, w: r.width, ox: e.clientX - r.left, oy: e.clientY - r.top });
        }}
        onPointerMove={(e) => {
          if (!drag || drag.i !== i) return;
          setDrag({ ...drag, x: e.clientX - drag.ox, y: e.clientY - drag.oy });
          setOver(laneAt(e.clientX));
        }}
        onPointerUp={(e) => {
          if (!drag || drag.i !== i) return;
          const j = laneAt(e.clientX);
          if (j >= 0) setLaneOf((ls) => ls.map((l, ci) => (ci === i ? j : l)));
          setDrag(null); setOver(-1);
        }}
        onPointerCancel={() => { setDrag(null); setOver(-1); }}>
        <div className="crm-ticket-top">
          {c.photo ? <DemoPhoto />
            : <span className="crm-photo onbd-photo onbd-photo-mono" aria-hidden="true">{c.nome.slice(0, 1)}</span>}
          <div><strong className="crm-title">{c.nome}</strong>
            <small>{c.cat} {c.nota != null && <span><Star size={11} />{c.nota.toFixed(1)}</span>}</small></div>
          <span aria-hidden="true" className="crm-grip"><GripVertical size={18} /></span>
        </div>
        {c.endereco && <span className="crm-field"><MapPin /><span>{c.endereco}</span></span>}
        {c.telefone && <span className="crm-field"><Phone /><span>{c.telefone}</span><i>WhatsApp</i></span>}
        {c.instagram && <span className="crm-field"><Instagram /><span>{c.instagram}</span><ArrowUpRight /></span>}
        <div className="crm-assets">
          <a data-ready={c.assetsReady || undefined}><Globe size={14} />{L.assSite} <b>{c.assetsReady ? 1 : 0}</b></a>
          <a data-ready={c.assetsReady || undefined}><Images size={14} />{L.assPosts} <b>{c.assetsReady ? 3 : 0}</b></a>
          <a data-ready={c.assetsReady || undefined}><Palette size={14} />{L.assKit} {c.assetsReady ? <Check size={13} /> : <b>0</b>}</a>
        </div>
        <footer>
          <label><select value={laneOf[i]} onChange={(e) => setLaneOf((ls) => ls.map((l, ci) => (ci === i ? Number(e.target.value) : l)))}
            aria-label={`${c.nome}: ${L.assMove}`}>
            {lanes.map((n, li) => <option key={n} value={li}>{n}</option>)}
          </select><ChevronDown size={13} /></label>
          <button type="button" tabIndex={-1}>{L.assDetails}<ArrowUpRight size={13} /></button>
        </footer>
      </article>
    );
  };

  return (
    <div className="onbd-panel onbd-real onbd-live">
      <div className="crm">
      <div className="crm-lane-tools">
        <div role="group" className="crm-shortcuts">
          {lanes.map((name, i) => (
            <button type="button" key={name} aria-pressed={countIn(i) > 0}
              onClick={() => boardRef.current?.querySelectorAll<HTMLElement>(".crm-lane")[i]?.scrollIntoView({ inline: "start", block: "nearest", behavior: "smooth" })}>
              <i style={{ background: `var(--${LANE_VARS[i]})` }} />{name} <b>{countIn(i)}</b>
            </button>
          ))}
        </div>
        <div className="crm-arrows">
          <button type="button" tabIndex={-1}><ChevronLeft size={16} /></button>
          <button type="button" tabIndex={-1}><ChevronRight size={16} /></button>
        </div>
      </div>
      <div className="crm-track onbd-track" ref={boardRef}>
        {lanes.map((name, li) => (
          <section key={name} className="crm-lane" data-over={over === li}
            style={{ "--stage": `var(--${LANE_VARS[li]})` } as CSSProperties}>
            <header><i /><h2>{name}</h2><b>{countIn(li)}</b></header>
            <div className="crm-stack">
              {deck.map((c, i) => (laneOf[i] === li && drag?.i !== i ? renderCard(c, i) : null))}
              {deck.map((c, i) => (laneOf[i] === li && drag?.i === i ? renderCard(c, i) : null))}
              {countIn(li) === 0 && <div className="crm-empty">{L.laneEmpty}</div>}
            </div>
          </section>
        ))}
      </div>
      <small className="crm-hint"><GripVertical size={14} />{L.dragHint}</small>
      </div>
    </div>
  );
}


// ── Arsenal: a IA montando tudo em sequência ───────────────────────────
// 1) Brand Kit (cores, fontes, marca) → 2) posts → 3) site sendo montado
// e entrando NO AR (o site de verdade, mesmo template dos gerados) →
// 4) mensagem de abordagem digitando sozinha.
const KIT_COLORS = ["#0f0d0b", "#1d1915", "#d19f68", "#e9c79b", "#f3ece1"];
const IMG = "/images/onboarding";

function ArsenalDemo({ L, U, lang }: { L: OnbStrings; U: UxStrings; lang: string }) {
  const [stage, setStage] = useState(0);
  useEffect(() => {
    const ts = [350, 1500, 2700, 3900, 7800].map((ms, i) => window.setTimeout(() => setStage(i + 1), ms));
    return () => ts.forEach((t) => window.clearTimeout(t));
  }, []);
  const l = (["pt", "en", "es", "fr", "de", "it"].includes(lang) ? lang : "pt") as Lang;
  return (
    <div className="onbd-panel onx-arsenal" data-stage={stage}>
      <div className="onx-ars-head">
        <DemoPhoto />
        <div><strong>{DEMO_LEAD.nome}</strong>
          <small>{L.leadCat} <span><Star size={11} />{DEMO_LEAD.avaliacao.toFixed(1)}</span></small></div>
        <div className="onx-ars-tabs">
          <span className={stage >= 1 ? "ok" : ""}><Palette size={13} />{L.assKit}{stage >= 1 ? <Check size={12} /> : <Loader2 size={12} className="onx-spin" />}</span>
          <span className={stage >= 2 ? "ok" : ""}><Images size={13} />{L.assPosts} <b>{stage >= 2 ? 3 : 0}</b></span>
          <span className={stage >= 4 ? "ok" : ""}><Globe size={13} />{L.assSite} <b>{stage >= 4 ? 1 : 0}</b></span>
        </div>
      </div>
      <div className="onx-ars-grid">
        <div className="onx-ars-side">
          <div className={`onx-kit${stage >= 1 ? " in" : ""}`}>
            <small><Palette size={12} /> {U.kitTitle}</small>
            <div className="onx-kit-row">
              <span className="onx-kit-logo">H</span>
              <div className="onx-kit-sw">{KIT_COLORS.map((c, i) => <i key={c} style={{ background: c, "--i": i } as CSSProperties} />)}</div>
            </div>
            <div className="onx-kit-type"><b>Aa</b><span>{U.kitFonts}</span></div>
          </div>
          <div className={`onx-posts${stage >= 2 ? " in" : ""}`}>
            <small><Images size={12} /> {U.postsTitle}</small>
            <div className="onx-posts-row">
              {/* eslint-disable-next-line @next/next/no-img-element -- asset local */}
              <img src={landingPostSrc(l, "post-horizonte-barbearia.webp")} alt="" style={{ "--i": 0 } as CSSProperties} />
              <span className="onx-post" style={{ "--i": 1, backgroundImage: `url(${IMG}/horizonte-corte.webp)` } as CSSProperties}>
                <b>{L.leadCat}</b><strong>Degradê</strong><em>R$ 55</em>
              </span>
              <span className="onx-post" style={{ "--i": 2, backgroundImage: `url(${IMG}/horizonte-barba.webp)` } as CSSProperties}>
                <b>Horizonte</b><strong>Barba</strong><em>{L.siteCta}</em>
              </span>
            </div>
          </div>
        </div>
        <ReadySite build={stage >= 3} live={stage >= 4} U={U} lang={lang} />
      </div>
      <div className={`onx-msg${stage >= 5 ? " in" : ""}`}>
        <small><MessageCircle size={12} /> {U.msgTyping}</small>
        <Typewriter text={L.msgText} run={stage >= 5} />
      </div>
    </div>
  );
}

// O site pronto: o iframe carrega escondido desde o começo; a "montagem"
// (barra + blocos surgindo) dura ~1.2s e aí o site real aparece e rola
// sozinho, seção por seção.
function ReadySite({ build, live, U, lang }: { build: boolean; live: boolean; U: UxStrings; lang: string }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [scale, setScale] = useState(0.4);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setScale(el.clientWidth / 1280));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    if (!live || !loaded) return;
    const win = frameRef.current?.contentWindow;
    if (!win) return;
    let y = 0;
    const t = window.setInterval(() => {
      try {
        const max = win.document.documentElement.scrollHeight - win.innerHeight;
        y = y >= max - 4 ? 0 : Math.min(max, y + win.innerHeight * 0.8);
        win.scrollTo({ top: y, behavior: "smooth" });
      } catch { /* outro domínio — não rola */ }
    }, 2300);
    return () => window.clearInterval(t);
  }, [live, loaded]);
  const src = `/onboarding/site-pronto${lang === "en" || lang === "es" ? `?lang=${lang}` : ""}`;
  return (
    <div className={`onx-site${build ? " build" : ""}${live && loaded ? " live" : ""}`}>
      <div className="onx-site-bar">
        <i /><i /><i />
        <span className="onx-site-url"><ShieldCheck size={11} />horizontebarbearia.seekerai.com.br</span>
        {live && loaded
          ? <span className="onx-site-live"><b />{U.siteLive} · {U.siteReadyIn(8)}</span>
          : build ? <span className="onx-site-building"><Loader2 size={11} className="onx-spin" />{U.siteBuilding}</span> : null}
      </div>
      <div className="onx-site-view" ref={boxRef}>
        <iframe ref={frameRef} src={src} title="Horizonte Barbearia" tabIndex={-1} loading="eager"
          onLoad={() => setLoaded(true)}
          style={{ width: 1280, height: `${100 / scale}%`, transform: `scale(${scale})` }} />
        <div className="onx-site-skel" aria-hidden="true">
          <span className="sk-nav" /><span className="sk-hero" /><span className="sk-row"><i /><i /><i /></span>
          <span className="onx-site-prog"><i /></span>
        </div>
      </div>
      {live && loaded && <span className="onx-site-badge"><Check size={12} />{U.siteNotDemo}</span>}
    </div>
  );
}

function Typewriter({ text, run }: { text: string; run: boolean }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!run) return;
    const t = window.setInterval(() => setN((v) => (v >= text.length ? v : v + 2)), 28);
    return () => window.clearInterval(t);
  }, [run, text]);
  return <p className="onx-type">{text.slice(0, n)}{run && n < text.length && <span className="onx-caret" />}</p>;
}
