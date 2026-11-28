"use client";

import { useEffect } from "react";
import type { LandingBlock, LandingOverrides } from "@/lib/landing-overrides";

// Ponte do editor visual: montada só quando ?builder=1 e a sessão é admin.
// Seleciona elementos clicados (data-lid) e aplica overrides no DOM pra
// prévia ao vivo — texto (nó de texto preservado pra não quebrar a
// reconciliação do React), estilo inline, ocultar (esmaece, nunca some no
// editor) e ordem das seções. O save real vai pela API; aqui é só preview.

type Msg = { type: "lb:apply"; overrides: LandingOverrides; lang: string };
type DragInfo = {
  el: HTMLElement; sec: HTMLElement; lid: string; secLid: string;
  grabDX: number; grabDY: number; moved: boolean;
  parent: HTMLElement | null;
  pos: { x: number; y: number; w: number } | null;
};
type ResizeInfo = {
  el: HTMLElement; sec: HTMLElement; lid: string; secLid: string;
  startX: number; startW: number; parent: HTMLElement | null;
  pos: { x: number; y: number; w: number } | null;
};

const STYLE_PROPS: Record<string, string> = {
  fontSize: "fontSize", fontWeight: "fontWeight", lineHeight: "lineHeight",
  letterSpacing: "letterSpacing", color: "color", background: "background",
  padding: "padding", marginTop: "marginTop", marginBottom: "marginBottom",
  borderRadius: "borderRadius", textAlign: "textAlign", gap: "gap", maxWidth: "maxWidth",
  minHeight: "minHeight", zIndex: "zIndex",
};

function setText(el: Element, text: string) {
  // Só mexe quando o alvo é um nó de texto único — alterar nodeValue in-place
  // mantém a referência que o React conhece (set textContent destruiria o nó).
  if (el.childNodes.length === 1 && el.firstChild?.nodeType === Node.TEXT_NODE) {
    (el.firstChild as Text).nodeValue = text;
    return true;
  }
  return false;
}

function buildBlock(block: LandingBlock, lang: string): HTMLElement {
  const c = block.i18n?.[lang as keyof typeof block.i18n] ?? block.i18n?.pt ?? {};
  const sec = document.createElement("section");
  sec.className = `lp-section lp-custom lp-custom-${block.type}`;
  sec.setAttribute("data-lid", `custom:${block.id}`);
  const wrap = document.createElement("div");
  wrap.className = "container";
  if (c.eyebrow) { const e = document.createElement("span"); e.className = "eyebrow"; e.textContent = c.eyebrow; wrap.appendChild(e); }
  if (c.title) { const e = document.createElement("h2"); e.textContent = c.title; wrap.appendChild(e); }
  if (c.text) { const e = document.createElement("p"); e.textContent = c.text; wrap.appendChild(e); }
  if (block.type === "cards" && c.items?.length) {
    const grid = document.createElement("div");
    grid.className = "lp-custom-cards";
    for (const item of c.items) {
      const art = document.createElement("article");
      const h = document.createElement("h3"); h.textContent = item.title;
      const p = document.createElement("p"); p.textContent = item.text;
      art.appendChild(h); art.appendChild(p); grid.appendChild(art);
    }
    wrap.appendChild(grid);
  }
  if (c.ctaLabel) {
    const row = document.createElement("div");
    row.className = "lp-custom-cta";
    const a = document.createElement("a");
    a.className = "button button-primary"; a.href = "#"; a.textContent = c.ctaLabel;
    row.appendChild(a); wrap.appendChild(row);
  }
  sec.appendChild(wrap);
  return sec;
}

export function LandingBuilderBridge({ lang }: { lang: string }) {
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add("lb-active");
    const style = document.createElement("style");
    style.id = "lb-styles";
    style.textContent = `
      .lb-active [data-lid]{cursor:crosshair!important}
      .lb-active [data-lid].lb-hover{outline:2px dashed #a78bfa!important;outline-offset:2px}
      .lb-active [data-lid].lb-selected{outline:2px solid #8b5cf6!important;outline-offset:2px}
      .lb-active [data-lid].lb-hidden{opacity:.28!important;outline:1px dashed #f59e0b!important}
      .lb-active [data-lid].lb-drag{cursor:grabbing!important}
      .lb-active a,.lb-active button,.lb-active summary{pointer-events:auto}
      .lb-active iframe{pointer-events:none!important}
      .lb-handle{position:absolute;width:14px;height:14px;border-radius:4px;background:#8b5cf6;border:2px solid #fff;box-shadow:0 1px 6px #0009;cursor:nwse-resize;z-index:2147483000;display:none;touch-action:none}
      .lb-hintbar{position:absolute;left:0;top:0;transform:translateY(-130%);background:#8b5cf6;color:#fff;font:600 10px/1 system-ui,sans-serif;padding:4px 8px;border-radius:6px;white-space:nowrap;pointer-events:none;z-index:2147483000;display:none;box-shadow:0 2px 8px #0008}
    `;
    document.head.appendChild(style);

    const originals = new Map<Element, { text: string | null; css: string }>();
    let selected: HTMLElement | null = null;
    let currentOv: LandingOverrides | null = null;
    let currentLang = lang;
    let suppressClick = false;

    const touch = (el: Element) => {
      if (!originals.has(el)) {
        const single = el.childNodes.length === 1 && el.firstChild?.nodeType === Node.TEXT_NODE;
        originals.set(el, { text: single ? el.textContent : null, css: (el as HTMLElement).style.cssText });
      }
    };

    function apply(ov: LandingOverrides, langCode: string) {
      currentOv = ov; currentLang = langCode;
      const all = Array.from(document.querySelectorAll<HTMLElement>("[data-lid]"));
      for (const el of all) {
        const lid = el.getAttribute("data-lid")!;
        const saved = originals.get(el);
        if (saved) { el.style.cssText = saved.css; if (saved.text != null && el.childNodes.length === 1 && el.firstChild?.nodeType === Node.TEXT_NODE) (el.firstChild as Text).nodeValue = saved.text; }
        el.classList.remove("lb-hidden");
        const entry = lid.startsWith("sec:") ? ov.sections[lid] : ov.elements[lid];
        const pos = ov.elements[lid]?.pos;
        if (!entry && !pos) continue;
        touch(el);
        if (entry?.style) for (const [k, prop] of Object.entries(STYLE_PROPS)) {
          const v = (entry.style as Record<string, unknown>)[k];
          if (v != null) (el.style as unknown as Record<string, string>)[prop] = String(v);
        }
        if (pos) {
          el.style.position = "absolute";
          el.style.left = `${pos.x}%`;
          el.style.top = `${pos.y}px`;
          if (pos.w != null) el.style.width = `${pos.w}%`;
          if (entry?.style?.zIndex == null) el.style.zIndex = "2";
        }
        if (entry?.hidden) el.classList.add("lb-hidden");
        const text = ov.elements[lid]?.text?.[langCode as "pt"];
        if (typeof text === "string" && text) setText(el, text);
      }
      // Seções com filhos posicionados viram contexto de posição e ganham
      // altura mínima — senão colapsariam com o conteúdo fora do fluxo.
      for (const sec of document.querySelectorAll<HTMLElement>('[data-lid^="sec:"],[data-lid^="custom:"]')) {
        const lid = sec.getAttribute("data-lid")!;
        const prefix = lid.startsWith("custom:") ? `custom.${lid.slice(7)}.` : `${lid.slice(4)}.`;
        let bottom = 0, has = false;
        for (const [k, v] of Object.entries(ov.elements)) {
          if (!k.startsWith(prefix) || !v.pos) continue;
          has = true;
          const child = document.querySelector<HTMLElement>(`[data-lid="${k}"]`);
          if (child) bottom = Math.max(bottom, v.pos.y + child.offsetHeight);
        }
        if (!has) continue;
        if (!sec.style.position) sec.style.position = "relative";
        const explicit = lid.startsWith("sec:") ? ov.sections[lid]?.style?.minHeight : null;
        sec.style.minHeight = explicit ?? `${Math.ceil(bottom + 48)}px`;
      }
      requestAnimationFrame(placeHandle);
      // Blocos custom: garante um nó no DOM e atualiza o conteúdo.
      const main = document.querySelector("main");
      for (const block of ov.blocks) {
        let node = document.querySelector<HTMLElement>(`[data-lid="custom:${block.id}"]`);
        if (!node && main) { node = buildBlock(block, langCode); main.appendChild(node); }
        else if (node) { const fresh = buildBlock(block, langCode); node.replaceWith(fresh); }
        if (node) { node.classList.toggle("lb-hidden", block.hidden === true); }
      }
      // Reordena as seções do <main>.
      if (main && ov.order.length) {
        const lidsOf = (key: string) => key.startsWith("custom:") ? [key] : key === "niches" ? ["sec:niches", "sec:outreach"] : [`sec:${key}`];
        const anchored: HTMLElement[] = [];
        for (const key of ov.order) for (const lid of lidsOf(key)) {
          const el = main.querySelector<HTMLElement>(`:scope > [data-lid="${lid}"]`);
          if (el && !anchored.includes(el)) anchored.push(el);
        }
        for (const el of anchored) main.appendChild(el);
      }
    }

    // Alça de redimensionar (largura) — overlay no body, segue o selecionado.
    const handle = document.createElement("div");
    handle.className = "lb-handle";
    document.body.appendChild(handle);
    const hintbar = document.createElement("div");
    hintbar.className = "lb-hintbar";
    document.body.appendChild(hintbar);

    function placeHandle() {
      const lid = selected?.getAttribute("data-lid") ?? "";
      const ok = selected && selected.isConnected && !lid.startsWith("sec:") && !lid.startsWith("custom:");
      if (!ok || !selected) { handle.style.display = "none"; hintbar.style.display = "none"; return; }
      const r = selected.getBoundingClientRect();
      handle.style.display = "block";
      handle.style.left = `${r.right + window.scrollX - 7}px`;
      handle.style.top = `${r.bottom + window.scrollY - 7}px`;
      const pos = currentOv?.elements[lid]?.pos;
      hintbar.textContent = pos ? `x ${pos.x}% · y ${pos.y}px · w ${pos.w ?? "auto"}%` : "arraste para posicionar livremente";
      hintbar.style.display = "block";
      hintbar.style.left = `${r.left + window.scrollX}px`;
      hintbar.style.top = `${r.top + window.scrollY}px`;
    }

    // Congela o elemento em absolute na posição atual (sem salto visual) —
    // ponto de partida do drag/resize pra quem ainda estava no fluxo.
    // As coordenadas são relativas ao offsetParent REAL (o ancestral
    // posicionado mais próximo — pode ser um card interno, não só a seção),
    // então preview e página publicada resolvem o mesmo containing block.
    function absolutize(el: HTMLElement, sec: HTMLElement) {
      touch(el); touch(sec);
      if (!sec.style.position) sec.style.position = "relative";
      const r = el.getBoundingClientRect();
      el.style.position = "absolute";
      const parent = (el.offsetParent ?? sec) as HTMLElement;
      const pr = parent.getBoundingClientRect();
      const x = ((r.left - pr.left) / pr.width) * 100;
      const y = r.top - pr.top;
      const w = (r.width / pr.width) * 100;
      el.style.left = `${x}%`;
      el.style.top = `${y}px`;
      el.style.width = `${w}%`;
      if (!el.style.zIndex) el.style.zIndex = "2";
      return { parent, x, y, w };
    }

    function fitSection(sec: HTMLElement): string {
      const secRect = sec.getBoundingClientRect();
      let bottom = 0;
      for (const child of sec.querySelectorAll<HTMLElement>("[data-lid]")) {
        if (getComputedStyle(child).position === "absolute")
          bottom = Math.max(bottom, child.getBoundingClientRect().bottom - secRect.top);
      }
      const min = `${Math.ceil(bottom + 48)}px`;
      sec.style.minHeight = min;
      return min;
    }

    function postPos(lid: string, pos: { x: number; y: number; w: number }, secLid: string, minHeight: string) {
      window.parent.postMessage({ type: "lb:pos", lid, pos, section: secLid, minHeight }, location.origin);
    }

    function selectEl(el: HTMLElement | null) {
      if (selected) selected.classList.remove("lb-selected");
      selected = el;
      if (selected) selected.classList.add("lb-selected");
      window.parent.postMessage({ type: "lb:select", lid: selected?.getAttribute("data-lid") ?? null }, location.origin);
      placeHandle();
    }

    let dragInfo: DragInfo | null = null;
    let resizeInfo: ResizeInfo | null = null;

    function onPointerDown(ev: PointerEvent) {
      if ((ev.target as Element).closest?.(".lb-handle")) return; // resize cuida
      const el = (ev.target as Element).closest?.("[data-lid]") as HTMLElement | null;
      if (!el) return; // clique no vazio: o click desseleciona
      // Figma: pointerdown já seleciona no mesmo gesto — arrastar em
      // seguida move sem precisar de segundo clique.
      if (el !== selected) selectEl(el);
      const lid = el.getAttribute("data-lid")!;
      if (lid.startsWith("sec:") || lid.startsWith("custom:")) return;
      const sec = el.closest('[data-lid^="sec:"],[data-lid^="custom:"]') as HTMLElement | null;
      if (!sec) return;
      const r = el.getBoundingClientRect();
      dragInfo = { el, sec, lid, secLid: sec.getAttribute("data-lid")!, grabDX: ev.clientX - r.left, grabDY: ev.clientY - r.top, moved: false, parent: null, pos: null };
    }

    function onPointerMove(ev: PointerEvent) {
      if (resizeInfo) {
        const rz = resizeInfo;
        if (!rz.pos) { const a = absolutize(rz.el, rz.sec); rz.parent = a.parent; rz.pos = { x: a.x, y: a.y, w: a.w }; }
        const pw = rz.parent!.getBoundingClientRect().width;
        const wPct = Math.min(100, Math.max(5, ((rz.startW + (ev.clientX - rz.startX)) / pw) * 100));
        rz.el.style.width = `${wPct}%`;
        rz.pos = { ...rz.pos, w: Math.round(wPct * 10) / 10 };
        placeHandle();
        return;
      }
      if (!dragInfo) return;
      const d = dragInfo;
      if (!d.pos) {
        // Margem de 4px pra diferenciar clique (seleção) de arraste.
        if (Math.abs(ev.clientX - (d.grabDX + d.el.getBoundingClientRect().left)) < 4
          && Math.abs(ev.clientY - (d.grabDY + d.el.getBoundingClientRect().top)) < 4) return;
        const a = absolutize(d.el, d.sec);
        d.parent = a.parent;
        d.pos = { x: a.x, y: a.y, w: a.w };
        d.el.classList.add("lb-drag");
      }
      const pr = d.parent!.getBoundingClientRect();
      d.moved = true;
      suppressClick = true;
      let x = ((ev.clientX - d.grabDX - pr.left) / pr.width) * 100;
      let y = ev.clientY - d.grabDY - pr.top;
      const wPct = (d.el.offsetWidth / pr.width) * 100;
      x = Math.min(Math.max(0, x), Math.max(0, 100 - Math.min(100, wPct)));
      y = Math.max(0, Math.min(20000, y));
      d.el.style.left = `${x}%`;
      d.el.style.top = `${y}px`;
      d.el.style.width = `${Math.min(100, wPct)}%`;
      d.pos = { x: Math.round(x * 10) / 10, y: Math.round(y), w: Math.round(Math.min(100, wPct) * 10) / 10 };
      placeHandle();
    }

    function onPointerUp() {
      if (resizeInfo) {
        const rz = resizeInfo; resizeInfo = null;
        if (rz.pos) {
          const min = fitSection(rz.sec);
          postPos(rz.lid, rz.pos, rz.secLid, min);
          suppressClick = true;
        }
        return;
      }
      const d = dragInfo; dragInfo = null;
      if (!d) return;
      d.el.classList.remove("lb-drag");
      if (d.moved && d.pos) {
        const min = fitSection(d.sec);
        postPos(d.lid, d.pos, d.secLid, min);
      }
    }

    function onHandleDown(ev: PointerEvent) {
      ev.preventDefault(); ev.stopPropagation();
      if (!selected) return;
      const lid = selected.getAttribute("data-lid")!;
      const sec = selected.closest('[data-lid^="sec:"],[data-lid^="custom:"]') as HTMLElement | null;
      if (!sec) return;
      resizeInfo = { el: selected, sec, lid, secLid: sec.getAttribute("data-lid")!, startX: ev.clientX, startW: selected.offsetWidth, parent: null, pos: null };
      suppressClick = true;
    }

    function onMessage(ev: MessageEvent) {
      if (ev.origin !== location.origin) return;
      const msg = ev.data as Msg;
      if (msg?.type === "lb:apply" && msg.overrides) apply(msg.overrides, msg.lang || "pt");
    }

    function onClick(ev: MouseEvent) {
      ev.preventDefault();
      ev.stopPropagation();
      if ((ev.target as Element).closest?.(".lb-handle")) return;
      if (suppressClick) { suppressClick = false; return; }
      const el = (ev.target as Element).closest?.("[data-lid]") as HTMLElement | null;
      if (el === selected) {
        // Já selecionado no pointerdown — só re-aplica pra cobrir
        // re-renders internos (passos, nichos).
        setTimeout(() => { if (currentOv) apply(currentOv, currentLang); }, 120);
        return;
      }
      selectEl(el);
      setTimeout(() => { if (currentOv) apply(currentOv, currentLang); }, 120);
    }

    function onOver(ev: MouseEvent) {
      document.querySelectorAll(".lb-hover").forEach((el) => el.classList.remove("lb-hover"));
      const el = (ev.target as Element).closest?.("[data-lid]");
      if (el && el !== selected) el.classList.add("lb-hover");
    }

    window.addEventListener("message", onMessage);
    document.addEventListener("click", onClick, true);
    document.addEventListener("mouseover", onOver, true);
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("pointermove", onPointerMove, true);
    document.addEventListener("pointerup", onPointerUp, true);
    handle.addEventListener("pointerdown", onHandleDown);
    window.addEventListener("scroll", placeHandle, true);
    window.addEventListener("resize", placeHandle);
    // Avisa o pai e repete — o iframe pode carregar antes do listener do pai.
    const hello = () => window.parent.postMessage({ type: "lb:ready" }, location.origin);
    hello();
    const timer = setInterval(hello, 1200);
    const stop = setTimeout(() => clearInterval(timer), 15000);

    return () => {
      window.removeEventListener("message", onMessage);
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("mouseover", onOver, true);
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("pointermove", onPointerMove, true);
      document.removeEventListener("pointerup", onPointerUp, true);
      handle.removeEventListener("pointerdown", onHandleDown);
      window.removeEventListener("scroll", placeHandle, true);
      window.removeEventListener("resize", placeHandle);
      handle.remove(); hintbar.remove();
      clearInterval(timer); clearTimeout(stop);
      style.remove();
      root.classList.remove("lb-active");
    };
  }, [lang]);

  return null;
}
