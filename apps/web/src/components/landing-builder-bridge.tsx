"use client";

import { useEffect } from "react";
import type { LandingBlock, LandingOverrides } from "@/lib/landing-overrides";

// Ponte do editor visual: montada só quando ?builder=1 e a sessão é admin.
// Seleciona elementos clicados (data-lid) e aplica overrides no DOM pra
// prévia ao vivo — texto (nó de texto preservado pra não quebrar a
// reconciliação do React), estilo inline, ocultar (esmaece, nunca some no
// editor) e ordem das seções. O save real vai pela API; aqui é só preview.

type Msg = { type: "lb:apply"; overrides: LandingOverrides; lang: string };

const STYLE_PROPS: Record<string, string> = {
  fontSize: "fontSize", fontWeight: "fontWeight", lineHeight: "lineHeight",
  letterSpacing: "letterSpacing", color: "color", background: "background",
  padding: "padding", marginTop: "marginTop", marginBottom: "marginBottom",
  borderRadius: "borderRadius", textAlign: "textAlign", gap: "gap", maxWidth: "maxWidth",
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
      .lb-active a,.lb-active button,.lb-active summary{pointer-events:auto}
      .lb-active iframe{pointer-events:none!important}
    `;
    document.head.appendChild(style);

    const originals = new Map<Element, { text: string | null; css: string }>();
    let selected: Element | null = null;
    let currentOv: LandingOverrides | null = null;
    let currentLang = lang;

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
        if (!entry) continue;
        touch(el);
        if (entry.style) for (const [k, prop] of Object.entries(STYLE_PROPS)) {
          const v = (entry.style as Record<string, unknown>)[k];
          if (v != null) (el.style as unknown as Record<string, string>)[prop] = String(v);
        }
        if (entry.hidden) el.classList.add("lb-hidden");
        const text = ov.elements[lid]?.text?.[langCode as "pt"];
        if (typeof text === "string" && text) setText(el, text);
      }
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

    function onMessage(ev: MessageEvent) {
      if (ev.origin !== location.origin) return;
      const msg = ev.data as Msg;
      if (msg?.type === "lb:apply" && msg.overrides) apply(msg.overrides, msg.lang || "pt");
    }

    function onClick(ev: MouseEvent) {
      ev.preventDefault();
      ev.stopPropagation();
      const el = (ev.target as Element).closest?.("[data-lid]");
      if (selected) selected.classList.remove("lb-selected");
      selected = el as Element | null;
      if (selected) selected.classList.add("lb-selected");
      window.parent.postMessage({ type: "lb:select", lid: selected?.getAttribute("data-lid") ?? null }, location.origin);
      // Re-aplica depois de interações que re-renderizam (passos, nichos).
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
    // Avisa o pai e repete — o iframe pode carregar antes do listener do pai.
    const hello = () => window.parent.postMessage({ type: "lb:ready" }, location.origin);
    hello();
    const timer = setInterval(hello, 1200);
    const stop = setTimeout(() => clearInterval(timer), 15000);

    return () => {
      window.removeEventListener("message", onMessage);
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("mouseover", onOver, true);
      clearInterval(timer); clearTimeout(stop);
      style.remove();
      root.classList.remove("lb-active");
    };
  }, [lang]);

  return null;
}
