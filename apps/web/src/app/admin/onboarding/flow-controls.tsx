"use client";

import { useActionState } from "react";
import { saveFlow } from "./actions";

export function FlowControls({ settings }: { settings: { signup_receptionist: boolean; onboarding_auto_search: boolean } }) {
  const [message, action, pending] = useActionState(saveFlow, "");
  return <form action={action} className="dash-panel flow-controls">
    <h2>Experiência de cadastro</h2>
    <label><input type="checkbox" name="signup_receptionist" defaultChecked={settings.signup_receptionist} />
      Usar recepcionista antes do cadastro</label>
    <p className="dash-hint">Desligado: abre o formulário de cadastro direto. Nas boas-vindas, a única pergunta é como a pessoa conheceu o SeekerAi.</p>
    <label><input type="checkbox" name="onboarding_auto_search" defaultChecked={settings.onboarding_auto_search} />
      Iniciar a primeira busca ao sair das boas-vindas</label>
    <p className="dash-hint">Desligado: o radar abre sem buscar nem gastar créditos.</p>
    <button className="button button-primary" disabled={pending}>{pending ? "Salvando…" : "Salvar preferências"}</button>
    <span role="status">{message}</span>
  </form>;
}
