"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AlignCenter, AlignLeft, AlignRight, CheckCircle2, Eye, EyeOff, GripVertical, Loader2, Monitor, MousePointer2, Plus, RotateCcw, Save, Smartphone, Tablet, Trash2, X } from "lucide-react";
import {
  EMPTY_OVERRIDES, LANDING_EDITABLE, LANDING_LANGS, SECTION_LABELS,
  landingOrder, ovSectionKey, type LandingBlock, type LandingOverrides,
  type LandingPos, type LandingStyle,
} from "@/lib/landing-overrides";
import type { Lang } from "@/lib/i18n/shared";

// Editor visual da landing: iframe ao vivo (/?builder=1), clique no
// elemento seleciona, painel edita texto (por idioma), estilo e visibilidade;
// sidebar arrasta as seções. Salva em app_settings.landing_overrides.

const LANGUAGE_LABEL: Record<Lang, string> = { pt: "Português", en: "English", es: "Español", fr: "Français", de: "Deutsch", it: "Italiano" };
const FIXED_SECTIONS = ["footer", "sticky"];
const BLOCK_TYPES: { type: LandingBlock["type"]; label: string; hint: string }[] = [
  { type: "banner", label: "Faixa de destaque", hint: "Título + texto + botão em faixa colorida" },
  { type: "richtext", label: "Texto rico", hint: "Eyebrow, título e parágrafo centrados" },
  { type: "cta", label: "Chamada (botão)", hint: "Título curto + botão de ação" },
  { type: "cards", label: "Grade de cartões", hint: "Título + até 6 cartões com texto" },
];

function newBlock(type: LandingBlock["type"]): LandingBlock {
  const id = `blk_${Math.random().toString(36).slice(2, 10)}`;
  const base = { eyebrow: "NOVIDADE", title: "Título do bloco", text: "Descreva aqui o que este bloco comunica.", ctaLabel: "Começar agora", ctaHref: "/comecar" };
  if (type === "cards") return { id, type, i18n: { pt: { ...base, items: [{ title: "Cartão 1", text: "Texto do cartão." }, { title: "Cartão 2", text: "Texto do cartão." }, { title: "Cartão 3", text: "Texto do cartão." }] } } };
  if (type === "cta") return { id, type, i18n: { pt: { title: base.title, ctaLabel: base.ctaLabel, ctaHref: base.ctaHref } } };
  return { id, type, i18n: { pt: base } };
}

function StyleControls({ value, onChange }: { value: LandingStyle | undefined; onChange: (next: LandingStyle | undefined) => void }) {
  const s = value ?? {};
  const set = (key: keyof LandingStyle, v: string | number | undefined) => {
    const next = { ...s, [key]: v === "" || v === undefined ? undefined : v };
    const clean = Object.fromEntries(Object.entries(next).filter(([, x]) => x !== undefined)) as LandingStyle;
    onChange(Object.keys(clean).length ? clean : undefined);
  };
  const px = (key: keyof LandingStyle, label: string, placeholder = "px") => (
    <label className="lb-field"><span>{label}</span>
      <input type="text" inputMode="decimal" value={String(s[key] ?? "")} placeholder={placeholder}
        onChange={(e) => { const raw = e.target.value.trim(); set(key, raw === "" ? undefined : /^\d+(\.\d+)?$/.test(raw) ? `${raw}px` : raw); }} />
    </label>
  );
  return <div className="lb-styles">
    <div className="lb-grid">
      {px("fontSize", "Fonte")}
      <label className="lb-field"><span>Peso</span>
        <select value={s.fontWeight ?? ""} onChange={(e) => set("fontWeight", e.target.value ? Number(e.target.value) : undefined)}>
          <option value="">—</option>{[300, 400, 500, 600, 700, 800, 900].map((w) => <option key={w} value={w}>{w}</option>)}
        </select>
      </label>
      <label className="lb-field"><span>Altura linha</span>
        <input type="number" min={0.8} max={3} step={0.05} value={s.lineHeight ?? ""} onChange={(e) => set("lineHeight", e.target.value ? Number(e.target.value) : undefined)} />
      </label>
      {px("letterSpacing", "Espaço letras")}
      <label className="lb-field"><span>Cor texto</span>
        <span className="lb-color"><input type="color" value={/^#[0-9a-fA-F]{6}$/.test(s.color ?? "") ? s.color! : "#ffffff"} onChange={(e) => set("color", e.target.value)} />
          <input type="text" value={s.color ?? ""} placeholder="#hex, rgb(), var()" onChange={(e) => set("color", e.target.value.trim() || undefined)} /></span>
      </label>
      <label className="lb-field"><span>Fundo</span>
        <span className="lb-color"><input type="color" value={/^#[0-9a-fA-F]{6}$/.test(s.background ?? "") ? s.background! : "#8b5cf6"} onChange={(e) => set("background", e.target.value)} />
          <input type="text" value={s.background ?? ""} placeholder="#hex ou gradient" onChange={(e) => set("background", e.target.value.trim() || undefined)} /></span>
      </label>
      {px("padding", "Padding", "16px 24px")}
      {px("borderRadius", "Raio")}
      {px("gap", "Espaço (gap)")}
      {px("maxWidth", "Largura máx.")}
      {px("minHeight", "Altura mín.")}
      {px("marginTop", "Margem topo")}
      {px("marginBottom", "Margem base")}
      <label className="lb-field"><span>Camada (z)</span>
        <input type="number" min={0} max={60} value={s.zIndex ?? ""} placeholder="auto"
          onChange={(e) => set("zIndex", e.target.value === "" ? undefined : Math.max(0, Math.min(60, Number(e.target.value) || 0)))} />
      </label>
      <div className="lb-field"><span>Alinhar</span>
        <div className="lb-align" role="group">
          {([["left", AlignLeft], ["center", AlignCenter], ["right", AlignRight]] as const).map(([v, Icon]) => (
            <button key={v} type="button" aria-pressed={s.textAlign === v} onClick={() => set("textAlign", s.textAlign === v ? undefined : v)}><Icon size={15} /></button>
          ))}
        </div>
      </div>
    </div>
    {value && <button type="button" className="button button-glass button-small" onClick={() => onChange(undefined)}><RotateCcw size={13} /> Limpar estilos</button>}
  </div>;
}

export function AdminLandingBuilder({ initial, counterRevision }: { initial: LandingOverrides; counterRevision: string }) {
  const [ov, setOv] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [selected, setSelected] = useState<string | null>(null);
  const [lang, setLang] = useState<Lang>("pt");
  const [viewport, setViewport] = useState<"desktop" | "tablet" | "mobile">("desktop");
  const [addOpen, setAddOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const dirty = JSON.stringify(ov) !== JSON.stringify(saved);
  const ovRef = useRef(ov);
  ovRef.current = ov;
  const langRef = useRef(lang);
  langRef.current = lang;

  const push = useCallback(() => {
    frameRef.current?.contentWindow?.postMessage({ type: "lb:apply", overrides: ovRef.current, lang: langRef.current }, location.origin);
  }, []);

  useEffect(() => {
    function onMessage(ev: MessageEvent) {
      if (ev.origin !== location.origin) return;
      const msg = ev.data as { type?: string; lid?: string | null; pos?: LandingPos; section?: string; minHeight?: string };
      if (msg?.type === "lb:ready") push();
      if (msg?.type === "lb:select") setSelected(msg.lid ?? null);
      if (msg?.type === "lb:pos" && msg.lid && msg.pos) {
        const cur = ovRef.current;
        const el = { ...cur.elements[msg.lid], pos: msg.pos };
        const next: LandingOverrides = { ...cur, elements: { ...cur.elements, [msg.lid]: el } };
        // O bridge já mediu a altura que a seção precisa pra não colapsar —
        // persiste como minHeight explícito (o site publicado não recalcula).
        if (msg.section && msg.minHeight) {
          const sec = { ...cur.sections[msg.section] };
          next.sections = { ...cur.sections, [msg.section]: { ...sec, style: { ...(sec.style ?? {}), minHeight: msg.minHeight } } };
        }
        apply(next);
      }
    }
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
    // apply é recriado a cada render mas lê ovRef/push — sem dependência real.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [push]);

  function apply(next: LandingOverrides) { setOv(next); ovRef.current = next; setNotice(""); push(); }

  const order = landingOrder(ov);
  const selectedBlock = selected?.startsWith("custom:") ? ov.blocks.find((b) => `custom:${b.id}` === selected) : undefined;
  const editable = selected ? LANDING_EDITABLE[selected] : undefined;

  function setElement(lid: string, patch: { hidden?: boolean; style?: LandingStyle; text?: Partial<Record<Lang, string>>; pos?: LandingPos }) {
    const next: LandingOverrides = { ...ov, elements: { ...ov.elements, [lid]: { ...ov.elements[lid], ...patch } } };
    const el = next.elements[lid];
    if (!el.hidden && !el.style && !el.text && !el.pos) delete next.elements[lid];
    apply(next);
  }
  function setSection(lid: string, patch: { hidden?: boolean; style?: LandingStyle }) {
    const next: LandingOverrides = { ...ov, sections: { ...ov.sections, [lid]: { ...ov.sections[lid], ...patch } } };
    if (!next.sections[lid].hidden && !next.sections[lid].style) delete next.sections[lid];
    apply(next);
  }
  function setBlock(block: LandingBlock) { apply({ ...ov, blocks: ov.blocks.map((b) => b.id === block.id ? block : b) }); }

  function reorder(from: number, to: number) {
    if (from === to) return;
    const next = [...order];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    apply({ ...ov, order: next });
  }

  function addBlock(type: LandingBlock["type"]) {
    const block = newBlock(type);
    const next = { ...ov, blocks: [...ov.blocks, block], order: [...order, `custom:${block.id}`] };
    apply(next);
    setSelected(`custom:${block.id}`);
    setAddOpen(false);
  }

  async function save() {
    setError(""); setNotice(""); setBusy(true);
    try {
      const res = await fetch("/api/admin/landing-overrides", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ overrides: ov }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) { setError(data?.error ?? "Não foi possível salvar."); return; }
      setSaved(ov);
      setNotice("Salvo. A landing publicada já usa estas alterações.");
    } catch { setError("Falha de conexão. Suas alterações foram mantidas; tente salvar novamente."); }
    finally { setBusy(false); }
  }

  const isSectionSel = selected?.startsWith("sec:") ?? false;
  const frameWidth = viewport === "mobile" ? 390 : viewport === "tablet" ? 820 : "100%";

  return <section className="dash-panel lb-editor">
    <div className="lb-toolbar">
      <h2><Monitor size={18} /> Editor visual</h2>
      <div className="lb-toolbar-group" role="group" aria-label="Idioma do preview">
        {LANDING_LANGS.map((l) => <button key={l} type="button" className={lang === l ? "is-on" : ""} onClick={() => setLang(l)}>{l.toUpperCase()}</button>)}
      </div>
      <div className="lb-toolbar-group" role="group" aria-label="Largura do preview">
        <button type="button" aria-pressed={viewport === "mobile"} onClick={() => setViewport("mobile")} title="Celular"><Smartphone size={15} /></button>
        <button type="button" aria-pressed={viewport === "tablet"} onClick={() => setViewport("tablet")} title="Tablet"><Tablet size={15} /></button>
        <button type="button" aria-pressed={viewport === "desktop"} onClick={() => setViewport("desktop")} title="Desktop"><Monitor size={15} /></button>
      </div>
      <div className="lb-toolbar-actions">
        {dirty && <span className="lb-dirty">Não salvo</span>}
        <button type="button" className="button button-glass button-small" disabled={busy || !dirty && JSON.stringify(ov) === JSON.stringify(EMPTY_OVERRIDES)}
          onClick={() => { apply(EMPTY_OVERRIDES); setSelected(null); }}><RotateCcw size={14} /> Restaurar padrão</button>
        <button type="button" className="button button-primary button-small" onClick={() => void save()} disabled={busy || !dirty}>
          {busy ? <Loader2 size={14} className="spin" /> : <Save size={14} />} Salvar
        </button>
      </div>
    </div>
    {error && <p className="auth-error" role="alert">{error}</p>}
    {notice && !dirty && <p className="editor-saved" role="status"><CheckCircle2 size={15} />{notice}</p>}

    <div className="lb-body">
      <aside className="lb-sidebar">
        <h3>Seções <small>(arraste para reordenar)</small></h3>
        <ol className="lb-sections">
          {order.map((key, index) => {
            const lid = key.startsWith("custom:") ? key : `sec:${key}`;
            const block = key.startsWith("custom:") ? ov.blocks.find((b) => `custom:${b.id}` === key) : undefined;
            const hidden = key.startsWith("custom:") ? block?.hidden : ov.sections[`sec:${key}`]?.hidden;
            const label = block ? `${BLOCK_TYPES.find((t) => t.type === block.type)?.label ?? "Bloco"} · ${block.i18n?.pt?.title ?? block.id}` : SECTION_LABELS[key] ?? key;
            return <li key={key} draggable
              className={`${selected === lid ? "is-selected" : ""}${hidden ? " is-hidden" : ""}${dragIndex === index ? " is-drag" : ""}`}
              onDragStart={() => setDragIndex(index)}
              onDragEnd={() => setDragIndex(null)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => { e.preventDefault(); if (dragIndex != null) reorder(dragIndex, index); setDragIndex(null); }}>
              <button type="button" className="lb-row" onClick={() => setSelected(lid)}>
                <GripVertical size={14} className="lb-grip" /><span>{label}</span>
              </button>
              <button type="button" className="lb-eye" aria-label={hidden ? "Mostrar seção" : "Ocultar seção"}
                onClick={() => block ? setBlock({ ...block, hidden: !block.hidden }) : setSection(`sec:${key}`, { ...ov.sections[`sec:${key}`], hidden: !hidden })}>
                {hidden ? <EyeOff size={14} /> : <Eye size={14} />}
              </button>
            </li>;
          })}
          {FIXED_SECTIONS.map((key) => {
            const hidden = ov.sections[`sec:${key}`]?.hidden;
            return <li key={key} className={`is-fixed${selected === `sec:${key}` ? " is-selected" : ""}${hidden ? " is-hidden" : ""}`}>
              <button type="button" className="lb-row" onClick={() => setSelected(`sec:${key}`)}><span>{SECTION_LABELS[key]}</span><small>fixo</small></button>
              <button type="button" className="lb-eye" aria-label={hidden ? "Mostrar seção" : "Ocultar seção"}
                onClick={() => setSection(`sec:${key}`, { ...ov.sections[`sec:${key}`], hidden: !hidden })}>{hidden ? <EyeOff size={14} /> : <Eye size={14} />}</button>
            </li>;
          })}
        </ol>
        <div className="lb-add">
          <button type="button" className="button button-glass button-small" onClick={() => setAddOpen(!addOpen)}><Plus size={14} /> Adicionar bloco</button>
          {addOpen && <div className="lb-add-menu">{BLOCK_TYPES.map((t) => (
            <button key={t.type} type="button" onClick={() => addBlock(t.type)}><strong>{t.label}</strong><small>{t.hint}</small></button>
          ))}</div>}
        </div>
      </aside>

      <div className="lb-preview">
        <p className="lb-hint"><MousePointer2 size={13} /> Clique num elemento para editar — texto, cor, tamanho, espaçamento, ocultar. Com ele selecionado, <strong>arraste</strong> para posicionar livremente na seção ou redimensione pela alça roxa.</p>
        <div className="lb-frame-wrap" style={{ maxWidth: frameWidth }}>
          <iframe ref={frameRef} key={`${lang}:${counterRevision}`} src={`/?builder=1&lang=${lang}`} title="Preview da landing" onLoad={push} />
        </div>
      </div>

      <aside className="lb-inspector">
        {!selected && <div className="lb-empty"><MousePointer2 size={20} /><p>Nada selecionado.<br />Clique num elemento do preview ou numa seção da lista.</p></div>}

        {isSectionSel && selected && <div className="lb-panel">
          <h3>{SECTION_LABELS[selected.slice(4)] ?? selected}<small>seção</small></h3>
          <label className="lb-toggle"><input type="checkbox" checked={ov.sections[selected]?.hidden === true}
            onChange={(e) => setSection(selected, { ...ov.sections[selected], hidden: e.target.checked || undefined })} /> Ocultar seção</label>
          <StyleControls value={ov.sections[selected]?.style} onChange={(style) => setSection(selected, { ...ov.sections[selected], style })} />
        </div>}

        {selectedBlock && <div className="lb-panel">
          <h3>{BLOCK_TYPES.find((t) => t.type === selectedBlock.type)?.label}<small>bloco · {LANGUAGE_LABEL[lang]}</small></h3>
          {(() => {
            const c = selectedBlock.i18n?.[lang] ?? {};
            const setC = (patch: Partial<typeof c>) => setBlock({ ...selectedBlock, i18n: { ...selectedBlock.i18n, [lang]: { ...c, ...patch } } });
            return <>
              <label className="lb-field"><span>Eyebrow</span><input value={c.eyebrow ?? ""} onChange={(e) => setC({ eyebrow: e.target.value })} /></label>
              <label className="lb-field"><span>Título</span><input value={c.title ?? ""} onChange={(e) => setC({ title: e.target.value })} /></label>
              <label className="lb-field"><span>Texto</span><textarea rows={3} value={c.text ?? ""} onChange={(e) => setC({ text: e.target.value })} /></label>
              <label className="lb-field"><span>Botão — rótulo</span><input value={c.ctaLabel ?? ""} onChange={(e) => setC({ ctaLabel: e.target.value })} /></label>
              <label className="lb-field"><span>Botão — link</span><input value={c.ctaHref ?? ""} placeholder="/comecar ou https://…" onChange={(e) => setC({ ctaHref: e.target.value })} /></label>
              {selectedBlock.type === "cards" && <div className="lb-field"><span>Cartões ({c.items?.length ?? 0}/6)</span>
                {(c.items ?? []).map((item, i) => <div key={i} className="lb-card-edit">
                  <input value={item.title} placeholder="Título" onChange={(e) => { const items = [...(c.items ?? [])]; items[i] = { ...items[i], title: e.target.value }; setC({ items }); }} />
                  <input value={item.text} placeholder="Texto" onChange={(e) => { const items = [...(c.items ?? [])]; items[i] = { ...items[i], text: e.target.value }; setC({ items }); }} />
                  <button type="button" aria-label="Remover cartão" onClick={() => setC({ items: (c.items ?? []).filter((_, j) => j !== i) })}><X size={13} /></button>
                </div>)}
                {(c.items?.length ?? 0) < 6 && <button type="button" className="button button-glass button-small" onClick={() => setC({ items: [...(c.items ?? []), { title: "", text: "" }] })}><Plus size={13} /> Cartão</button>}
              </div>}
            </>;
          })()}
          <label className="lb-toggle"><input type="checkbox" checked={selectedBlock.hidden === true}
            onChange={(e) => setBlock({ ...selectedBlock, hidden: e.target.checked || undefined })} /> Ocultar bloco</label>
          <StyleControls value={selectedBlock.style} onChange={(style) => setBlock({ ...selectedBlock, style })} />
          <button type="button" className="button button-glass button-small lb-delete" onClick={() => {
            apply({ ...ov, blocks: ov.blocks.filter((b) => b.id !== selectedBlock.id), order: ov.order.filter((k) => k !== `custom:${selectedBlock.id}`) });
            setSelected(null);
          }}><Trash2 size={13} /> Excluir bloco</button>
        </div>}

        {selected && !isSectionSel && !selectedBlock && <div className="lb-panel">
          <h3>{editable?.label ?? selected}<small>elemento</small></h3>
          {editable?.kind === "text" && <label className="lb-field"><span>Texto ({LANGUAGE_LABEL[lang]})</span>
            <textarea rows={3} value={ov.elements[selected]?.text?.[lang] ?? ""} placeholder="Vazio = texto padrão do site"
              onChange={(e) => {
                const el = { ...ov.elements[selected] };
                const text = { ...el.text, [lang]: e.target.value };
                if (!e.target.value) delete text[lang];
                setElement(selected, { ...el, text: Object.keys(text).length ? text : undefined });
              }} /></label>}
          <label className="lb-toggle"><input type="checkbox" checked={ov.elements[selected]?.hidden === true}
            onChange={(e) => setElement(selected, { ...ov.elements[selected], hidden: e.target.checked || undefined })} /> Ocultar elemento</label>
          <StyleControls value={ov.elements[selected]?.style} onChange={(style) => setElement(selected, { ...ov.elements[selected], style })} />

          <div className="lb-pos">
            <h4>Posição livre</h4>
            {(() => {
              const pos = ov.elements[selected]?.pos;
              const secLid = ovSectionKey(selected);
              const setPos = (patch: Partial<LandingPos>) =>
                setElement(selected, { ...ov.elements[selected], pos: { x: 0, y: 0, ...pos, ...patch } });
              if (!pos) return <p className="lb-poshint">Arraste o elemento selecionado dentro do preview para posicioná-lo livremente na seção — ou redimensione pela alça roxa no canto.</p>;
              return <>
                <div className="lb-grid">
                  <label className="lb-field"><span>X (%)</span>
                    <input type="number" min={0} max={100} step={0.5} value={pos.x}
                      onChange={(e) => setPos({ x: Math.max(0, Math.min(100, Number(e.target.value) || 0)) })} /></label>
                  <label className="lb-field"><span>Y (px)</span>
                    <input type="number" min={0} max={20000} value={pos.y}
                      onChange={(e) => setPos({ y: Math.max(0, Math.min(20000, Number(e.target.value) || 0)) })} /></label>
                  <label className="lb-field"><span>Largura (%)</span>
                    <input type="number" min={1} max={100} step={0.5} value={pos.w ?? ""} placeholder="auto"
                      onChange={(e) => setPos({ w: e.target.value === "" ? undefined : Math.max(1, Math.min(100, Number(e.target.value) || 1)) })} /></label>
                </div>
                <button type="button" className="button button-glass button-small" onClick={() => {
                  const el = { ...ov.elements[selected] };
                  delete el.pos;
                  // Limpa também o minHeight automático da seção se era o
                  // último filho posicionado — senão sobrava altura morta.
                  const next: LandingOverrides = { ...ov, elements: { ...ov.elements, [selected]: el } };
                  if (secLid && ov.sections[secLid]?.style?.minHeight) {
                    const prefix = secLid.startsWith("custom:") ? `custom.${secLid.slice(7)}.` : `${secLid.slice(4)}.`;
                    const stillPos = Object.entries(next.elements).some(([k, v]) => k !== selected && k.startsWith(prefix) && v.pos);
                    if (!stillPos) {
                      const sec = { ...next.sections[secLid] };
                      const style = { ...(sec.style ?? {}) };
                      delete style.minHeight;
                      next.sections = { ...next.sections, [secLid]: { ...sec, style: Object.keys(style).length ? style : undefined } };
                      if (!next.sections[secLid].hidden && !next.sections[secLid].style) delete next.sections[secLid];
                    }
                  }
                  if (!el.hidden && !el.style && !el.text) delete next.elements[selected];
                  apply(next);
                }}><RotateCcw size={13} /> Voltar pro fluxo</button>
              </>;
            })()}
          </div>
          {!editable && <p className="dash-hint">Este elemento aceita ajuste de estilo, posição e visibilidade.</p>}
        </div>}
      </aside>
    </div>
  </section>;
}
