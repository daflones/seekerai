// Transcrição em tempo real (ElevenLabs Scribe Realtime) direto do
// navegador: o microfone vira PCM 16 kHz e vai por WebSocket, com o token
// de uso único que o servidor emite (/api/onboarding/escuta/token). O
// texto parcial chega enquanto a pessoa fala; o "commit" chega quando ela
// faz uma pausa (VAD do próprio Scribe).

export type ScribeHandlers = {
  onOpen?: () => void;
  onPartial?: (text: string) => void;
  onCommit?: (text: string) => void;
  /** Nível de voz 0..1 (pra animar as ondas "estou ouvindo"). */
  onLevel?: (level: number) => void;
  onError?: (reason: string) => void;
  onClose?: () => void;
};

export type ScribeSession = { stop: () => void };

const TARGET_RATE = 16000;
const WS_URL = "wss://api.elevenlabs.io/v1/speech-to-text/realtime";

// Worklet inline: repassa os frames do microfone pro thread principal.
const WORKLET = `class P extends AudioWorkletProcessor{process(i){const c=i[0]&&i[0][0];if(c)this.port.postMessage(c.slice(0));return true}}registerProcessor("seeker-pcm",P);`;

function downsample(input: Float32Array, rate: number): Float32Array {
  if (rate === TARGET_RATE) return input;
  const ratio = rate / TARGET_RATE;
  const out = new Float32Array(Math.floor(input.length / ratio));
  for (let i = 0; i < out.length; i++) {
    // média simples da janela — antialias barato e suficiente pra voz
    const a = Math.floor(i * ratio), b = Math.min(input.length, Math.floor((i + 1) * ratio));
    let s = 0;
    for (let j = a; j < b; j++) s += input[j];
    out[i] = s / Math.max(1, b - a);
  }
  return out;
}

function toBase64Pcm(f: Float32Array): string {
  const buf = new ArrayBuffer(f.length * 2);
  const view = new DataView(buf);
  for (let i = 0; i < f.length; i++) {
    const s = Math.max(-1, Math.min(1, f[i]));
    view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  const bytes = new Uint8Array(buf);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

export async function startRealtimeScribe(
  stream: MediaStream,
  opts: { token: string; lang: string; keyterms?: string[] },
  h: ScribeHandlers,
): Promise<ScribeSession> {
  const params = new URLSearchParams({
    model_id: "scribe_v2_realtime",
    token: opts.token,
    audio_format: "pcm_16000",
    commit_strategy: "vad",
    vad_silence_threshold_secs: "1.1",
    language_code: opts.lang,
  });
  for (const k of opts.keyterms ?? []) params.append("keyterms", k);

  const ws = new WebSocket(`${WS_URL}?${params}`);
  const ctx = new AudioContext();
  let stopped = false;
  let node: AudioWorkletNode | null = null;
  let pending: Float32Array[] = [];
  let pendingLen = 0;
  const source = ctx.createMediaStreamSource(stream);

  const flush = () => {
    if (!pendingLen || ws.readyState !== WebSocket.OPEN) return;
    const merged = new Float32Array(pendingLen);
    let o = 0;
    for (const p of pending) { merged.set(p, o); o += p.length; }
    pending = []; pendingLen = 0;
    ws.send(JSON.stringify({
      message_type: "input_audio_chunk",
      audio_base_64: toBase64Pcm(merged),
      commit: false,
      sample_rate: TARGET_RATE,
    }));
  };

  const onFrame = (frame: Float32Array) => {
    let sum = 0;
    for (let i = 0; i < frame.length; i++) sum += frame[i] * frame[i];
    h.onLevel?.(Math.min(1, Math.sqrt(sum / frame.length) * 9));
    const d = downsample(frame, ctx.sampleRate);
    pending.push(d); pendingLen += d.length;
    if (pendingLen >= TARGET_RATE / 10) flush(); // ~100 ms por pacote
  };

  const stop = () => {
    if (stopped) return;
    stopped = true;
    try { node?.disconnect(); source.disconnect(); } catch { /* já desligado */ }
    void ctx.close().catch(() => {});
    try { if (ws.readyState <= WebSocket.OPEN) ws.close(); } catch { /* já fechado */ }
  };

  ws.onopen = () => h.onOpen?.();
  ws.onmessage = (ev) => {
    let m: { message_type?: string; text?: string; error?: string } | null = null;
    try { m = JSON.parse(String(ev.data)); } catch { return; }
    if (!m?.message_type) return;
    if (m.message_type === "partial_transcript") h.onPartial?.(m.text ?? "");
    else if (m.message_type === "committed_transcript") { if (m.text?.trim()) h.onCommit?.(m.text.trim()); }
    else if (m.message_type !== "session_started" && m.message_type !== "committed_transcript_with_timestamps"
      && (m.error || /error|exceeded|limit|throttled|rejected|unaccepted/.test(m.message_type))) {
      h.onError?.(m.error ?? m.message_type);
    }
  };
  ws.onerror = () => { if (!stopped) h.onError?.("socket"); };
  ws.onclose = () => { if (!stopped) { stop(); h.onClose?.(); } };

  try {
    const url = URL.createObjectURL(new Blob([WORKLET], { type: "application/javascript" }));
    await ctx.audioWorklet.addModule(url);
    URL.revokeObjectURL(url);
    node = new AudioWorkletNode(ctx, "seeker-pcm");
    node.port.onmessage = (e) => { if (!stopped) onFrame(e.data as Float32Array); };
    source.connect(node);
    // Saída muda: o worklet só roda se estiver ligado ao grafo.
    const mute = ctx.createGain(); mute.gain.value = 0;
    node.connect(mute).connect(ctx.destination);
  } catch {
    stop();
    throw new Error("worklet");
  }
  if (ctx.state === "suspended") await ctx.resume().catch(() => {});
  return { stop };
}
