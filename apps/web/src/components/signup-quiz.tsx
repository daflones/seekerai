"use client";

// Quiz pré-cadastro (/comecar): conversa animada (typing + bolhas) que
// coleta nome, idade, dores e objetivo — e já cria a conta no final
// (email + telefone + senha), empurrando direto pro onboarding/radar.
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Eye, EyeOff, Loader2, Send } from "lucide-react";
import { Turnstile } from "./turnstile";
import { Brand } from "./brand";
import { AiOrb } from "./ai-orb";
import { getMessages, type Messages } from "@/lib/i18n/messages";
import { supabaseBrowser } from "@/lib/supabase/browser";
import { trackMeta } from "@/lib/meta";
import { CALLING_CODES } from "@/lib/phone";
import type { Locale } from "@/lib/i18n/shared";

type T = Messages["quiz"];
type Step = "name" | "age" | "dor" | "ajuda" | "objetivo" | "account" | "done";

interface Msg { id: number; role: "bot" | "user"; text: string }

// next dev: Turnstile não funciona em 127.0.0.1 — mesmo bypass do auth-form.
const DEV_NO_CAPTCHA = process.env.NODE_ENV === "development" && process.env.NEXT_PUBLIC_SEEKERAI_E2E_CAPTCHA !== "1";
const DEV_TOKEN = DEV_NO_CAPTCHA ? "dev-sem-captcha" : null;

const PHONE_EXAMPLES: Record<string, string> = {
  US: "(555) 123-4567", CA: "(555) 123-4567", DO: "(555) 123-4567",
  GB: "7700 900123", PT: "912 345 678", ES: "612 345 678",
  FR: "6 12 34 56 78", DE: "151 23456789", IT: "333 1234567",
  MX: "55 1234 5678", AR: "11 2345 6789", CO: "301 234 5678",
  CL: "9 1234 5678", PE: "912 345 678", UY: "94 123 456",
  JP: "90 1234 5678", AU: "412 345 678", NL: "6 12345678",
  BE: "470 12 34 56", CH: "78 123 45 67", AT: "664 123456",
};

const CHOICE: Record<"dor" | "ajuda" | "objetivo", string[]> = {
  dor: ["encontrar_clientes", "criar_sites", "posts_redes", "fechar_vendas", "tempo", "comecar"],
  ajuda: ["achar_leads", "sites_apps", "posts", "mensagens", "copiloto", "tudo"],
  objetivo: ["renda_extra", "primeiro_cliente", "agencia", "escalar"],
};

let seq = 0;

export function SignupQuiz({ plan, loc, t, at, siteKey, available }: {
  plan?: string; loc: Locale; t?: T; at?: Messages["auth"];
  siteKey: string; available: boolean;
}) {
  const tt = t ?? getMessages("pt").quiz;
  const ta = at ?? getMessages("pt").auth;
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [typing, setTyping] = useState(false); // "bot digitando…"
  const [step, setStep] = useState<Step>("name");
  const [input, setInput] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [noSession, setNoSession] = useState(false);
  const [finalErr, setFinalErr] = useState("");
  const [token, setToken] = useState<string | null>(DEV_TOKEN);
  const [epoch, setEpoch] = useState(0);
  const [showPass, setShowPass] = useState(false);
  const [fEmail, setFEmail] = useState("");
  const [fPhone, setFPhone] = useState("");
  const [fPass, setFPass] = useState("");
  const [fPass2, setFPass2] = useState("");
  const [fTerms, setFTerms] = useState(false);
  const [progress, setProgress] = useState(0);
  const answers = useRef({ nome: "", idade: "", dor: "", ajuda: "", objetivo: "" });
  const boxRef = useRef<HTMLDivElement>(null);
  const started = useRef(false);

  const phoneRegion = (loc.region ?? "BR").toUpperCase();
  const phoneCc = CALLING_CODES[phoneRegion] ?? (phoneRegion === "BR" ? "55" : null);
  const phonePlaceholder = phoneRegion === "BR" ? "(11) 99999-9999" : (PHONE_EXAMPLES[phoneRegion] ?? "612 345 678");

  const TOTAL_STEPS = 6;

  useEffect(() => {
    if (plan && plan !== "gratis") trackMeta("AddToCart", { content_name: `plan-${plan}` });
  }, [plan]);

  useEffect(() => {
    const el = boxRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [msgs, typing, step]);

  // Fila de mensagens do bot: typing (dots) → bolha com typewriter.
  function botSay(texts: string[], then?: () => void) {
    const lines = texts.filter(Boolean);
    if (!lines.length) { then?.(); return; }
    setTyping(true);
    let i = 0;
    const next = () => {
      if (i >= lines.length) { setTyping(false); then?.(); return; }
      // Captura o texto ANTES do incremento — o updater do setMsgs só
      // roda no render seguinte, então lines[i] lido lá dentro já viria
      // com o índice incrementado (bolha errada/vazia).
      const text = lines[i];
      const id = ++seq;
      i += 1;
      setMsgs((cur) => [...cur, { id, role: "bot", text }]);
      // Pausa entre bolhas — lê como digitação real.
      setTimeout(() => { setTyping(true); next(); }, 520);
      setTyping(false);
    };
    setTimeout(next, 720);
  }

  function userSay(text: string) {
    setMsgs((cur) => [...cur, { id: ++seq, role: "user", text }]);
  }

  // Introdução: duas mensagens do bot e já pede o nome.
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    botSay([tt.intro1, tt.intro2, tt.qName]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function advance(next: Step, pct: number, bot: string[], then?: () => void) {
    setStep(next);
    setProgress(pct);
    botSay(bot, then);
  }

  function submitText() {
    const v = input.trim();
    if (step === "name") {
      if (v.length < 2) { setErr(tt.nameErr); return; }
      answers.current.nome = v;
      userSay(v);
      setInput(""); setErr("");
      advance("age", 1, [tt.qAge.replace("{name}", v.split(" ")[0])]);
    } else if (step === "age") {
      const n = Number(v);
      if (!/^\d{1,3}$/.test(v) || n < 14 || n > 99) { setErr(tt.ageErr); return; }
      answers.current.idade = v;
      userSay(v);
      setInput(""); setErr("");
      advance("dor", 2, [tt.qDor]);
    }
  }

  function pick(kind: "dor" | "ajuda" | "objetivo", key: string, label: string) {
    answers.current[kind] = key;
    userSay(label);
    if (kind === "dor") advance("ajuda", 3, [tt.qAjuda]);
    else if (kind === "ajuda") advance("objetivo", 4, [tt.qObjetivo]);
    else advance("account", 5, [tt.qFinal]);
  }

  const optLabel = (kind: keyof typeof CHOICE, key: string) =>
    (tt.opts as Record<string, string>)[`${kind}.${key}`] ?? key;

  async function createAccount(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    const digits = fPhone.replace(/\D/g, "");
    if (digits.length < 8 || digits.length > 15) { setFinalErr(ta.phoneInvalid); return; }
    if (fPass.length < 8) { setFinalErr(ta.passMin); return; }
    if (fPass !== fPass2) { setFinalErr(ta.confirmMismatch); return; }
    if (!fTerms) { setFinalErr(ta.termsReq); return; }
    if (!token || !available) { setFinalErr(ta.captchaFirst); return; }
    setBusy(true); setFinalErr("");
    const phone = fPhone.trim().startsWith("+") || !phoneCc ? fPhone.trim() : `+${phoneCc} ${fPhone.trim()}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 25_000);
    try {
      const res = await fetch("/api/auth/signup", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: fEmail, password: fPass, name: answers.current.nome,
          phone, terms: true, marketing: false, captchaToken: token,
          ...(plan ? { plan } : {}),
          quiz: {
            idade: answers.current.idade,
            dor: answers.current.dor,
            ajuda: answers.current.ajuda,
            objetivo: answers.current.objetivo,
            ...(plan ? { plano: plan } : {}),
          },
        }),
        signal: controller.signal,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { setFinalErr(data.error || ta.errGeneric); setBusy(false); return; }
      if (data.redirect) {
        userSay(tt.done);
        setStep("done"); setProgress(6);
        // Dev: a sessão vem no corpo — adotar no client do browser grava
        // o cookie via document.cookie, sem depender do Set-Cookie do
        // fetch (AV/extensão pode interceptar headers em localhost).
        if (DEV_NO_CAPTCHA && data.session?.access_token && data.session?.refresh_token) {
          try {
            await supabaseBrowser()?.auth.setSession({
              access_token: data.session.access_token,
              refresh_token: data.session.refresh_token,
            });
          } catch { /* os cookies gravados no servidor ainda valem */ }
        }
        const target = new URL(data.redirect, window.location.origin);
        window.location.replace(target.href);
        return;
      }
      // signin_required: na prática = conta já existente (confirmação de
      // e-mail fica desligada no projeto). Mostra saída pro login em vez
      // de um "abrindo radar" que nunca resolve.
      setStep("done"); setProgress(6);
      userSay(tt.exists);
      setNoSession(true);
      setBusy(false);
    } catch {
      setFinalErr(ta.errConn); setBusy(false);
    } finally {
      clearTimeout(timer); setToken(DEV_TOKEN); setEpoch((v) => v + 1);
    }
  }

  const textStep = step === "name" || step === "age";

  return <div className="sq-screen">
    <div className="sq-bg" aria-hidden="true"><i /><i /><i /></div>
    <div className="sq-card">
      <header className="sq-head">
        <div className="sq-head-row">
          <Brand />
          <span className="sq-role"><AiOrb size={13} />{tt.role}</span>
        </div>
        <div className="sq-progress" aria-hidden="true">
          <span className="sq-progress-fill" style={{ width: `${(progress / TOTAL_STEPS) * 100}%` }} />
        </div>
      </header>

      <div className="sq-chat" ref={boxRef} aria-live="polite">
        {msgs.map((m) => (
          <div key={m.id} className={`sq-msg sq-${m.role}`}>
            {m.role === "bot" && <AiOrb size={26} />}
            <p>{m.role === "bot" ? <Typewriter text={m.text} /> : m.text}</p>
          </div>
        ))}
        {typing && <div className="sq-msg sq-bot">
          <AiOrb size={26} />
          <p className="sq-dots"><i /><i /><i /></p>
        </div>}
      </div>

      <div className="sq-input">
        {textStep && <form className="sq-ask" onSubmit={(e) => { e.preventDefault(); submitText(); }}>
          <input
            autoFocus
            value={input}
            inputMode={step === "age" ? "numeric" : "text"}
            autoComplete={step === "name" ? "name" : "off"}
            maxLength={step === "age" ? 3 : 80}
            placeholder={step === "name" ? tt.namePh : tt.agePh}
            onChange={(e) => setInput(step === "age" ? e.target.value.replace(/\D/g, "") : e.target.value)}
            aria-label={step === "name" ? tt.namePh : tt.agePh}
          />
          <button type="submit" className="sq-send" aria-label={tt.send}><Send size={16} /></button>
        </form>}

        {(step === "dor" || step === "ajuda" || step === "objetivo") && (
          <div className="sq-opts">
            {CHOICE[step].map((key) => (
              <button key={key} type="button" className="sq-opt" onClick={() => pick(step, key, optLabel(step, key))}>
                {optLabel(step, key)}
              </button>
            ))}
          </div>
        )}

        {step === "account" && (
          <form className="sq-account" onSubmit={createAccount}>
            <input type="email" required autoComplete="email" placeholder={ta.email}
              value={fEmail} onChange={(e) => setFEmail(e.target.value)} maxLength={254} />
            <div className="sq-phone">
              {phoneCc && <span className="sq-phone-cc">+{phoneCc}</span>}
              <input type="tel" required autoComplete="tel" placeholder={phonePlaceholder}
                value={fPhone} maxLength={18} inputMode="tel"
                onChange={(e) => setFPhone(e.target.value.replace(/[^\d ()-]/g, ""))} />
            </div>
            <div className="sq-pass">
              <input type={showPass ? "text" : "password"} required autoComplete="new-password"
                placeholder={ta.password} value={fPass} maxLength={128}
                onChange={(e) => setFPass(e.target.value)} />
              <button type="button" onClick={() => setShowPass(!showPass)}
                aria-label={showPass ? ta.hidePass : ta.showPass}>
                {showPass ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
            <input type="password" required autoComplete="new-password"
              placeholder={ta.confirm} value={fPass2} maxLength={128}
              onChange={(e) => setFPass2(e.target.value)} />
            <label className="sq-terms">
              <input type="checkbox" checked={fTerms} onChange={(e) => setFTerms(e.target.checked)} />
              <span>{ta.termsPre} <Link href="/termos" target="_blank">{ta.termsLink}</Link> {ta.termsAnd} <Link href="/privacidade" target="_blank">{ta.privacyLink}</Link>.</span>
            </label>
            {!available ? <p className="sq-note">{ta.waitConfig}</p>
              : DEV_NO_CAPTCHA ? <p className="sq-note">Modo dev: verificação Turnstile desativada.</p>
              : <Turnstile siteKey={siteKey} action="signup" epoch={epoch} onToken={setToken} />}
            {finalErr && <p className="auth-error" role="alert">{finalErr}</p>}
            <button className="button button-primary sq-go" disabled={!available || !token || busy}>
              {busy ? <Loader2 size={15} className="spin" /> : <CheckCircle2 size={15} />}
              {busy ? tt.creating : tt.createCta} <ArrowRight size={15} />
            </button>
          </form>
        )}

        {step === "done" && (noSession
          ? <p className="sq-done"><Link href="/login" className="sq-login-link">{tt.enterCta} <ArrowRight size={14} /></Link></p>
          : <p className="sq-done"><Loader2 size={15} className="spin" /> {tt.going}</p>)}
        {err && <span className="field-error">{err}</span>}
      </div>
    </div>
  </div>;
}

// Typewriter leve: revela o texto caractere a caractere — leitura de
// "alguém digitando com você" sem travar a thread.
function Typewriter({ text }: { text?: string }) {
  const [n, setN] = useState(0);
  const full = text ?? "";
  useEffect(() => {
    if (n >= full.length) return;
    const t = setTimeout(() => setN((v) => Math.min(full.length, v + 3)), 16);
    return () => clearTimeout(t);
  }, [n, full]);
  if (!full) return null;
  return <>{full.slice(0, n)}{n < full.length && <span className="sq-caret">▌</span>}</>;
}
