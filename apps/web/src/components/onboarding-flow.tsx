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
import { ONB, onbLang, speakify, type OnbStrings } from "@/lib/onboarding-i18n";
import { landingPosts, landingPostSrc } from "@/lib/landing-posts";
import type { Lang } from "@/lib/i18n/shared";
import {
  ArrowUpRight, BookmarkPlus, BriefcaseBusiness, Building2, Check,
  ChevronDown, ChevronLeft, ChevronRight, CircleEllipsis, ExternalLink,
  Facebook, Globe, GripVertical, Images, Instagram, MapPin, MessageCircle,
  MessagesSquare, Mic, MicOff, Palette, Pause, Phone, Search, Share2,
  ShieldCheck, Sparkles, Star, Users, Volume2, VolumeX, Youtube, Zap,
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
    const t = s && lang !== "pt" ? L.steps[s.chave as keyof typeof L.steps] : undefined;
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

  // Origem: narração da pergunta com o nome — e quando ela acaba o
  // microfone já abre sozinho (a pessoa pode só falar, sem apertar
  // nada). Com a narração muda/desligada o mic abre direto, ~1s depois.
  useEffect(() => {
    if (phase !== "origem" || !state) return;
    let cancelled = false;
    micAutoRef.current = false;
    const autoMic = () => {
      if (cancelled || micAutoRef.current || recRef.current || micDenied) return;
      micAutoRef.current = true;
      void startMic();
    };
    if (!state.narracao || muted) {
      const t = window.setTimeout(autoMic, 1200);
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
      const done = (ended: boolean) => {
        setNarrDone(true);
        if (ended) window.setTimeout(() => {
          if (idxRef.current !== idxAtStep) return;
          if (idxAtStep >= steps.length - 1) void finish(); else setIdx(idxAtStep + 1);
        }, 750);
      };
      void (async () => {
        let url = step.audio_url;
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

  // Abre o microfone e grava até a pessoa parar de falar (VAD) — usado
  // tanto pelo botão quanto pelo auto-start ao fim da narração.
  async function startMic() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream, { mimeType: MediaRecorder.isTypeSupported("audio/webm") ? "audio/webm" : "audio/mp4" });
      chunksRef.current = [];
      rec.ondataavailable = (e) => { if (e.data.size) chunksRef.current.push(e.data); };
      // Detecção de voz: analisa o volume em tempo real — quando a
      // pessoa começa a falar e depois fica ~1.4s em silêncio, a
      // gravação corta sozinha e vai direto pra transcrição. Sem fala
      // por 12s ou passou de 25s → encerra também (nunca fica gravando
      // pra sempre). O nível alimenta as barras "estou ouvindo".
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
        stream.getTracks().forEach((t) => t.stop());
        setRecording(false);
        recRef.current = null;
        const blob = new Blob(chunksRef.current, { type: rec.mimeType });
        // Parada por clique/navegação — joga fora sem transcrever.
        if (recDiscardRef.current) { recDiscardRef.current = false; return; }
        if (blob.size < 800 || !heard) { toast(L.micEmpty); return; }
        setTranscribing(true);
        const fd = new FormData();
        fd.append("audio", blob, "resposta.webm");
        const r = await fetch(`/api/onboarding/escuta?lang=${lang}`, { method: "POST", body: fd }).catch(() => null);
        const d = r?.ok ? await r.json().catch(() => ({})) : null;
        setTranscribing(false);
        // "Não quero falar" / recusa → segue sem salvar origem.
        if (d?.origem === "skip") { void respondOrigem(""); return; }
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

  async function toggleMic() {
    // Qualquer uso manual conta como "mic já acionado" — o auto-start da
    // narração não reabre depois que a pessoa interagiu.
    micAutoRef.current = true;
    if (recording) { recRef.current?.stop(); return; }
    await startMic();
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
                : recording ? <span ref={micLvlRef} className="onbf-listen" aria-hidden="true"><i /><i /><i /><i /><i /></span>
                : micDenied ? <MicOff size={15} /> : <Mic size={15} />}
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
            <button type="button" className="onb-btn-no" onClick={async () => { stopAudio(); await post({ acao: "recusar" }); router.replace(exitTo); }}>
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

// ── Demos visuais por etapa — usam os MESMOS componentes visuais do app
// (seek-form, seek-card, crm-ticket…) pra o tour ser fiel ao produto real.
// Tudo não-interativo: pointer-events desligado, sem handlers.
// Na etapa "busca" o radar roda de verdade — progresso e resultados reais.

// Select falso com a cara do FancySelect fechado (o real é interativo).
function FakeSelect({ icon, value }: { icon: React.ReactNode; value: string }) {
  return (
    <span className="fancy-select"><span className="fancy-trigger">
      {icon}<span className="fancy-value">{value}</span>
      <ChevronDown size={13} className="fancy-chevron" />
    </span></span>
  );
}

function DemoPanel({ chave, search, L, lang }: { chave: string; search: TourSearch; L: OnbStrings; lang: string }) {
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
  // arsenal / fallback: Brand Kit + site + mensagem prontos no lead —
  // com os posts de exemplo girando sozinhos e o site rolando a página.
  return (
    <div className="onbd-panel" aria-hidden="true">
      <div className="crm-ticket-top onbd-ticket-top">
        <DemoPhoto />
        <div><strong className="crm-title">{DEMO_LEAD.nome}</strong>
          <small>{L.leadCat} <span><Star size={11} />{DEMO_LEAD.avaliacao.toFixed(1)}</span></small></div>
      </div>
      <div className="crm-assets onbd-assets">
        <a data-ready><Globe size={14} />{L.assSite} <b>1</b></a>
        <a data-ready><Images size={14} />{L.assPosts} <b>3</b></a>
        <a data-ready><Palette size={14} />{L.assKit} <Check size={13} /></a>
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
