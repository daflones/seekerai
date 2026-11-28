// Presets de post prontos — a pessoa escolhe o formato e o tema, a IA
// escreve a copy com os dados do lead. Labels i18n vivem em messages.ts
// (lead.posts.presets.*); a instrução interna vai em inglês pro modelo
// (a saída sai no idioma do lead via system prompt).

export const POST_PRESETS = [
  "promo_semana",
  "oferta_dia",
  "happy_hour",
  "novidade",
  "servico_destaque",
  "bastidores",
  "depoimento",
  "dica",
  "livre",
] as const;

export type PostPreset = (typeof POST_PRESETS)[number];
export type PostFormat = "feed" | "portrait" | "carousel";

export const POST_FORMATS: PostFormat[] = ["feed", "portrait", "carousel"];

const PRESET_BRIEF: Record<PostPreset, string> = {
  promo_semana: "promotion of the week — one strong offer with urgency",
  oferta_dia: "flash offer for today only — scarcity and a clear call to act now",
  happy_hour: "happy hour / special hours invite — relaxed tone, when and why to come",
  novidade: "big announcement — something new arrived (product, service, space, menu)",
  servico_destaque: "spotlight on one flagship service — what it is, for whom, why this place",
  bastidores: "behind the scenes — craft, team at work, process; human and close",
  depoimento: "customer testimonial style — social proof framing, result delivered",
  dica: "useful niche tip — teaches something quick that positions the business as expert",
  livre: "",
};

export function postBriefFor(preset: PostPreset | undefined): string {
  return preset ? PRESET_BRIEF[preset] ?? "" : "";
}
