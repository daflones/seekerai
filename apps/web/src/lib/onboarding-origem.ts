// Classifica a resposta falada/digitada de "por onde você conheceu".
// Usado no servidor (transcrição em lote) e no navegador (transcrição em
// tempo real), pra que os dois caminhos entendam a mesma coisa.

// Palavras-chave → origem (funciona em qualquer idioma: nomes de
// plataforma são universais; "indicação" cobre amigo/friend/etc).
const ORIGEM_HINTS: [RegExp, string][] = [
  [/insta|instag/, "instagram"],
  [/tiktok|tik tok|tik-tok/, "tiktok"],
  [/youtube|you tube|yt\b/, "youtube"],
  [/google|pesquis|search|recherche|suche|buscad|ricerca|busquei|busca/, "google"],
  [/whats|zap/, "whatsapp"],
  [/facebook|face\b|meta\b/, "facebook"],
  [/indic|amig|friend|recomen|referr|someone|algu[eé]m|bekannt|empfehl|conocid|amico|passaparola|amie|connaiss/, "indicacao"],
];

// Recusa explícita ("não quero falar", "prefiro não", "skip", "nein"…):
// só conta quando nenhuma origem foi reconhecida — "não foi pelo
// Instagram" continua valendo como Instagram.
const SKIP_RE = /n[aã]o\s+(quero|vou|sei|consigo)|prefiro\s+n[aã]o|don'?t\s+(want|wanna)|rather\s+not|no\s+quiero|prefiero\s+no|veux\s+pas|pr[ée]f[èe]re\s+ne\s+pas|nicht\s+(sagen|antworten)|will\s+nicht|non\s+voglio|preferisco\s+no|^(n[aã]o|no|nope|nah|skip|pula|deixa|nein|non|nada)[\s!.]*$/i;

export function classificaOrigem(texto: string): string | null {
  const t = texto.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  for (const [re, o] of ORIGEM_HINTS) if (re.test(t)) return o;
  return null;
}

/** Origem reconhecida, "skip" pra recusa explícita, ou null (texto livre). */
export function origemDaFala(texto: string): string | null {
  return classificaOrigem(texto) ?? (SKIP_RE.test(texto) ? "skip" : null);
}

/** Termos que ajudam o reconhecimento em tempo real a acertar as marcas. */
export const ORIGEM_KEYTERMS = ["Instagram", "TikTok", "YouTube", "Google", "WhatsApp", "Facebook", "SeekerAI"];
