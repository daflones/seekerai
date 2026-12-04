import type { CardContent } from "./model";

/** Published admin card content, with the effective price supplied by the server. */
export interface OfferPlan {
  slug: string;
  name: string;
  featured: boolean;
  cta: string;
  priceCents: number;
  wasCents: number | null;
  content?: CardContent;
  creditsPerCycle?: number | null;
}
