"use client";

// Referências visuais por geração — seção compartilhada pelas telas de
// criação do Social Studio (amostras, arte avulsa, planejamento, refine).
// Cada imagem tem finalidade própria, instrução opcional e o controle
// "permitir modificações criativas com IA" (desligado por padrão).
import { useRef, useState } from "react";
import {
  Brush, ChevronLeft, ChevronRight, ImagePlus, Instagram,
  Layers, Loader2, RefreshCw, Sparkles, Trash2, Upload,
} from "lucide-react";
import type { Messages } from "@/lib/i18n/messages";
import { UploadPill } from "./upload-pill";

type T = Messages["studio"]["social"];

export interface PostRef {
  url: string;
  finalidade: string;      // chave de REF_FINALIDADES
  instrucao?: string;
  permiteIA: boolean;      // autoriza a IA a modificar a imagem
  obrigatoria: boolean;    // precisa aparecer na arte final
}

export const REF_FINALIDADES = [
  "decidir", "produto", "estabelecimento", "pessoa", "logo",
  "estetica", "composicao", "iluminacao", "identidade", "obrigatoria",
] as const;

/** Limite alinhado ao SOCIAL_MAX_REFS do backend (default 6). */
export const MAX_REFS = 6;

export interface RefSources {
  library: { url: string; finalidade: string; permite_ia: boolean; nome: string | null }[];
  instagram: string[];
  arts: string[]; // artes geradas + imagens usadas antes
}

const finLabel = (t: T, k: string) =>
  ((t.refFin as Record<string, string> | undefined)?.[k]) ?? k;

export function RefPicker({ t, refs, onChange, sources, max = MAX_REFS }: {
  t: T;
  refs: PostRef[];
  onChange(next: PostRef[]): void;
  sources: RefSources;
  max?: number;
}) {
  const [tab, setTab] = useState<"enviar" | "biblioteca" | "instagram" | "artes">("enviar");
  const [replaceIdx, setReplaceIdx] = useState<number | null>(null);
  const [uploading, setUploading] = useState(false);
  const [upProg, setUpProg] = useState<{ done: number; total: number } | null>(null);
  const [drag, setDrag] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const dropRef = useRef(0);

  const full = refs.length >= max;

  const add = (url: string, preset?: Partial<PostRef>) => {
    if (!url) return;
    const base: PostRef = {
      url, finalidade: "decidir", permiteIA: false, obrigatoria: false, ...preset,
    };
    if (replaceIdx != null) {
      onChange(refs.map((r, i) => (i === replaceIdx ? { ...r, url } : r)));
      setReplaceIdx(null);
      return;
    }
    if (full) return;
    onChange([...refs, base]);
  };

  const upload = async (files: FileList | File[] | null) => {
    if (!files?.length || uploading) return;
    const list = Array.from(files).slice(0, max);
    setUploading(true);
    setUpProg({ done: 0, total: list.length });
    try {
      for (const f of list) {
        const form = new FormData();
        form.append("file", f);
        const r = await fetch("/api/studio/upload", { method: "POST", body: form });
        const j = await r.json().catch(() => ({}));
        if (r.ok && typeof j.url === "string") add(j.url);
        setUpProg((p) => p ? { ...p, done: p.done + 1 } : p);
      }
    } finally { setUploading(false); setUpProg(null); }
  };

  const patch = (i: number, p: Partial<PostRef>) =>
    onChange(refs.map((r, x) => (x === i ? { ...r, ...p } : r)));
  const move = (i: number, dir: 1 | -1) => {
    const j = i + dir;
    if (j < 0 || j >= refs.length) return;
    const next = [...refs];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };

  const grid = (urls: { url: string; preset?: Partial<PostRef> }[]) => (
    <div className="so-refsrc-grid">
      {!urls.length && <em className="so-muted">{t.refEmpty}</em>}
      {urls.slice(0, 24).map((u) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={u.url} src={u.url} alt="" loading="lazy"
          onClick={() => add(u.url, u.preset)} />
      ))}
    </div>
  );

  return (
    <div className={`so-refs ${drag ? "drag" : ""}`}
      onDragEnter={(e) => { e.preventDefault(); dropRef.current++; setDrag(true); }}
      onDragLeave={(e) => { e.preventDefault(); if (--dropRef.current <= 0) setDrag(false); }}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => { e.preventDefault(); dropRef.current = 0; setDrag(false); void upload(e.dataTransfer.files); }}>
      <div className="so-refs-head">
        <em><ImagePlus size={13} /> {t.refTitle}</em>
        <span className="so-muted">{refs.length}/{max} · {t.refSub}</span>
      </div>

      {refs.length > 0 && (
        <div className="so-reflist">
          {refs.map((r, i) => (
            <div key={`${r.url}-${i}`} className={`so-ref ${replaceIdx === i ? "replacing" : ""}`}>
              <div className="so-ref-thumb">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img loading="lazy" decoding="async" src={r.url} alt="" />
                <span className="so-ref-acts">
                  <button className="pe-reset" title={t.refMoveL} disabled={i === 0} onClick={() => move(i, -1)}><ChevronLeft size={11} /></button>
                  <button className="pe-reset" title={t.refMoveR} disabled={i === refs.length - 1} onClick={() => move(i, 1)}><ChevronRight size={11} /></button>
                  <button className="pe-reset" title={t.refReplace}
                    onClick={() => setReplaceIdx(replaceIdx === i ? null : i)}><RefreshCw size={11} /></button>
                  <button className="pe-reset" title={t.refRemove} onClick={() => onChange(refs.filter((_, x) => x !== i))}><Trash2 size={11} /></button>
                </span>
                {r.obrigatoria && <span className="so-ref-must" title={finLabel(t, "obrigatoria")}>*</span>}
              </div>
              <select value={r.finalidade}
                onChange={(e) => patch(i, {
                  finalidade: e.target.value,
                  ...(e.target.value === "obrigatoria" ? { obrigatoria: true } : {}),
                })}>
                {REF_FINALIDADES.map((f) => <option key={f} value={f}>{finLabel(t, f)}</option>)}
              </select>
              <label className="so-ref-ai" title={t.refAiEditHint}>
                <input type="checkbox" checked={r.permiteIA}
                  onChange={(e) => patch(i, { permiteIA: e.target.checked })} />
                <Sparkles size={10} /> {t.refAiEdit}
              </label>
              <input className="so-ref-inst" value={r.instrucao ?? ""} maxLength={280}
                placeholder={t.refInstrPh}
                onChange={(e) => patch(i, { instrucao: e.target.value || undefined })} />
            </div>
          ))}
        </div>
      )}

      <div className="so-refsrc">
        <div className="so-refsrc-tabs">
          <button className={`so-refsrc-tab ${tab === "enviar" ? "on" : ""}`} onClick={() => setTab("enviar")}>
            <Upload size={11} /> {t.refUpload}
          </button>
          <button className={`so-refsrc-tab ${tab === "biblioteca" ? "on" : ""}`} onClick={() => setTab("biblioteca")}>
            <Layers size={11} /> {t.refFromLib}
          </button>
          <button className={`so-refsrc-tab ${tab === "instagram" ? "on" : ""}`} onClick={() => setTab("instagram")}>
            <Instagram size={11} /> {t.refFromIg}
          </button>
          <button className={`so-refsrc-tab ${tab === "artes" ? "on" : ""}`} onClick={() => setTab("artes")}>
            <Brush size={11} /> {t.refFromArts}
          </button>
        </div>
        {replaceIdx != null && <p className="so-refsrc-note">{t.refReplacing}</p>}
        {tab === "enviar" && (
          <UploadPill
            idle={t.refDrop}
            busy={t.refUploading}
            done={t.refDone}
            full={t.refMax.replace("{n}", String(max))}
            disabled={full && replaceIdx == null}
            uploading={uploading}
            progress={upProg ? upProg.done / Math.max(1, upProg.total) : undefined}
            highlight={drag}
            onPick={() => fileRef.current?.click()}
          >
            <input ref={fileRef} type="file" accept="image/*" multiple hidden
              onChange={(e) => { void upload(e.target.files); e.target.value = ""; }} />
          </UploadPill>
        )}
        {tab === "biblioteca" && grid(sources.library.map((a) => ({
          url: a.url,
          preset: {
            finalidade: REF_FINALIDADES.includes(a.finalidade as never) ? a.finalidade : "decidir",
            permiteIA: a.permite_ia,
          },
        })))}
        {tab === "instagram" && grid(sources.instagram.map((u) => ({ url: u })))}
        {tab === "artes" && grid(sources.arts.map((u) => ({ url: u })))}
      </div>
    </div>
  );
}
