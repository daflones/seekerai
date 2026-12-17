// Sino de notificação — duas notas (E6→G6) estilo sino, ~0.4s.
// WebAudio puro, sem arquivo de áudio. O contexto só inicia depois
// de um gesto do usuário (autoplay policy) — armBellAudio() prende
// o primeiro clique/tecla pra destravar o som.

let ctx: AudioContext | null = null;

export function armBellAudio(): void {
  if (typeof window === "undefined") return;
  const unlock = () => {
    try {
      ctx ??= new (window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
      if (ctx.state === "suspended") void ctx.resume();
    } catch { /* sem áudio */ }
  };
  window.addEventListener("pointerdown", unlock, { once: false });
  window.addEventListener("keydown", unlock, { once: false });
}

// Tick suave de transição — blip curto (A5→E6) ~0.18s, volume baixo.
// Toca na entrada de cada etapa do tour guiado.
export function stepTick(): void {
  try {
    ctx ??= new (window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    if (ctx.state === "suspended") { void ctx.resume(); }
    const t0 = ctx.currentTime + 0.01;
    const master = ctx.createGain();
    master.gain.value = 0.07;
    master.connect(ctx.destination);
    const notes: [number, number, number][] = [
      [880.0, 0, 0.14],    // A5
      [1318.5, 0.05, 0.2], // E6
    ];
    for (const [freq, delay, dur] of notes) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      g.gain.setValueAtTime(0, t0 + delay);
      g.gain.linearRampToValueAtTime(1, t0 + delay + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + delay + dur);
      osc.connect(g).connect(master);
      osc.start(t0 + delay);
      osc.stop(t0 + delay + dur + 0.05);
    }
  } catch { /* áudio indisponível */ }
}

export function bellChime(): void {
  try {
    ctx ??= new (window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    if (ctx.state === "suspended") { void ctx.resume(); }
    const t0 = ctx.currentTime + 0.02;
    const master = ctx.createGain();
    master.gain.value = 0.14;
    master.connect(ctx.destination);
    const notes: [number, number, number][] = [
      [1318.5, 0, 0.42],   // E6
      [1568.0, 0.09, 0.5], // G6
    ];
    for (const [freq, delay, dur] of notes) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      g.gain.setValueAtTime(0, t0 + delay);
      g.gain.linearRampToValueAtTime(1, t0 + delay + 0.012);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + delay + dur);
      osc.connect(g).connect(master);
      osc.start(t0 + delay);
      osc.stop(t0 + delay + dur + 0.05);
    }
  } catch { /* áudio indisponível */ }
}
