// Textos novos do onboarding redesenhado (trilha de progresso, estados do
// microfone ao vivo, montagem do arsenal e encerramento). Ficam aqui, fora
// do onboarding-i18n, pra não mexer nos roteiros de narração.
import type { OnbLang } from "@/lib/onboarding-i18n";

export type UxStrings = {
  rail: [string, string, string, string];
  micAsking: string; micListening: string; micWaiting: string; micHeard: string;
  micTapToTalk: string; micBlocked: string; liveHint: string;
  stepOf: (i: number, n: number) => string;
  kitTitle: string; kitFonts: string; postsTitle: string;
  siteBuilding: string; siteLive: string; siteReadyIn: (s: number) => string;
  siteNotDemo: string; msgTyping: string;
  finishEyebrow: string; finishDone: [string, string, string]; bonusReady: (n: number) => string;
  creditsEyebrow: string;
};

const pt: UxStrings = {
  rail: ["Boas-vindas", "Você", "Tour", "Pronto"],
  micAsking: "Liberando o microfone…", micListening: "Pode falar, estou ouvindo", micWaiting: "O microfone abre quando eu terminar de falar",
  micHeard: "Entendi", micTapToTalk: "Toque para falar", micBlocked: "Microfone bloqueado. Toque numa opção ou escreva.",
  liveHint: "Sua fala aparece aqui, ao vivo",
  stepOf: (i, n) => `Etapa ${i} de ${n}`,
  kitTitle: "Brand Kit", kitFonts: "Oswald · Poppins", postsTitle: "Posts prontos",
  siteBuilding: "Montando o site", siteLive: "No ar", siteReadyIn: (s) => `pronto em ${s}s`,
  siteNotDemo: "Site pronto, não é demonstração", msgTyping: "Mensagem gerada pela IA",
  finishEyebrow: "Tudo pronto",
  finishDone: ["Radar de oportunidades", "CRM de leads", "Arsenal da IA"],
  bonusReady: (n) => `+${n} créditos já estão na sua conta`,
  creditsEyebrow: "Presente de boas-vindas",
};
const en: UxStrings = {
  rail: ["Welcome", "You", "Tour", "Ready"],
  micAsking: "Opening the microphone…", micListening: "Go ahead, I'm listening", micWaiting: "The mic opens when I finish talking",
  micHeard: "Got it", micTapToTalk: "Tap to talk", micBlocked: "Microphone blocked. Tap an option or type.",
  liveHint: "What you say shows up here, live",
  stepOf: (i, n) => `Step ${i} of ${n}`,
  kitTitle: "Brand Kit", kitFonts: "Oswald · Poppins", postsTitle: "Ready-made posts",
  siteBuilding: "Building the website", siteLive: "Live", siteReadyIn: (s) => `ready in ${s}s`,
  siteNotDemo: "A finished website, not a demo", msgTyping: "AI-generated message",
  finishEyebrow: "All set",
  finishDone: ["Opportunity radar", "Leads CRM", "AI arsenal"],
  bonusReady: (n) => `+${n} credits are already in your account`,
  creditsEyebrow: "Welcome gift",
};
const es: UxStrings = {
  rail: ["Bienvenida", "Tú", "Tour", "Listo"],
  micAsking: "Abriendo el micrófono…", micListening: "Habla, te escucho", micWaiting: "El micrófono se abre cuando termine de hablar",
  micHeard: "Entendido", micTapToTalk: "Toca para hablar", micBlocked: "Micrófono bloqueado. Toca una opción o escribe.",
  liveHint: "Lo que dices aparece aquí, en vivo",
  stepOf: (i, n) => `Paso ${i} de ${n}`,
  kitTitle: "Brand Kit", kitFonts: "Oswald · Poppins", postsTitle: "Posts listos",
  siteBuilding: "Armando el sitio", siteLive: "En línea", siteReadyIn: (s) => `listo en ${s}s`,
  siteNotDemo: "Sitio listo, no es una demo", msgTyping: "Mensaje generado por IA",
  finishEyebrow: "Todo listo",
  finishDone: ["Radar de oportunidades", "CRM de leads", "Arsenal de la IA"],
  bonusReady: (n) => `+${n} créditos ya están en tu cuenta`,
  creditsEyebrow: "Regalo de bienvenida",
};
const fr: UxStrings = {
  rail: ["Bienvenue", "Vous", "Visite", "Prêt"],
  micAsking: "Ouverture du micro…", micListening: "Allez-y, je vous écoute", micWaiting: "Le micro s'ouvre quand j'ai fini de parler",
  micHeard: "Compris", micTapToTalk: "Touchez pour parler", micBlocked: "Micro bloqué. Touchez une option ou écrivez.",
  liveHint: "Ce que vous dites s'affiche ici, en direct",
  stepOf: (i, n) => `Étape ${i} sur ${n}`,
  kitTitle: "Brand Kit", kitFonts: "Oswald · Poppins", postsTitle: "Posts prêts",
  siteBuilding: "Création du site", siteLive: "En ligne", siteReadyIn: (s) => `prêt en ${s}s`,
  siteNotDemo: "Un site prêt, pas une démo", msgTyping: "Message généré par l'IA",
  finishEyebrow: "Tout est prêt",
  finishDone: ["Radar d'opportunités", "CRM de leads", "Arsenal de l'IA"],
  bonusReady: (n) => `+${n} crédits sont déjà sur votre compte`,
  creditsEyebrow: "Cadeau de bienvenue",
};
const de: UxStrings = {
  rail: ["Willkommen", "Du", "Tour", "Fertig"],
  micAsking: "Mikrofon wird geöffnet…", micListening: "Sprich, ich höre zu", micWaiting: "Das Mikrofon öffnet sich, wenn ich fertig bin",
  micHeard: "Verstanden", micTapToTalk: "Zum Sprechen tippen", micBlocked: "Mikrofon blockiert. Tippe eine Option an oder schreibe.",
  liveHint: "Was du sagst, erscheint hier live",
  stepOf: (i, n) => `Schritt ${i} von ${n}`,
  kitTitle: "Brand Kit", kitFonts: "Oswald · Poppins", postsTitle: "Fertige Posts",
  siteBuilding: "Website wird gebaut", siteLive: "Online", siteReadyIn: (s) => `fertig in ${s}s`,
  siteNotDemo: "Fertige Website, keine Demo", msgTyping: "KI-generierte Nachricht",
  finishEyebrow: "Alles bereit",
  finishDone: ["Chancen-Radar", "Lead-CRM", "KI-Arsenal"],
  bonusReady: (n) => `+${n} Credits sind schon auf deinem Konto`,
  creditsEyebrow: "Willkommensgeschenk",
};
const it: UxStrings = {
  rail: ["Benvenuto", "Tu", "Tour", "Pronto"],
  micAsking: "Apro il microfono…", micListening: "Parla, ti ascolto", micWaiting: "Il microfono si apre quando finisco di parlare",
  micHeard: "Capito", micTapToTalk: "Tocca per parlare", micBlocked: "Microfono bloccato. Tocca un'opzione o scrivi.",
  liveHint: "Quello che dici appare qui, dal vivo",
  stepOf: (i, n) => `Passo ${i} di ${n}`,
  kitTitle: "Brand Kit", kitFonts: "Oswald · Poppins", postsTitle: "Post pronti",
  siteBuilding: "Sto creando il sito", siteLive: "Online", siteReadyIn: (s) => `pronto in ${s}s`,
  siteNotDemo: "Sito pronto, non una demo", msgTyping: "Messaggio generato dall'IA",
  finishEyebrow: "Tutto pronto",
  finishDone: ["Radar di opportunità", "CRM dei lead", "Arsenale dell'IA"],
  bonusReady: (n) => `+${n} crediti sono già sul tuo conto`,
  creditsEyebrow: "Regalo di benvenuto",
};

export const UX: Record<OnbLang, UxStrings> = { pt, en, es, fr, de, it };
