import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { InnerHeader } from "@/components/inner-header";
import { ReelPlayer } from "@/components/reel-player";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { parseLandingContent, videoSource } from "@/lib/landing-content";
import { getLocale } from "@/lib/i18n";
import { getLandingMessages } from "@/lib/i18n/landing-messages";
import "./howto-ui.css";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const loc = await getLocale();
  const h = getLandingMessages(loc.lang).howto;
  return { title: { absolute: h.metaTitle }, description: h.metaDesc };
}

export default async function ComoFuncionaPage() {
  const loc = await getLocale();
  const h = getLandingMessages(loc.lang).howto;
  const admin = createSupabaseAdminClient();
  const { data } = await admin.from("app_settings")
    .select("value").eq("key", "landing_content").maybeSingle();
  const urls = parseLandingContent(data?.value).video_urls;
  const source = videoSource(urls[loc.lang] ?? "") ?? videoSource(urls.pt ?? "");

  return <div className="inner-page howto-page">
    <InnerHeader label={h.back} />
    <main id="conteudo">
      <section className="howto-hero container">
        <div className="howto-hero-copy">
          <span className="eyebrow">{h.kicker}</span>
          <h1>{h.titleA}<br /><span className="gradient-text">{h.titleB}</span></h1>
          <p>{h.desc}</p>
        </div>
        {source && <div className="howto-stage">
          <span className="howto-aura" aria-hidden="true" />
          <span className="howto-aura howto-aura-2" aria-hidden="true" />
          <ReelPlayer src={source.src} autoPlay t={h} />
        </div>}
      </section>

      <section className="howto-steps container">
        <div className="lp-heading centered">
          <span className="eyebrow">{h.stepsKicker}</span>
          <h2>{h.stepsTitle}</h2>
        </div>
        <div className="howto-step-grid">
          {h.steps.map((step, i) => <article key={step.n} className="howto-step" style={{ "--step-i": i } as React.CSSProperties}>
            <span className="howto-step-num" aria-hidden="true">{step.n}</span>
            <h3>{step.title}</h3>
            <p>{step.desc}</p>
            <span className="howto-step-line" aria-hidden="true" />
          </article>)}
        </div>
      </section>

      <section className="howto-cta container">
        <div className="howto-cta-card">
          <h2>{h.ctaTitle}</h2>
          <p>{h.ctaDesc}</p>
          <Link href="/comecar" className="button button-primary">{h.cta}<ArrowUpRight size={16} /></Link>
        </div>
      </section>
    </main>
  </div>;
}
