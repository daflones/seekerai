import { z } from "zod";

const email = z.string().trim().email("Informe um e-mail válido.").max(254).transform((value) => value.toLowerCase());
const password = z.string().min(8, "Use pelo menos 8 caracteres.").max(128, "Use no máximo 128 caracteres.");
const captchaToken = z.string().min(1, "Conclua a verificação de segurança.").max(2048);
const profile = {
  name: z.string().trim().min(2, "Informe seu nome.").max(150),
  phone: z.string().trim().regex(/^[+\d ()-]{8,30}$/, "Informe um telefone válido.")
    .refine((value) => { const digits = value.replace(/\D/g, "").length; return digits >= 8 && digits <= 15; }, "Informe um telefone válido."),
  terms: z.literal(true, { error: "Aceite os Termos e a Política de Privacidade." }),
  marketing: z.boolean().default(false),
};

export const loginSchema = z.object({ email, password: z.string().min(1).max(128), captchaToken, next: z.string().max(500).optional() });
export const signupSchema = z.object({
  email, password, captchaToken, ...profile,
  plan: z.enum(["gratis", "essencial", "pro", "king"]).optional(),
  // Quiz pré-cadastro (/comecar): chaves fixas (idade/dor/ajuda/objetivo)
  // com valores curtos — o admin lê o jsonb direto.
  quiz: z.record(z.string().max(30), z.string().max(200)).optional(),
});
export const recoverySchema = z.object({ email, captchaToken });
export const passwordSchema = z.object({ password, captchaToken });
export const onboardingSchema = z.object({ ...profile, captchaToken, next: z.string().max(500).optional() });

export function safeNext(value: string | null | undefined): string {
  if (!value || /[\\\u0000-\u001f]/.test(value)) return "/app";
  try {
    const url = new URL(value, "https://safe.invalid");
    if (url.origin !== "https://safe.invalid") return "/app";
    if (![ "/app", "/admin" ].some((base) => url.pathname === base || url.pathname.startsWith(`${base}/`))) return "/app";
    return `${url.pathname}${url.search}`;
  } catch { return "/app"; }
}

// O app responde por mais de um domínio (seekerai.digital pra gringa,
// seekerai.com.br pro Brasil). A canônica continua NEXT_PUBLIC_APP_URL;
// os espelhos aceitos vivem em APP_EXTRA_ORIGINS + o domínio BR fixo.
function extraOrigins(): Set<string> {
  const list = (process.env.APP_EXTRA_ORIGINS ?? "https://seekerai.com.br,https://www.seekerai.com.br")
    .split(",").map((o) => o.trim()).filter(Boolean);
  const out = new Set<string>();
  for (const o of list) {
    try { if (new URL(o).protocol === "https:") out.add(new URL(o).origin); } catch { /* ignora */ }
  }
  return out;
}

export function allowedOrigin(origin: string | null): boolean {
  if (!origin) return false;
  try {
    const candidate = new URL(origin);
    const canonical = process.env.NEXT_PUBLIC_APP_URL;
    if (canonical && candidate.origin === new URL(canonical).origin) return true;
    if (process.env.NODE_ENV === "production") return extraOrigins().has(candidate.origin);
    // Fora de produção: qualquer porta de loopback (dev server, previews/proxies locais).
    return candidate.protocol === "http:" && ["localhost", "127.0.0.1"].includes(candidate.hostname);
  } catch { return false; }
}

export function callbackOrigin(requestOrigin: string): string {
  // Sessão por domínio: quem entra pelo .com.br volta pro .com.br —
  // cookie e redirect ficam no host que o usuário acessou.
  if (allowedOrigin(requestOrigin)) return new URL(requestOrigin).origin;
  const canonical = process.env.NEXT_PUBLIC_APP_URL;
  if (!canonical || new URL(canonical).protocol !== "https:") throw new Error("URL pública HTTPS não configurada.");
  return new URL(canonical).origin;
}
