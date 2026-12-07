"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { ArrowUpRight, CheckCircle2, Eye, EyeOff, LoaderCircle, LockKeyhole } from "lucide-react";
import { Turnstile } from "./turnstile";
import { getMessages, type Messages } from "@/lib/i18n/messages";
import { supabaseBrowser } from "@/lib/supabase/browser";
import { trackMeta } from "@/lib/meta";
import { CALLING_CODES } from "@/lib/phone";

export type AuthMode = "login" | "signup" | "recover" | "password" | "onboarding";
// next dev: Turnstile não funciona em 127.0.0.1 — o servidor também pula a
// verificação só nesse modo (ver /api/auth/[action]). A suíte E2E liga
// NEXT_PUBLIC_SEEKERAI_E2E_CAPTCHA=1 para exercitar o widget real.
const DEV_NO_CAPTCHA = process.env.NODE_ENV === "development" && process.env.NEXT_PUBLIC_SEEKERAI_E2E_CAPTCHA !== "1";
const DEV_TOKEN = DEV_NO_CAPTCHA ? "dev-sem-captcha" : null;
type Fields = { email: string; password: string; confirmPassword: string; name: string; phone: string; terms: boolean; marketing: boolean };

function GoogleMark() {
  return <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
    <path fill="#4285F4" d="M23.5 12.3c0-.9-.1-1.5-.3-2.2H12v4.1h6.5c-.1 1.1-.8 2.7-2.4 3.8l3.7 2.9c2.2-2.1 3.7-5.1 3.7-8.6z" />
    <path fill="#34A853" d="M12 24c3.2 0 5.9-1.1 7.9-2.9l-3.7-2.9c-1 .7-2.4 1.2-4.2 1.2-3.2 0-5.9-2.1-6.8-5.1l-3.9 3C3.4 21.3 7.4 24 12 24z" />
    <path fill="#FBBC05" d="M5.2 14.3c-.2-.7-.4-1.5-.4-2.3s.1-1.6.4-2.3l-4-3.1C.4 8.1 0 10 0 12s.4 3.9 1.2 5.4l4-3.1z" />
    <path fill="#EA4335" d="M12 4.7c1.8 0 3 .8 3.7 1.4l3.3-3.2C17.9 1.1 15.2 0 12 0 7.4 0 3.4 2.7 1.2 6.6l4 3.1C6.1 6.8 8.8 4.7 12 4.7z" />
  </svg>;
}

// Exemplo de número local por país — o DDI vai num chip "+CC" fixo no
// campo, então o gringo digita o número dele sem DDD brasileiro.
const PHONE_EXAMPLES: Record<string, string> = {
  US: "(555) 123-4567", CA: "(555) 123-4567", DO: "(555) 123-4567",
  GB: "7700 900123", PT: "912 345 678", ES: "612 345 678",
  FR: "6 12 34 56 78", DE: "151 23456789", IT: "333 1234567",
  MX: "55 1234 5678", AR: "11 2345 6789", CO: "301 234 5678",
  CL: "9 1234 5678", PE: "912 345 678", UY: "94 123 456",
  JP: "90 1234 5678", AU: "412 345 678", NL: "6 12345678",
  BE: "470 12 34 56", CH: "78 123 45 67", AT: "664 123456",
};

export function AuthForm({ mode, available, siteKey, next, plan, email, t, region }: {
  mode: AuthMode; available: boolean; siteKey: string; next?: string; plan?: string; email?: string;
  t?: Messages["auth"]; region?: string;
}) {
  const tt = t ?? getMessages("pt").auth;
  const { register, handleSubmit, getValues, formState: { errors, isSubmitting } } = useForm<Fields>({
    defaultValues: { email: email || "", terms: false, marketing: false },
  });
  const [token, setToken] = useState<string | null>(DEV_TOKEN);
  const [epoch, setEpoch] = useState(0);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [destination, setDestination] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const profileMode = mode === "signup" || mode === "onboarding";
  const passwordMode = mode === "login" || mode === "signup" || mode === "password";
  const labels = { login: tt.loginBtn, signup: tt.signupBtn, recover: tt.recoverBtn, password: tt.passwordBtn, onboarding: tt.onboardingBtn };
  // DDI do país de acesso: chip "+CC" no campo; se a pessoa já digitar
  // "+", a entrada vale (outro país ou formato internacional explícito).
  // Funil Meta: cadastro aberto via CTA de plano = "adicionou ao carrinho"
  // (escolheu o produto e foi p/ o checkout de conta).
  useEffect(() => {
    if (mode === "signup" && plan && plan !== "gratis") {
      trackMeta("AddToCart", { content_name: `plan-${plan}` });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const phoneRegion = (region ?? "BR").toUpperCase();
  const phoneCc = CALLING_CODES[phoneRegion] ?? (phoneRegion === "BR" ? "55" : null);
  const phonePlaceholder = phoneRegion === "BR" ? "(11) 99999-9999" : (PHONE_EXAMPLES[phoneRegion] ?? "612 345 678");
  const normPhone = (raw: string) => {
    const v = raw.trim();
    return !v || v.startsWith("+") || !phoneCc ? v : `+${phoneCc} ${v}`;
  };

  async function submit(fields: Fields) {
    setError("");
    if (!token || !available) { setError(tt.captchaFirst); return; }
    const body = {
      ...(mode !== "onboarding" && mode !== "password" ? { email: fields.email } : {}),
      ...(passwordMode ? { password: fields.password } : {}),
      ...(profileMode ? { name: fields.name, phone: normPhone(fields.phone), terms: fields.terms, marketing: fields.marketing } : {}),
      ...(mode === "signup" && plan ? { plan } : {}),
      next, captchaToken: token,
    };
    // Timeout no submit: quando a Auth API está instável, o servidor retenta
    // internamente e a requisição leva ~1min — o form parecia travado.
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 25_000);
    try {
      const response = await fetch(`/api/auth/${mode}`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
        signal: controller.signal,
      });
      const data = await response.json();
      if (!response.ok) { setError(data.error || tt.errGeneric); return; }
      if (data.redirect) {
        const target = new URL(data.redirect, window.location.origin);
        if (target.origin !== window.location.origin) throw new Error("redirect");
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
        if (mode === "signup") {
          setMessage(data.signupStatus === "profile_required" ? tt.signupProfile : tt.signupReady);
          setDestination(`${target.pathname}${target.search}${target.hash}`);
        }
        // A document navigation avoids stale RSC/session state after cookie mutations.
        window.location.replace(target.href);
      }
      else setMessage(mode === "signup" ? tt.signupSignIn : data.message || tt.received);
    } catch { setError(tt.errConn); }
    finally { clearTimeout(timer); setToken(DEV_TOKEN); setEpoch((value) => value + 1); }
  }

  if (message) return <div className="auth-success" role="status"><CheckCircle2 size={30} /><h3>{mode === "signup" ? destination ? tt.signupReadyTitle : tt.signupSignInTitle : tt.emailStep}</h3><p>{message}</p><Link href={destination || (mode === "signup" && plan ? `/login?next=${encodeURIComponent(`/app?plano=${plan}`)}` : "/login")} className="button button-primary">{destination ? tt.signupContinue : tt.backLogin} <ArrowUpRight size={16} /></Link></div>;

  const oauthTarget = mode === "signup" && plan ? `/app?plano=${encodeURIComponent(plan)}` : (next || "/app");
  const googleHref = `/api/auth/google?next=${encodeURIComponent(oauthTarget)}`;

  return <form className="auth-form" onSubmit={handleSubmit(submit)} aria-busy={isSubmitting}>
    {(mode === "login" || mode === "signup") && <>
      <a className="google-btn" href={googleHref}>
        <GoogleMark /> <span>{tt.google}</span>
      </a>
      <div className="auth-divider" role="separator"><span>{tt.orDivider}</span></div>
    </>}
    {mode === "onboarding" && email && <p className="auth-account-email">{tt.account}: {email}</p>}
    {profileMode && <>
      <label htmlFor="auth-name">{tt.name}</label>
      <input id="auth-name" autoComplete="name" maxLength={150} aria-invalid={Boolean(errors.name)} {...register("name", { required: tt.nameReq, minLength: { value: 2, message: tt.nameMin } })} />
      {errors.name && <span className="field-error">{errors.name.message}</span>}
      <label htmlFor="auth-phone">{tt.phone}</label>
      <div className="auth-phone">
        {phoneCc && <span className="auth-phone-cc" aria-hidden="true">+{phoneCc}</span>}
        <input id="auth-phone" type="tel" autoComplete="tel" maxLength={30} placeholder={phonePlaceholder} style={phoneCc ? { paddingLeft: 26 + phoneCc.length * 9 } : undefined} aria-invalid={Boolean(errors.phone)} {...register("phone", { required: tt.phoneReq, validate: (value) => /^\+?[\d ()-]+$/.test(value) && value.replace(/\D/g, "").length >= 8 && value.replace(/\D/g, "").length <= 15 || tt.phoneInvalid })} />
      </div>
      {errors.phone && <span className="field-error">{errors.phone.message}</span>}
    </>}
    {mode !== "password" && mode !== "onboarding" && <>
      <label htmlFor="auth-email">{tt.email}</label>
      <input id="auth-email" type="email" autoComplete="email" maxLength={254} required {...register("email", { required: true })} />
    </>}
    {passwordMode && <>
      <label htmlFor="auth-password">{mode === "password" ? tt.newPassword : tt.password}</label>
      <div className="password-field"><input id="auth-password" type={showPassword ? "text" : "password"} autoComplete={mode === "login" ? "current-password" : "new-password"} maxLength={128}
        aria-invalid={Boolean(errors.password)} {...register("password", { required: tt.passReq, minLength: { value: mode === "login" ? 1 : 8, message: tt.passMin } })} />
        <button type="button" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? tt.hidePass : tt.showPass}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></div>
      {errors.password && <span className="field-error">{errors.password.message}</span>}
      {mode !== "login" && <><small className="auth-field-hint">{tt.passHint}</small><label htmlFor="auth-confirm">{tt.confirm}</label><input id="auth-confirm" type="password" autoComplete="new-password" maxLength={128} {...register("confirmPassword", { required: tt.confirmReq, validate: (value) => value === getValues("password") || tt.confirmMismatch })} />{errors.confirmPassword && <span className="field-error">{errors.confirmPassword.message}</span>}</>}
    </>}
    {mode === "login" && <Link href="/recuperar-senha" className="forgot-password">{tt.forgot}</Link>}
    {profileMode && <div className="auth-consents"><label><input type="checkbox" {...register("terms", { required: tt.termsReq })} /><span>{tt.termsPre} <Link href="/termos" target="_blank">{tt.termsLink}</Link> {tt.termsAnd} <Link href="/privacidade" target="_blank">{tt.privacyLink}</Link>.</span></label>{errors.terms && <span className="field-error">{errors.terms.message}</span>}<label><input type="checkbox" {...register("marketing")} /><span>{tt.marketing}</span></label></div>}
    {!available ? <div className="auth-notice"><LockKeyhole size={17} /><span>{tt.waitConfig}</span></div>
      : DEV_NO_CAPTCHA ? <p className="auth-field-hint">Modo dev: verificação Turnstile desativada.</p>
      : <Turnstile siteKey={siteKey} action={mode} epoch={epoch} onToken={setToken} />}
    {error && <p className="auth-error" role="alert">{error}</p>}
    <button className="button button-primary" disabled={!available || !token || isSubmitting}>{isSubmitting ? <LoaderCircle size={16} className="spin" /> : <LockKeyhole size={15} />}{isSubmitting ? tt.wait : labels[mode]}<ArrowUpRight size={15} /></button>
    <p className="auth-secure-note">{tt.secureNote}</p>
    {mode === "login" && <p className="secondary-auth-link">{tt.noAccount} <Link href="/comecar">{tt.createAccount}</Link></p>}
    {mode === "signup" && <p className="secondary-auth-link">{tt.hasAccount} <Link href="/login">{tt.signIn}</Link></p>}
    {mode === "recover" && <Link href="/login" className="secondary-auth-link">{tt.backLogin}</Link>}
  </form>;
}
