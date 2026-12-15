"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, Maximize, Pause, Play, Volume2, VolumeX } from "lucide-react";

export type ReelPlayerLabels = { play: string; pause: string; mute: string; unmute: string; full: string };

function fmt(sec: number) {
  if (!Number.isFinite(sec)) return "0:00";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

// Mini player próprio em formato vertical (reel 9:16): capa com play,
// barra de progresso com seek por arraste, mute e tela cheia. Nenhum
// controle nativo — visual 100% nosso.
export function ReelPlayer({ src, poster, autoPlay = false, t }: { src: string; poster?: string; autoPlay?: boolean; t: ReelPlayerLabels }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const [started, setStarted] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(autoPlay);
  const [time, setTime] = useState(0);
  const [dur, setDur] = useState(0);
  const [waiting, setWaiting] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [hideUi, setHideUi] = useState(false);
  const idleRef = useRef<ReturnType<typeof setTimeout>>(null);

  const v = () => videoRef.current;

  const togglePlay = useCallback(() => {
    const el = v();
    if (!el) return;
    if (el.paused) { void el.play(); } else { el.pause(); }
  }, []);

  const toggleMute = useCallback(() => {
    const el = v();
    if (!el) return;
    el.muted = !el.muted;
    setMuted(el.muted);
  }, []);

  const fullscreen = useCallback(() => {
    const el = wrapRef.current;
    if (!el) return;
    if (document.fullscreenElement) { void document.exitFullscreen(); }
    else { void el.requestFullscreen().catch(() => undefined); }
  }, []);

  // Auto-esconde a UI enquanto toca — reaparece com qualquer movimento.
  const poke = useCallback(() => {
    setHideUi(false);
    if (idleRef.current) clearTimeout(idleRef.current);
    idleRef.current = setTimeout(() => setHideUi(true), 2600);
  }, []);

  const seekTo = useCallback((clientX: number) => {
    const bar = barRef.current, el = v();
    if (!bar || !el || !el.duration) return;
    const rect = bar.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    el.currentTime = ratio * el.duration;
    setTime(el.currentTime);
  }, []);

  useEffect(() => () => { if (idleRef.current) clearTimeout(idleRef.current); }, []);

  // Autoplay: só roda mutado (política dos navegadores). Se falhar, a
  // capa continua visível e um clique toca com som normalmente.
  useEffect(() => {
    if (!autoPlay) return;
    const el = videoRef.current;
    if (!el) return;
    el.muted = true;
    el.play().catch(() => undefined);
  }, [autoPlay]);

  useEffect(() => {
    if (!playing) { setHideUi(false); if (idleRef.current) clearTimeout(idleRef.current); }
    else poke();
  }, [playing, poke]);

  const pct = dur > 0 ? (time / dur) * 100 : 0;

  return <div ref={wrapRef}
    className={`reel-player${started ? " is-started" : ""}${playing && !dragging && hideUi ? " ui-hidden" : ""}`}
    onPointerMove={poke} onPointerDown={poke}>
    <video ref={videoRef} src={src} poster={poster} playsInline preload="auto"
      muted={autoPlay || undefined} autoPlay={autoPlay || undefined}
      onClick={() => { if (v()?.muted) { toggleMute(); void v()?.play(); } else { togglePlay(); } }}
      onLoadedMetadata={(e) => setDur(e.currentTarget.duration)}
      onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
      onPlay={() => { setStarted(true); setPlaying(true); setWaiting(false); }}
      onPause={() => setPlaying(false)}
      onEnded={() => setPlaying(false)}
      onWaiting={() => setWaiting(true)}
      onPlaying={() => setWaiting(false)} />

    {!started && <button type="button" className="reel-cover" aria-label={t.play}
      onClick={() => { const el = v(); if (el) { el.muted = false; setMuted(false); void el.play().catch(() => undefined); } }}>
      <span className="reel-cover-grid" aria-hidden="true" />
      <span className="reel-play-btn" aria-hidden="true"><Play size={30} fill="currentColor" /></span>
      <strong>{t.play}</strong>
    </button>}

    {started && waiting && <span className="reel-buffering" aria-hidden="true"><Loader2 size={30} className="spin" /></span>}

    {started && <div className="reel-controls">
      <button type="button" className="reel-btn" onClick={togglePlay} aria-label={playing ? t.pause : t.play}>
        {playing ? <Pause size={17} /> : <Play size={17} fill="currentColor" />}
      </button>
      <div ref={barRef} className="reel-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); setDragging(true); seekTo(e.clientX); }}
        onPointerMove={(e) => { if (dragging) seekTo(e.clientX); }}
        onPointerUp={() => setDragging(false)}
        onPointerCancel={() => setDragging(false)}>
        <span className="reel-bar-fill" style={{ width: `${pct}%` }} />
        <span className="reel-bar-knob" style={{ left: `${pct}%` }} />
      </div>
      <span className="reel-time">{fmt(time)}<i>/</i>{fmt(dur)}</span>
      <button type="button" className="reel-btn" onClick={toggleMute} aria-label={muted ? t.unmute : t.mute}>
        {muted ? <VolumeX size={17} /> : <Volume2 size={17} />}
      </button>
      <button type="button" className="reel-btn" onClick={fullscreen} aria-label={t.full}><Maximize size={16} /></button>
    </div>}
  </div>;
}
