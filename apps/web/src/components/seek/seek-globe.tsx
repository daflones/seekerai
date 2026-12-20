"use client";

// Globo do radar: planeta girando no fundo da busca, com o Brasil aceso
// (estados + cidades). Ao buscar, gira até a cidade escolhida, aproxima e
// liga o radar; cada estabelecimento confirmado vira um "ping" no lugar
// certo do mapa, com a foto dele. Dá pra arrastar o globo com o dedo/mouse. Desenhado em <canvas> com d3-geo (projeção ortográfica),
// geograficamente correto — os contornos vêm do Natural Earth / IBGE.

import { useEffect, useRef } from "react";
import { geoDistance, geoGraticule10, geoOrthographic, geoPath } from "d3-geo";
import type { Feature, FeatureCollection, Geometry, MultiLineString } from "geojson";

export type GlobePhase = "idle" | "focus" | "seeking" | "found";
export interface GlobePoint { lat: number; lng: number }
/** Estabelecimento no globo: posição + foto (Maps/Instagram) quando houver. */
export interface GlobePing extends GlobePoint { img?: string | null; exact?: boolean }

interface GeoData {
  countries: FeatureCollection<Geometry>;
  brazil: Feature<Geometry> | null;
  states: MultiLineString | null;
  outline: Feature<Geometry> | null;
}

let geoCache: Promise<GeoData> | null = null;
function loadGeo(): Promise<GeoData> {
  geoCache ??= Promise.all([
    import("topojson-client"),
    import("world-atlas/countries-110m.json"),
    import("@/lib/geo/br-states.topo.json"),
  ]).then(([topo, worldMod, statesMod]) => {
    /* eslint-disable @typescript-eslint/no-explicit-any -- topologias JSON sem tipos */
    const world = (worldMod as any).default ?? worldMod;
    const st = (statesMod as any).default ?? statesMod;
    const countries = topo.feature(world, world.objects.countries) as unknown as FeatureCollection<Geometry>;
    const brazil = countries.features.find((f) => String(f.id) === "076") ?? null;
    const stObj = st.objects[Object.keys(st.objects)[0]];
    const states = topo.mesh(st, stObj, (a: unknown, b: unknown) => a !== b) as MultiLineString;
    const outline = topo.merge(st, stObj.geometries) as unknown as Geometry;
    /* eslint-enable @typescript-eslint/no-explicit-any */
    return {
      countries: { ...countries, features: countries.features.filter((f) => String(f.id) !== "076") },
      brazil,
      states,
      outline: { type: "Feature" as const, properties: {}, geometry: outline },
    };
  }).catch((err: unknown) => { geoCache = null; throw err; });
  return geoCache!;
}

// Rotas "de rede" entre capitais — o tracejado que corre pelo oceano.
const ARCS: [GlobePoint, GlobePoint][] = [
  [{ lat: -23.55, lng: -46.63 }, { lat: -3.12, lng: -60.02 }],
  [{ lat: -22.9, lng: -43.2 }, { lat: -8.05, lng: -34.9 }],
  [{ lat: -30.03, lng: -51.23 }, { lat: -15.79, lng: -47.88 }],
  [{ lat: -12.97, lng: -38.5 }, { lat: 38.72, lng: -9.14 }],
  [{ lat: -3.73, lng: -38.52 }, { lat: 40.71, lng: -74.0 }],
];

const DEFAULT_CENTER: GlobePoint = { lat: -14, lng: -52 };

export function SeekGlobe({
  phase,
  focus,
  dots,
  pings,
  centerX = 0.6,
  wide = false,
  className,
}: {
  phase: GlobePhase;
  /** Cidade escolhida (ou a que o Seeker escolheu). */
  focus: GlobePoint | null;
  /** Cidades acesas no Brasil (capitais + polos). */
  dots: (GlobePoint & { big?: boolean })[];
  /** Estabelecimentos achados — aparecem como pings ao redor do foco. */
  pings: GlobePing[];
  /** Posição horizontal do centro do globo (0..1) — o painel fica à esquerda. */
  centerX?: number;
  /** Busca num país inteiro (Brasil todo, um país lá fora): aproxima menos
   * e cada estabelecimento aparece no lugar real dele. */
  wide?: boolean;
  className?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  // Props vão para refs: o loop de animação não reinicia a cada render.
  const live = useRef({ phase, focus, dots, pings, centerX, wide });
  live.current = { phase, focus, dots, pings, centerX, wide };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let geo: GeoData | null = null;
    let disposed = false;
    void loadGeo().then((g) => { if (!disposed) geo = g; }).catch(() => {});

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const projection = geoOrthographic().clipAngle(90).precision(0.6);
    const path = geoPath(projection, ctx);
    const graticule = geoGraticule10();

    // Estado da câmera (suavizado em direção ao alvo a cada frame).
    let lambda = 40;
    let phi = 14;
    let zoom = 1;
    let sweep = 0;
    const t0 = performance.now();
    let last = t0;
    let raf = 0;
    let visible = true;
    // Pings: quando cada um "nasceu" (animação de entrada) e o deslocamento
    // aleatório usado quando o lugar não tem coordenadas.
    const born = new Map<string, number>();
    // Fotos dos estabelecimentos (carregadas uma vez, desenhadas em círculo).
    const imgs = new Map<string, HTMLImageElement | null>();
    const photo = (src: string): HTMLImageElement | null => {
      if (imgs.has(src)) return imgs.get(src) ?? null;
      if (imgs.size > 200) return null;
      const im = new Image();
      im.decoding = "async";
      im.referrerPolicy = "no-referrer";
      imgs.set(src, null);
      im.onload = () => imgs.set(src, im);
      im.onerror = () => imgs.set(src, null);
      im.src = src;
      return null;
    };

    // Arrastar: gira o globo na mão; a câmera volta a seguir sozinha
    // alguns segundos depois de soltar.
    let drag: { id: number; x: number; y: number } | null = null;
    let handUntil = 0;
    const onDown = (e: PointerEvent) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
      handUntil = Infinity;
      canvas.setPointerCapture?.(e.pointerId);
      canvas.classList.add("is-dragging");
    };
    const onMove = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.id) return;
      const k = 0.28 / Math.max(1, zoom);
      lambda += (e.clientX - drag.x) * k;
      phi = Math.max(-80, Math.min(80, phi - (e.clientY - drag.y) * k));
      drag.x = e.clientX; drag.y = e.clientY;
    };
    const onUp = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.id) return;
      drag = null;
      handUntil = performance.now() + 4000;
      canvas.classList.remove("is-dragging");
    };
    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerup", onUp);
    canvas.addEventListener("pointercancel", onUp);

    // Sprite de brilho pré-renderizado: muito mais barato que shadowBlur.
    const glow = document.createElement("canvas");
    glow.width = glow.height = 64;
    const g2 = glow.getContext("2d")!;
    const rg = g2.createRadialGradient(32, 32, 0, 32, 32, 32);
    rg.addColorStop(0, "rgba(236,226,255,1)");
    rg.addColorStop(0.18, "rgba(196,167,255,.85)");
    rg.addColorStop(0.45, "rgba(150,103,255,.28)");
    rg.addColorStop(1, "rgba(150,103,255,0)");
    g2.fillStyle = rg;
    g2.fillRect(0, 0, 64, 64);

    let w = 0, h = 0, dpr = 1;
    function resize() {
      if (!canvas) return;
      const r = canvas.getBoundingClientRect();
      dpr = Math.min(2, window.devicePixelRatio || 1);
      w = Math.max(1, r.width);
      h = Math.max(1, r.height);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; });
    io.observe(canvas);

    const shortest = (from: number, to: number) => {
      let d = ((to - from) % 360 + 540) % 360 - 180;
      if (d < -180) d += 360;
      return d;
    };

    function frame(now: number) {
      raf = requestAnimationFrame(frame);
      if (!visible || document.hidden || !ctx) { last = now; return; }
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const { phase: ph, focus: fc, dots: ds, pings: ps, centerX: cx0, wide: wd } = live.current;
      const hand = now < handUntil;

      // ── câmera ──
      const target = fc ?? DEFAULT_CENTER;
      const locked = ph === "seeking" || ph === "found";
      if (hand) {
        // A pessoa está girando (ou acabou de girar): a câmera espera.
      } else if (ph === "idle" && !fc) {
        // Gira sozinho, mas sempre puxando o Brasil de volta pra frente.
        lambda += (reduce ? 0 : 7) * dt;
        phi += (14 - phi) * Math.min(1, dt * 0.8);
      } else {
        const k = Math.min(1, dt * (locked ? 1.6 : 2.4));
        lambda += shortest(lambda, -target.lng) * k;
        phi += (-target.lat - phi) * k;
      }
      const wantZoom = locked ? (wd ? 1.75 : 3.4) : fc ? 1.35 : 1;
      // Aproxima só depois de virar: o zoom espera a rotação quase acabar.
      const turned = Math.abs(shortest(lambda, -target.lng)) < 12;
      if (!locked || turned || reduce || hand) zoom += (wantZoom - zoom) * Math.min(1, dt * (locked ? 1.1 : 2));
      if (!locked) sweep = 0;
      else sweep += dt * 2.4;

      const base = Math.min(w * (w < 760 ? 0.42 : 0.3), h * 0.4);
      const r = base * zoom;
      const cx = w * (w < 760 ? 0.5 : cx0);
      const cy = h * 0.52;
      projection.rotate([lambda, phi, 0]).scale(r).translate([cx, cy]);
      const center: [number, number] = [-lambda, -phi];

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      // ── atmosfera ──
      const atm = ctx.createRadialGradient(cx, cy, r * 0.9, cx, cy, r * 1.32);
      atm.addColorStop(0, "rgba(150,103,255,.34)");
      atm.addColorStop(0.35, "rgba(123,63,242,.14)");
      atm.addColorStop(1, "rgba(123,63,242,0)");
      ctx.fillStyle = atm;
      ctx.beginPath(); ctx.arc(cx, cy, r * 1.32, 0, Math.PI * 2); ctx.fill();

      // ── oceano ──
      const sea = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.05, cx, cy, r);
      sea.addColorStop(0, "#3a2470");
      sea.addColorStop(0.55, "#1d1240");
      sea.addColorStop(1, "#0e0820");
      ctx.fillStyle = sea;
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();

      ctx.lineWidth = 0.6;
      ctx.strokeStyle = "rgba(196,167,255,.07)";
      ctx.beginPath(); path(graticule); ctx.stroke();

      if (geo) {
        // ── continentes ──
        ctx.beginPath(); path(geo.countries);
        ctx.fillStyle = "rgba(150,103,255,.16)"; ctx.fill();
        ctx.lineWidth = 0.5; ctx.strokeStyle = "rgba(196,167,255,.22)"; ctx.stroke();

        // ── Brasil aceso ──
        const br = geo.outline ?? geo.brazil;
        if (br) {
          ctx.save();
          ctx.shadowColor = "rgba(150,103,255,.9)";
          ctx.shadowBlur = 22;
          ctx.beginPath(); path(br);
          const land = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
          land.addColorStop(0, "rgba(176,140,255,.55)");
          land.addColorStop(1, "rgba(123,63,242,.42)");
          ctx.fillStyle = land; ctx.fill();
          ctx.restore();
          ctx.lineWidth = 1.1; ctx.strokeStyle = "rgba(226,214,255,.75)";
          ctx.beginPath(); path(br); ctx.stroke();
        }
        if (geo.states) {
          ctx.lineWidth = 0.55; ctx.strokeStyle = "rgba(236,226,255,.32)";
          ctx.beginPath(); path(geo.states); ctx.stroke();
        }

        // ── rotas tracejadas ──
        if (!locked) {
          ctx.save();
          ctx.setLineDash([2, 5]);
          ctx.lineDashOffset = -((now - t0) / 60);
          ctx.lineWidth = 1;
          ctx.strokeStyle = "rgba(196,167,255,.45)";
          for (const [a, b] of ARCS) {
            ctx.beginPath();
            path({ type: "LineString", coordinates: [[a.lng, a.lat], [b.lng, b.lat]] });
            ctx.stroke();
          }
          ctx.restore();
        }
      }

      // ── cidades ──
      const tt = (now - t0) / 1000;
      for (let i = 0; i < ds.length; i++) {
        const d = ds[i];
        if (geoDistance([d.lng, d.lat], center) > 1.5) continue;
        const p = projection([d.lng, d.lat]);
        if (!p) continue;
        const tw = 0.55 + 0.45 * Math.sin(tt * 1.7 + i * 1.37);
        const s = (d.big ? 15 : 8) * Math.min(1.6, 0.8 + zoom * 0.25) * (0.75 + tw * 0.25);
        ctx.globalAlpha = locked ? 0.35 + 0.25 * tw : 0.55 + 0.45 * tw;
        ctx.drawImage(glow, p[0] - s / 2, p[1] - s / 2, s, s);
      }
      ctx.globalAlpha = 1;

      // ── foco: marcador + radar ──
      if (fc && geoDistance([fc.lng, fc.lat], center) < 1.45) {
        const p = projection([fc.lng, fc.lat]);
        if (p) {
          const [px, py] = p;
          if (locked) {
            const R = Math.min(w, h) * 0.26;
            // varredura (setor que gira)
            ctx.save();
            ctx.translate(px, py);
            ctx.rotate(sweep);
            const sw = ctx.createLinearGradient(0, 0, R, 0);
            sw.addColorStop(0, "rgba(196,167,255,.0)");
            sw.addColorStop(1, "rgba(196,167,255,.22)");
            ctx.fillStyle = sw;
            ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, R, -0.9, 0); ctx.closePath(); ctx.fill();
            ctx.strokeStyle = "rgba(226,214,255,.7)"; ctx.lineWidth = 1.2;
            ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(R, 0); ctx.stroke();
            ctx.restore();
            // anéis
            ctx.lineWidth = 1;
            for (let k = 1; k <= 3; k++) {
              ctx.strokeStyle = `rgba(196,167,255,${0.28 - k * 0.06})`;
              ctx.beginPath(); ctx.arc(px, py, (R * k) / 3, 0, Math.PI * 2); ctx.stroke();
            }
            // onda que expande
            const wave = ((now - t0) / 1600) % 1;
            ctx.strokeStyle = `rgba(196,167,255,${0.5 * (1 - wave)})`;
            ctx.lineWidth = 2;
            ctx.beginPath(); ctx.arc(px, py, R * wave, 0, Math.PI * 2); ctx.stroke();
          } else {
            const pulse = ((now - t0) / 1400) % 1;
            ctx.strokeStyle = `rgba(226,214,255,${0.7 * (1 - pulse)})`;
            ctx.lineWidth = 1.5;
            ctx.beginPath(); ctx.arc(px, py, 6 + pulse * 26, 0, Math.PI * 2); ctx.stroke();
          }
          ctx.drawImage(glow, px - 18, py - 18, 36, 36);
          ctx.fillStyle = "#fff";
          ctx.beginPath(); ctx.arc(px, py, 3.2, 0, Math.PI * 2); ctx.fill();

        }
      }

      // ── pings dos estabelecimentos (com foto) ──
      if (locked && ps.length) {
        const fp = fc && geoDistance([fc.lng, fc.lat], center) < 1.45 ? projection([fc.lng, fc.lat]) : null;
        const R = Math.min(w, h) * 0.26;
        const n = ps.length;
        ps.forEach((pt, i) => {
          const key = `${pt.lat.toFixed(5)},${pt.lng.toFixed(5)},${i}`;
          if (!born.has(key)) born.set(key, now);
          const age = (now - born.get(key)!) / 1000;
          let q: [number, number] | null = null;
          if ((wd || pt.exact) && geoDistance([pt.lng, pt.lat], center) < 1.5) {
            // País inteiro: cada lugar no ponto real dele.
            const q0 = projection([pt.lng, pt.lat]);
            if (q0) q = [q0[0] + ((i * 7) % 5 - 2) * 2, q0[1] + ((i * 11) % 5 - 2) * 2];
          } else if (!wd && fp) {
            // Numa cidade os lugares caem todos no mesmo pixel — espalha
            // pelo radar mantendo a direção real.
            const q0 = projection([pt.lng, pt.lat]);
            const ang = q0 && Math.hypot(q0[0] - fp[0], q0[1] - fp[1]) > 0.5
              ? Math.atan2(q0[1] - fp[1], q0[0] - fp[0]) + ((i % 3) - 1) * 0.35
              : i * 2.39996;
            const rr = R * (0.22 + ((i * 0.618034) % 1) * 0.72);
            q = [fp[0] + Math.cos(ang) * rr, fp[1] + Math.sin(ang) * rr];
          }
          if (!q) return;
          const pop = Math.min(1, age / 0.45);
          const ease = 1 - Math.pow(1 - pop, 3);
          if (age < 1.6) {
            const ring = age / 1.6;
            ctx.strokeStyle = `rgba(105,232,204,${0.8 * (1 - ring)})`;
            ctx.lineWidth = 1.5;
            ctx.beginPath(); ctx.arc(q[0], q[1], 6 + ring * 26, 0, Math.PI * 2); ctx.stroke();
          }
          // Os mais recentes ganham a foto; os antigos viram ponto (leveza).
          const im = pt.img && i >= n - 28 ? photo(pt.img) : null;
          if (im) {
            const rad = 13 * ease;
            ctx.save();
            ctx.fillStyle = "rgba(14,8,32,.6)";
            ctx.beginPath(); ctx.arc(q[0], q[1] + 1.5, rad + 2.5, 0, Math.PI * 2); ctx.fill();
            ctx.beginPath(); ctx.arc(q[0], q[1], rad, 0, Math.PI * 2); ctx.clip();
            const side = Math.min(im.naturalWidth, im.naturalHeight) || 1;
            ctx.drawImage(im, (im.naturalWidth - side) / 2, (im.naturalHeight - side) / 2, side, side,
              q[0] - rad, q[1] - rad, rad * 2, rad * 2);
            ctx.restore();
            ctx.strokeStyle = "#69e8cc"; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.arc(q[0], q[1], rad, 0, Math.PI * 2); ctx.stroke();
          } else {
            ctx.fillStyle = "rgba(105,232,204,.25)";
            ctx.beginPath(); ctx.arc(q[0], q[1], 8 * ease, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = "#69e8cc";
            ctx.beginPath(); ctx.arc(q[0], q[1], 3.6 * ease, 0, Math.PI * 2); ctx.fill();
          }
        });
      }

      // ── brilho especular ──
      const spec = ctx.createRadialGradient(cx - r * 0.45, cy - r * 0.55, 0, cx - r * 0.45, cy - r * 0.55, r * 0.9);
      spec.addColorStop(0, "rgba(255,255,255,.08)");
      spec.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = spec;
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = "rgba(196,167,255,.35)";
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
    }
    raf = requestAnimationFrame(frame);
    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointercancel", onUp);
    };
  }, []);

  return <canvas ref={canvasRef} className={className} aria-hidden="true" />;
}
