"use client";

// Mapa dos resultados (estilo Maps): ruas de verdade, radar pulsando no
// centro da busca e um pino por estabelecimento. Clicar no pino destaca o
// card na lista; clicar no card voa até o pino. Leaflet + tiles CARTO
// (com chave) ou OpenStreetMap — carregado só quando os resultados aparecem.

import { useEffect, useRef } from "react";
import type { Map as LMap, Marker } from "leaflet";
import "leaflet/dist/leaflet.css";
import { placeImageSrc, type PlaceResult } from "@/lib/app-client";
import type { GlobePoint } from "./seek-globe";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const OSM_ATTR = "&copy; <a href=\"https://www.openstreetmap.org/copyright\">OpenStreetMap</a>";

// Testa a chave CARTO uma vez por sessão: o mesmo tile com e sem a chave.
// Se vierem iguais, a chave não foi aceita (os dois são a marca d'água).
const keyChecks = new Map<string, Promise<boolean>>();
function cartoKeyWorks(key: string): Promise<boolean> {
  const hit = keyChecks.get(key);
  if (hit) return hit;
  const tile = "https://a.basemaps.cartocdn.com/rastertiles/voyager/3/2/4.png";
  const grab = async (url: string) => {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 3500);
    try {
      const r = await fetch(url, { signal: ctl.signal, mode: "cors", cache: "force-cache" });
      if (!r.ok) return null;
      return new Uint8Array(await r.arrayBuffer());
    } catch { return null; } finally { clearTimeout(timer); }
  };
  const p = (async () => {
    try {
      const memo = sessionStorage.getItem(`seek_carto_${key.slice(-12)}`);
      if (memo) return memo === "1";
    } catch { /* sem storage */ }
    const [withKey, without] = await Promise.all([grab(`${tile}?key=${encodeURIComponent(key)}`), grab(tile)]);
    let ok = false;
    if (withKey && without) {
      ok = withKey.length !== without.length || withKey.some((b, i) => b !== without[i]);
    }
    try { sessionStorage.setItem(`seek_carto_${key.slice(-12)}`, ok ? "1" : "0"); } catch { /* quota */ }
    return ok;
  })();
  keyChecks.set(key, p);
  return p;
}

export function SeekMap({
  places,
  center,
  activeIndex,
  onPick,
  dark,
  tileKey,
}: {
  places: PlaceResult[];
  center: GlobePoint | null;
  activeIndex: number | null;
  onPick: (index: number) => void;
  dark: boolean;
  /** Chave dos mapas CARTO; sem ela o mapa usa OpenStreetMap. */
  tileKey?: string | null;
}) {
  const boxRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<LMap | null>(null);
  const markersRef = useRef<Map<number, Marker>>(new Map());
  const pickRef = useRef(onPick);
  pickRef.current = onPick;

  useEffect(() => {
    let disposed = false;
    let map: LMap | null = null;
    const markers = markersRef.current;
    void import("leaflet").then((mod) => {
      const L = (mod as unknown as { default?: typeof mod }).default ?? mod;
      if (disposed || !boxRef.current) return;
      const pts = places
        .map((p, i) => ({ p, i }))
        .filter(({ p }) => typeof p.lat === "number" && typeof p.lng === "number");
      const c = center ?? (pts[0] ? { lat: pts[0].p.lat!, lng: pts[0].p.lng! } : { lat: -14, lng: -52 });
      // No desktop o painel cobre a esquerda do mapa: o enquadramento desconta ele.
      const panelW = boxRef.current.clientWidth > 860 ? 450 : 0;
      map = L.map(boxRef.current, {
        zoomControl: false,
        attributionControl: true,
        scrollWheelZoom: true,
      }).setView([c.lat, c.lng], 13);
      mapRef.current = map;
      L.control.zoom({ position: "bottomright" }).addTo(map);
      // Fundo do mapa. CARTO só entra se a chave for aceita de verdade:
      // chave errada/sem chave devolve a marca d'água "API KEY REQUIRED"
      // com HTTP 200 (o Leaflet nem percebe erro). Senão usa o fundo grátis
      // (Esri; se o Esri falhar, OpenStreetMap).
      const cartoKey = tileKey?.trim() || null;
      const osm = () => L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: "&copy; <a href=\"https://www.openstreetmap.org/copyright\">OpenStreetMap</a>",
        className: dark ? "seek-tiles-dark" : "",
      });
      const withFallback = (layer: ReturnType<typeof L.tileLayer>, extra?: ReturnType<typeof L.tileLayer>) => {
        layer.addTo(map!);
        extra?.addTo(map!);
        let fails = 0;
        let loaded = false;
        layer.on("tileload", () => { loaded = true; });
        layer.on("tileerror", () => {
          fails += 1;
          if (loaded || fails < 4 || !map || !map.hasLayer(layer)) return;
          map.removeLayer(layer);
          if (extra) map.removeLayer(extra);
          osm().addTo(map);
        });
      };
      const addBase = (useCarto: boolean) => {
        if (disposed || !map) return;
        if (useCarto && cartoKey) {
          const style = dark ? "dark_all" : "rastertiles/voyager";
          withFallback(L.tileLayer(
            `https://{s}.basemaps.cartocdn.com/${style}/{z}/{x}/{y}{r}.png?key=${encodeURIComponent(cartoKey)}`,
            { maxZoom: 19, subdomains: "abcd", attribution: `${OSM_ATTR} &copy; <a href="https://carto.com/attributions">CARTO</a>` },
          ));
        } else {
          const esri = (svc: string, opts: Record<string, unknown> = {}) => L.tileLayer(
            `https://server.arcgisonline.com/ArcGIS/rest/services/${svc}/MapServer/tile/{z}/{y}/{x}`,
            { maxZoom: 19, maxNativeZoom: dark ? 16 : 19, attribution: "Tiles &copy; Esri &mdash; Esri, HERE, Garmin, &copy; OpenStreetMap", ...opts },
          );
          if (dark) withFallback(esri("Canvas/World_Dark_Gray_Base"), esri("Canvas/World_Dark_Gray_Reference", { attribution: "" }));
          else withFallback(esri("World_Street_Map"));
        }
      };
      // Pinos não esperam o teste da chave; o fundo entra assim que souber.
      if (cartoKey) void cartoKeyWorks(cartoKey).then(addBase); else addBase(false);

      // Radar no centro da busca (DOM próprio, anima por CSS). Busca no
      // país todo não tem um centro só — sem radar, só os pinos.
      if (center) L.marker([c.lat, c.lng], {
        interactive: false,
        keyboard: false,
        icon: L.divIcon({
          className: "seek-map-radar",
          html: "<span class=\"r1\"></span><span class=\"r2\"></span><span class=\"r3\"></span><i></i><b></b>",
          iconSize: [420, 420],
          iconAnchor: [210, 210],
        }),
      }).addTo(map);

      markers.clear();
      pts.forEach(({ p, i }) => {
        // Foto do estabelecimento (Maps); sem ela, a foto do Instagram.
        const img = (p.imagem ? placeImageSrc(p.imagem) : null) ?? p.ig?.foto ?? null;
        const initials = (p.nome ?? "?").trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
        const hot = !p.site || p.prioridade === "alta";
        const html = `<span class="seek-pin${hot ? " is-hot" : ""}">${img
          ? `<img src="${esc(img)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">`
          : ""}<em>${esc(initials)}</em></span>`;
        const m = L.marker([p.lat!, p.lng!], {
          title: p.nome ?? "",
          riseOnHover: true,
          icon: L.divIcon({ className: "seek-pin-wrap", html, iconSize: [44, 52], iconAnchor: [22, 50] }),
        }).addTo(map!);
        m.on("click", () => pickRef.current(i));
        markers.set(i, m);
      });
      if (pts.length > 1) {
        map.fitBounds(L.latLngBounds(pts.map(({ p }) => [p.lat!, p.lng!] as [number, number])), {
          paddingTopLeft: [panelW + 50, 60], paddingBottomRight: [60, 60], maxZoom: 15,
        });
      }
      // Entra "caindo" do globo: começa mais longe e aproxima.
      const z = map.getZoom();
      map.setZoom(Math.max(4, z - 3), { animate: false });
      setTimeout(() => { if (!disposed) map?.flyTo(map.getCenter(), z, { duration: 1.2 }); }, 80);
    });
    return () => {
      disposed = true;
      map?.remove();
      mapRef.current = null;
      markers.clear();
    };
    // Reconstrói só quando a lista ou o tema mudam.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [places, dark]);

  useEffect(() => {
    markersRef.current.forEach((m, i) => {
      const el = m.getElement();
      el?.classList.toggle("is-active", i === activeIndex);
      if (i === activeIndex) m.setZIndexOffset(1000); else m.setZIndexOffset(0);
    });
    if (activeIndex === null) return;
    const m = markersRef.current.get(activeIndex);
    const map = mapRef.current;
    if (!m || !map) return;
    // Centraliza o pino na parte visível (à direita do painel no desktop).
    const z = Math.max(map.getZoom(), 15);
    const shift = map.getSize().x > 860 ? 225 : 0;
    const pt = map.project(m.getLatLng(), z).subtract([shift, 0]);
    map.flyTo(map.unproject(pt, z), z, { duration: 0.6 });
  }, [activeIndex]);

  return <div ref={boxRef} className="seek-map" role="region" aria-label="Mapa dos estabelecimentos" />;
}
