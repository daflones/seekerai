"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, CircleEllipsis, Facebook, Instagram, MessageCircle, MessagesSquare, Search, Share2, Youtube } from "lucide-react";
import { Brand } from "./brand";
import type { Messages } from "@/lib/i18n/messages";
import { radarDestination } from "@/lib/onboarding";
import { trackMeta } from "@/lib/meta";

export function WelcomeQuiz({ name, plan, t: tt, autoSearch }: {
  name: string; plan?: string | null; t: Messages["welcome"]; autoSearch: boolean;
}) {
  const ORIGENS = [
    { value: "instagram", label: "Instagram", icon: Instagram },
    { value: "tiktok", label: "TikTok", icon: Share2 },
    { value: "youtube", label: "YouTube", icon: Youtube },
    { value: "google", label: tt.o1, icon: Search },
    { value: "indicacao", label: tt.o2, icon: MessagesSquare },
    { value: "whatsapp", label: "WhatsApp", icon: MessageCircle },
    { value: "facebook", label: "Facebook", icon: Facebook },
    { value: "outro", label: tt.o3, icon: CircleEllipsis },
  ];
  const router = useRouter();
  const [ready, setReady] = useState(false);
  // Cadastro concluído — evento de conversão da campanha. O plano
  // grátis funciona como o período de avaliação do produto.
  useEffect(() => {
    setReady(true);
    trackMeta("CompleteRegistration");
    trackMeta("StartTrial", { content_name: "free-plan" });
  }, []);
  const [origem, setOrigem] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function finish(payload: Record<string, string>) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/onboarding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        setError(tt.errSave);
        setBusy(false);
        return;
      }
      // Plano escolhido na landing segue pro radar — lá a oferta já abre
      // com os botões de pagamento daquele plano.
      router.replace(radarDestination(autoSearch, plan));
    } catch {
      setError(tt.errNet);
      setBusy(false);
    }
  }

  return <div className="welcome-screen">
    <div className="welcome-card">
      <span className="welcome-logo"><Brand /></span>
      <h1>{tt.hi}{name ? `, ${name.split(" ")[0]}` : ""}</h1>

      <div className="welcome-question">
        <strong>{tt.q1} <em>{tt.optional}</em></strong>
        <div className="welcome-grid welcome-grid-4">
          {ORIGENS.map(({ value, label, icon: Icon }) => (
            <button key={value} type="button" disabled={!ready || busy} aria-pressed={origem === value} className={origem === value ? "selected" : ""} onClick={() => setOrigem(value)}>
              <Icon size={20} /><span>{label}</span>
            </button>
          ))}
        </div>
      </div>

      {error && <p role="alert" className="auth-error">{error}</p>}

      <button className="button button-primary welcome-cta" disabled={!ready || busy} onClick={() => void finish(origem ? { origem } : {})}>
        {busy ? tt.going : <>{tt.go} <ArrowRight size={16} /></>}
      </button>
      <button className="text-link welcome-skip" disabled={!ready || busy} onClick={() => void finish({})}>{tt.skip}</button>
    </div>
  </div>;
}
