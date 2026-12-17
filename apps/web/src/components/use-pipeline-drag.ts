"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import type { LeadRow } from "@/lib/app-client";

type Stage = LeadRow["status"];
type Grab = {
  pointer: number; lead: LeadRow; handle: HTMLElement;
  x: number; y: number; startX: number; startY: number;
  active: boolean; frame: number;
};

export function usePipelineDrag(onMove: (lead: LeadRow, stage: Stage) => void) {
  const rail = useRef<HTMLDivElement>(null);
  const ghost = useRef<HTMLDivElement>(null);
  const grab = useRef<Grab | null>(null);
  const [moving, setMoving] = useState<LeadRow | null>(null);
  const [over, setOver] = useState<Stage | null>(null);

  function target(x: number, y: number) {
    const lane = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-lane]");
    return lane && rail.current?.contains(lane) ? lane.dataset.lane as Stage : null;
  }

  function animate() {
    const g = grab.current;
    if (!g?.active || !rail.current) return;
    const { left, right, top, bottom } = rail.current.getBoundingClientRect();
    const edge = 52;
    if (g.y >= top && g.y <= bottom && g.x > left - 12 && g.x < right + 12) {
      const dx = Math.max(0, g.x - (right - edge)) - Math.max(0, left + edge - g.x);
      if (dx) rail.current.scrollLeft += Math.round(dx * .28);
    }
    if (ghost.current) ghost.current.style.transform = `translate3d(${g.x - 106}px,${g.y - 35}px,0)`;
    const next = target(g.x, g.y);
    setOver(next);
    g.frame = requestAnimationFrame(animate);
  }

  function start(e: PointerEvent<HTMLElement>, lead: LeadRow) {
    if (!e.isPrimary || e.button !== 0 || grab.current) return;
    // Cartão inteiro arrasta, exceto começando em controle interativo.
    if ((e.target as HTMLElement).closest("button,a,select,input,textarea,label,[data-nodrag]")) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    grab.current = {
      pointer: e.pointerId, handle: e.currentTarget, lead, frame: 0, active: false,
      x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY,
    };
  }

  function move(e: PointerEvent<HTMLElement>) {
    const g = grab.current;
    if (!g || g.pointer !== e.pointerId) return;
    g.x = e.clientX;
    g.y = e.clientY;
    if (!g.active && Math.hypot(g.x - g.startX, g.y - g.startY) > 5) {
      g.active = true;
      setMoving(g.lead);
      g.frame = requestAnimationFrame(animate);
    }
  }

  function end(e: PointerEvent<HTMLElement>) {
    const g = grab.current;
    if (!g || e.pointerId !== g.pointer) return;
    const dest = g.active && e.type === "pointerup" && target(e.clientX, e.clientY);
    cancel();
    if (dest && g.lead.status !== dest) onMove(g.lead, dest);
  }

  function cancel() {
    const g = grab.current;
    if (!g) return;
    grab.current = null;
    cancelAnimationFrame(g.frame);
    if (g.handle.hasPointerCapture(g.pointer)) g.handle.releasePointerCapture(g.pointer);
    setMoving(null);
    setOver(null);
  }

  useEffect(() => {
    function escape(e: KeyboardEvent) { if (e.key === "Escape") cancel(); }
    window.addEventListener("keydown", escape);
    window.addEventListener("blur", cancel);
    return () => {
      window.removeEventListener("keydown", escape);
      window.removeEventListener("blur", cancel);
      if (grab.current) cancelAnimationFrame(grab.current.frame);
    };
  }, []);

  return { rail, ghost, moving, over, handle: (lead: LeadRow) => ({
    onPointerDown: (e: PointerEvent<HTMLElement>) => start(e, lead),
    onPointerMove: move, onPointerUp: end, onPointerCancel: end, onLostPointerCapture: end,
  }) };
}
