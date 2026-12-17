"use client";

import { useEffect, useState } from "react";
import { MousePointer2, RotateCcw } from "lucide-react";
import type { Messages } from "@/lib/i18n/messages";
import {
  CURSOR_STYLES, DEFAULT_PREFS, readCursorPrefs, writeCursorPrefs,
  type CursorPrefs, type CursorStyle,
} from "./cursor-fx";

type T = Messages["shell"];

const SWATCHES = ["#70efdc", "#ab8aff", "#f4c779", "#ff7ab8", "#7dd3fc", "#a3e635"];

const STYLE_LABEL: Record<CursorStyle, keyof T> = {
  lupa: "curLupa", arrow: "curArrow", dot: "curDot",
  ring: "curRing", cross: "curCross", native: "curNative",
};

export function CursorSettings({ t }: { t: T }) {
  const [open, setOpen] = useState(false);
  const [prefs, setPrefs] = useState<CursorPrefs>(DEFAULT_PREFS);
  useEffect(() => { setPrefs(readCursorPrefs()); }, []);

  const set = (p: Partial<CursorPrefs>) => {
    const next = { ...prefs, ...p, scale: Math.min(2.5, Math.max(0.5, p.scale ?? prefs.scale)) };
    setPrefs(next);
    writeCursorPrefs(next);
  };

  return (
    <div className="cur-block">
      <button type="button" className="shell-admin-link" aria-expanded={open}
        onClick={() => setOpen(!open)}>
        <MousePointer2 size={15} />{t.cursors}
      </button>
      {open && (
        <div className="cur-panel">
          <div className="cur-row-label">{t.curStyle}</div>
          <div className="cur-styles" role="radiogroup" aria-label={t.curStyle}>
            {CURSOR_STYLES.map((s) => (
              <button key={s} type="button" role="radio" aria-checked={prefs.style === s}
                className={`cur-style${prefs.style === s ? " on" : ""}`}
                onClick={() => set({ style: s })}>
                <span className={`cur-prev cur-prev-${s}`} aria-hidden="true">
                  <i /><i />
                </span>
                <small>{t[STYLE_LABEL[s]] as string}</small>
              </button>
            ))}
          </div>

          {prefs.style !== "native" && <>
            <div className="cur-row-label">{t.curColor}</div>
            <div className="cur-colors">
              {SWATCHES.map((c) => (
                <button key={c} type="button" aria-label={c}
                  className={`cur-swatch${prefs.color === c ? " on" : ""}`}
                  style={{ background: c }} onClick={() => set({ color: c })} />
              ))}
              <input type="color" value={prefs.color} aria-label={t.curColor}
                onChange={(e) => set({ color: e.target.value })} />
            </div>

            <div className="cur-row-label">{t.curSize} — {prefs.scale.toFixed(1)}×</div>
            <input className="cur-range" type="range" min={0.5} max={2.5} step={0.1}
              value={prefs.scale} onChange={(e) => set({ scale: Number(e.target.value) })} />
          </>}

          <div className="cur-foot">
            <small>{t.curHint}</small>
            <button type="button" className="cur-reset"
              onClick={() => { setPrefs(DEFAULT_PREFS); writeCursorPrefs(DEFAULT_PREFS); }}>
              <RotateCcw size={12} /> {t.curReset}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
