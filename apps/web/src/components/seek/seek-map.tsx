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
      // Tiles CARTO (estilo Maps) com a chave da conta (CARTO_KEY no
      // servidor, repassada pela página). Sem chave o CARTO devolve "API KEY REQUIRED"
      // com status 200 — então sem chave vai direto pro OpenStreetMap.
      // Se o CARTO recusar (403/erro), também troca sozinho pro OSM.
      const osm = () => L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: "&copy; <a href=\"https://www.openstreetmap.org/copyright\">OpenStreetMap</a>",
        className: dark ? "seek-tiles-dark" : "",
      });
      const cartoKey = tileKey?.trim();
      if (!cartoKey) {
        osm().addTo(map);
      } else {
        const attribution = "&copy; <a href=\"https://www.openstreetmap.org/copyright\">OpenStreetMap</a> &copy; <a href=\"https://carto.com/attributions\">CARTO</a>";
        const style = dark ? "dark_all" : "rastertiles/voyager";
        const carto = L.tileLayer(
          `https://{s}.basemaps.cartocdn.com/${style}/{z}/{x}/{y}{r}.png?key=${encodeURIComponent(cartoKey)}`,
          { maxZoom: 19, subdomains: "abcd", attribution },
        ).addTo(map);
        let fails = 0;
        let loaded = false;
        carto.on("tileload", () => { loaded = true; });
        carto.on("tileerror", () => {
          fails += 1;
          if (loaded || fails < 4 || !map || !map.hasLayer(carto)) return;
          map.removeLayer(carto);
          osm().addTo(map);
        });
      }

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
