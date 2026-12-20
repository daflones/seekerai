"use client";

import { useState } from "react";

const brl = (n: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 2 }).format(n);

/** Simulador da comissão recorrente: indicados × plano × % = renda mensal. */
export function PartnerSimulator({ pct, plans }: { pct: number; plans: { slug: string; nome: string; preco: number }[] }) {
  const [people, setPeople] = useState(20);
  const [slug, setSlug] = useState(plans.find((p) => p.slug === "pro")?.slug ?? plans[0]?.slug ?? "");
  const plan = plans.find((p) => p.slug === slug) ?? plans[0];
  const monthly = plan ? people * plan.preco * pct : 0;
  return <section className="partner-sim">
    <div className="partner-sim-controls">
      <label>
        <span>Pessoas indicadas</span>
        <strong>{people}</strong>
        <input type="range" min={1} max={200} value={people} onChange={(e) => setPeople(Number(e.target.value))} />
      </label>
      {plans.length > 0 && <div className="partner-sim-plans" role="group" aria-label="Plano dos indicados">
        {plans.map((p) => <button key={p.slug} type="button" aria-pressed={p.slug === slug} onClick={() => setSlug(p.slug)}>
          {p.nome}<small>{brl(p.preco)}/mês</small>
        </button>)}
      </div>}
    </div>
    <div className="partner-sim-out">
      <span>Você receberia</span>
      <strong>{brl(monthly)}<small>/mês</small></strong>
      <em>{brl(monthly * 12)} por ano, sem vender nada além do link</em>
    </div>
  </section>;
}
