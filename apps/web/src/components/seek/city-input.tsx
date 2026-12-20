"use client";

// Campo "Onde": a pessoa escreve a cidade ("cabo frio") e o Seeker já sabe
// o estado. Vazio = Brasil todo (o Seeker escolhe a melhor região).

import { useEffect, useId, useRef, useState } from "react";
import { Globe2, MapPin, X } from "lucide-react";
import { loadBrCities, searchCities, UF_NAMES, type BrCity } from "@/lib/geo/br-cities";

export function CityInput({
  value,
  onChange,
  onPick,
  placeholder,
  anywhereLabel,
  anywhereHint,
  disabled,
}: {
  /** Texto do campo ("Cabo Frio, RJ" depois de escolher). */
  value: string;
  onChange: (text: string) => void;
  /** Cidade escolhida na lista (null = Brasil todo). */
  onPick: (city: BrCity | null) => void;
  placeholder: string;
  anywhereLabel: string;
  anywhereHint: string;
  disabled?: boolean;
}) {
  const [list, setList] = useState<BrCity[] | null>(null);
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(0);
  const boxRef = useRef<HTMLDivElement | null>(null);
  const id = useId();

  useEffect(() => { void loadBrCities().then(setList).catch(() => setList([])); }, []);
  useEffect(() => {
    const close = (e: PointerEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, []);

  const hits = list ? searchCities(list, value) : [];
  // Primeira opção é sempre "Brasil todo".
  const options: (BrCity | null)[] = [null, ...hits];

  function choose(c: BrCity | null) {
    onChange(c ? c.label : "");
    onPick(c);
    setOpen(false);
  }

  return <div className="seek-city" ref={boxRef}>
    <div className="seek-city-field">
      {value ? <MapPin size={16} aria-hidden="true" /> : <Globe2 size={16} aria-hidden="true" />}
      <input
        role="combobox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={open ? `${id}-o${hi}` : undefined}
        value={value}
        disabled={disabled}
        placeholder={placeholder}
        autoComplete="off"
        spellCheck={false}
        maxLength={80}
        onFocus={() => setOpen(true)}
        onChange={(e) => { onChange(e.target.value); setOpen(true); setHi(e.target.value ? 1 : 0); }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true); setHi((h) => Math.min(options.length - 1, h + 1)); }
          else if (e.key === "ArrowUp") { e.preventDefault(); setHi((h) => Math.max(0, h - 1)); }
          else if (e.key === "Enter" && open) {
            const pick = options[hi] ?? options[1] ?? null;
            if (pick !== undefined && (pick || !value)) { e.preventDefault(); choose(pick); }
            else setOpen(false);
          } else if (e.key === "Escape") setOpen(false);
        }}
      />
      {value && !disabled && <button type="button" className="seek-city-clear" aria-label="Limpar"
        onClick={() => choose(null)}><X size={14} /></button>}
    </div>
    {open && !disabled && <ul className="seek-city-list" id={`${id}-list`} role="listbox">
      {options.map((c, i) => <li key={c ? `${c.nome}|${c.uf}` : "br"} id={`${id}-o${i}`} role="option"
        aria-selected={i === hi} className={i === hi ? "is-hi" : ""}
        onPointerEnter={() => setHi(i)}
        onPointerDown={(e) => { e.preventDefault(); choose(c); }}>
        {c ? <>
          <MapPin size={14} aria-hidden="true" />
          <span><strong>{c.nome}</strong><small>{UF_NAMES[c.uf] ?? c.uf}{c.capital ? " · capital" : ""}</small></span>
          <em>{c.uf}</em>
        </> : <>
          <Globe2 size={14} aria-hidden="true" />
          <span><strong>{anywhereLabel}</strong><small>{anywhereHint}</small></span>
        </>}
      </li>)}
      {list && value.trim().length >= 2 && hits.length === 0 && <li className="seek-city-none">
        Nenhuma cidade com esse nome
      </li>}
    </ul>}
  </div>;
}
