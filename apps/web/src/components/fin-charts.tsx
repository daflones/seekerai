"use client";

import { useState } from "react";
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell,
  Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";

// Paleta no tema do dashboard (violeta/ciano + apoios).
const PALETTE = ["#a879d1", "#6be3cc", "#ffd166", "#ff8fa3", "#7b8cff", "#8de28d", "#f2a35c"];
// Ticks/grid via tokens — legíveis nos temas claro e escuro.
const TICK = "var(--muted)";
const GRID = "color-mix(in srgb, var(--violet) 12%, transparent)";
const AXIS = "color-mix(in srgb, var(--violet) 22%, transparent)";

const brl = (cents: number) =>
  (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const money = (cents: number, cur?: string) =>
  (cents / 100).toLocaleString("pt-BR", {
    style: "currency", currency: (cur ?? "brl").toUpperCase(),
  });

const TIP_STYLE = {
  background: "#150b22",
  border: "1px solid rgba(168,121,209,.35)",
  borderRadius: 10,
  padding: "8px 12px",
  fontSize: 12,
  color: "#f2ecff",
  boxShadow: "0 8px 30px rgba(0,0,0,.45)",
} as const;

export interface RevPoint { label: string; value: number }
export interface FinSlice { name: string; value: number; cur?: string }

/* ---------- Receita por dia (área com faixa 7/30/90d) ---------- */

export function FinRevenueChart({ series }: { series: RevPoint[] }) {
  const [days, setDays] = useState(30);
  const data = series.slice(-days);
  const total = data.reduce((a, d) => a + d.value, 0);
  const every = days <= 7 ? 1 : days <= 30 ? 5 : 12;
  return (
    <div className="fin-chart">
      <div className="fin-chart-head">
        <small>RECEITA POR DIA · {days} DIAS · SOMENTE R$</small>
        <div className="fin-range" role="tablist">
          {[7, 30, 90].map((d) => (
            <button key={d} type="button" className={days === d ? "on" : ""}
              onClick={() => setDays(d)}>{d}d</button>
          ))}
        </div>
        <strong>{brl(total)}</strong>
      </div>
      <div className="fin-chart-box">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 8 }}>
            <defs>
              <linearGradient id="finRev" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#a879d1" stopOpacity={0.55} />
                <stop offset="100%" stopColor="#a879d1" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke={GRID} vertical={false} />
            <XAxis dataKey="label" interval={every - 1} tick={{ fontSize: 10, fill: TICK }}
              tickLine={false} axisLine={{ stroke: AXIS }} />
            <YAxis tick={{ fontSize: 10, fill: TICK }} tickLine={false} axisLine={false}
              width={56} tickFormatter={(v: number) => `R$ ${Math.round(v / 100)}`} />
            <Tooltip contentStyle={TIP_STYLE} cursor={{ stroke: "rgba(168,121,209,.4)" }}
              formatter={(v) => [brl(Number(v)), "Receita"]} labelStyle={{ color: "#c9b8e8" }} />
            <Area type="monotone" dataKey="value" stroke="#a879d1" strokeWidth={2}
              fill="url(#finRev)" />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

/* ---------- Donut de distribuição + legenda ---------- */

export function FinDonut({ items, center, note }: { items: FinSlice[]; center?: string; note?: string }) {
  const total = items.reduce((a, i) => a + i.value, 0);
  return (
    <div className="fin-donut">
      <div className="fin-donut-chart">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={items} dataKey="value" nameKey="name"
              innerRadius="62%" outerRadius="88%" paddingAngle={3}
              stroke="none" cornerRadius={4}>
              {items.map((_, i) => <Cell key={i} fill={PALETTE[i % PALETTE.length]} />)}
            </Pie>
            <Tooltip contentStyle={TIP_STYLE}
              formatter={(v, name, item) => [money(Number(v), (item?.payload as FinSlice | undefined)?.cur), name]} />
          </PieChart>
        </ResponsiveContainer>
        <span className="fin-donut-center">{center ?? money(total, items[0]?.cur)}</span>
      </div>
      <ul className="fin-donut-legend">
        {items.map((it, i) => (
          <li key={it.name}>
            <i style={{ background: PALETTE[i % PALETTE.length] }} />
            <span>{it.name}</span>
            <strong>{money(it.value, it.cur)}</strong>
            <small>{total ? Math.round((it.value / total) * 100) : 0}%</small>
          </li>
        ))}
      </ul>
      {note && <p className="dash-hint fin-donut-note">{note}</p>}
    </div>
  );
}

/* ---------- MRR por plano (barras horizontais) ---------- */

export function FinMrrBars({ items }: { items: FinSlice[] }) {
  return (
    <div className="fin-mrr-bars">
      <ResponsiveContainer width="100%" height={Math.max(96, items.length * 42)}>
        <BarChart data={items} layout="vertical"
          margin={{ top: 0, right: 12, bottom: 0, left: 0 }}>
          <XAxis type="number" hide />
          <YAxis type="category" dataKey="name" width={86}
            tick={{ fontSize: 11, fill: TICK }} tickLine={false} axisLine={false} />
          <Tooltip contentStyle={TIP_STYLE} cursor={{ fill: GRID }}
            formatter={(v, _n, item) => [money(Number(v), (item?.payload as FinSlice | undefined)?.cur), "MRR"]} />
          <Bar dataKey="value" radius={[0, 6, 6, 0]} barSize={18}>
            {items.map((_, i) => <Cell key={i} fill={PALETTE[i % PALETTE.length]} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
