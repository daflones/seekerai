"use client";

import { useActionState } from "react";
import { saveLandingCounter } from "./actions";

export function CounterForm({ metric, actual, displayed }: {
  metric: "sites" | "leads"; actual: number; displayed: number;
}) {
  const [message, action, pending] = useActionState(saveLandingCounter, "");
  return <form action={action} className="cred-row" style={{ flexWrap: "wrap" }}>
    <input type="hidden" name="metric" value={metric} />
    <label htmlFor={`counter-${metric}`} className="cred-name">
      <strong>{metric === "sites" ? "Sites gerados com IA" : "Negócios encontrados"}</strong>
      <small>Na base: {actual.toLocaleString("pt-BR")} · Na landing: {displayed.toLocaleString("pt-BR")}</small>
    </label>
    <input className="cred-num" id={`counter-${metric}`} name="value" type="number"
      min="0" max="999999999" step="1" required defaultValue={displayed} />
    <button className="cred-save" disabled={pending}>{pending ? "Salvando…" : "Salvar"}</button>
    {message && <small role="status">{message}</small>}
  </form>;
}
