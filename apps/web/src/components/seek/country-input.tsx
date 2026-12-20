"use client";

// Campo de país para a busca "Fora do Brasil": a pessoa digita ("port…")
// e escolhe na lista. O nome aparece no idioma dela.

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Flag, X } from "lucide-react";
import { countryList, searchCountries, type Country } from "@/lib/geo/countries";

export function CountryInput({
  lang,
  value,
  onPick,
  placeholder,
  emptyText,
}: {
  lang: string;
  /** País escolhido (código ISO-2) ou null. */
  value: string | null;
  onPick: (country: Country | null) => void;
  placeholder: string;
  emptyText: string;
}) {
  const list = useMemo(() => countryList(lang), [lang]);
  const current = list.find((c) => c.code === value) ?? null;
  const [text, setText] = useState(current?.name ?? "");
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(0);
  const boxRef = useRef<HTMLDivElement | null>(null);
  const id = useId();

  // País trocado por fora (ex.: restaurado da última busca): o texto acompanha.
  useEffect(() => { if (current) setText(current.name); }, [current]);
  useEffect(() => {
    const close = (e: PointerEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) {
        setOpen(false);
        setText(current?.name ?? "");
      }
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [current]);

  const hits = searchCountries(list, text === current?.name ? "" : text);

  function choose(c: Country | null) {
    setText(c?.name ?? "");
    onPick(c);
    setOpen(false);
  }

  return <div className="seek-city" ref={boxRef}>
    <div className="seek-city-field">
      <Flag size={16} aria-hidden="true" />
      <input
        role="combobox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={open && hits.length ? `${id}-o${hi}` : undefined}
        aria-label={placeholder}
        value={text}
        placeholder={placeholder}
        autoComplete="off"
        spellCheck={false}
        maxLength={60}
        onFocus={(e) => { setOpen(true); e.currentTarget.select(); }}
        onChange={(e) => { setText(e.target.value); setOpen(true); setHi(0); }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true); setHi((h) => Math.min(hits.length - 1, h + 1)); }
          else if (e.key === "ArrowUp") { e.preventDefault(); setHi((h) => Math.max(0, h - 1)); }
          else if (e.key === "Enter" && open && hits[hi]) { e.preventDefault(); choose(hits[hi]); }
          else if (e.key === "Escape") { setOpen(false); setText(current?.name ?? ""); }
        }}
      />
      {text && <button type="button" className="seek-city-clear" aria-label="Limpar"
        onClick={() => { setText(""); onPick(null); setOpen(true); }}><X size={14} /></button>}
    </div>
    {open && <ul className="seek-city-list" id={`${id}-list`} role="listbox">
      {hits.map((c, i) => <li key={c.code} id={`${id}-o${i}`} role="option"
        aria-selected={i === hi} className={i === hi ? "is-hi" : ""}
        onPointerEnter={() => setHi(i)}
        onPointerDown={(e) => { e.preventDefault(); choose(c); }}>
        <Flag size={14} aria-hidden="true" />
        <span><strong>{c.name}</strong>{c.nameEn !== c.name && <small>{c.nameEn}</small>}</span>
        <em>{c.code}</em>
      </li>)}
      {hits.length === 0 && <li className="seek-city-none">{emptyText}</li>}
    </ul>}
  </div>;
}
