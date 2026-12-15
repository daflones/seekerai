/* eslint-disable @next/next/no-img-element -- User-owned site photos load lazily without a new image proxy. */
import Link from "next/link";
import { Check, Compass, ExternalLink, Globe, ImagePlus, Pencil, Radar, Sparkles, Users, Zap } from "lucide-react";
import type { Lang } from "@/lib/i18n/shared";
import { getWorkspaceMessages } from "@/lib/i18n/workspace-messages";
import type { Messages } from "@/lib/i18n/messages";
import type { CSSProperties } from "react";
import { Card } from "./ui/card";
import SpotlightCard from "./ui/spotlight-card";
import { ShineBorder } from "./ui/shine-border";
import { NoiseTexture } from "./ui/noise-texture";

export type DashboardSite = { slug: string; nome: string; hero: string | null; created_at: string };
export type DashboardLead = { id: string; nome: string | null; categoria: string | null; cidade: string | null; status: string; created_at: string };
export type DashboardPipeline = { new: number | null; contact: number | null; proposal: number | null; won: number | null };
export type DashboardFeedItem = { id: string; label: string; meta: string; acc: string };

export function DashboardOverview({ lang, name, t, credits, totalLeads, totalSites, pipeline, sites, leads, feed = [], sitesError = false, leadsError = false }: {
  lang: Lang; name: string; t: Messages["dash"]; credits: number | null; totalLeads: number | null; totalSites: number | null;
  pipeline: DashboardPipeline; sites: DashboardSite[]; leads: DashboardLead[]; feed?: DashboardFeedItem[]; sitesError?: boolean; leadsError?: boolean;
}) {
  const w = getWorkspaceMessages(lang);
  const format = new Intl.NumberFormat(lang);
  const number = (value: number | null) => value === null ? "—" : format.format(value);
  const stats = [
    { label: w.leadTotal, value: totalLeads, Icon: Users, acc: "var(--violet)" },
    { label: w.newLeads, value: pipeline.new, Icon: Radar, acc: "var(--cyan)" },
    { label: w.sitesPublished, value: totalSites, Icon: Globe, acc: "var(--warn2)" },
    { label: w.balance, value: credits, Icon: Zap, acc: "var(--ok)" },
  ];
  const quick = [
    { href: "/app/criar", title: w.createSite, desc: w.createSiteDesc, Icon: Globe, acc: "var(--violet)" },
    { href: "/app/criar?tab=posts", title: w.createPost, desc: w.createPostDesc, Icon: ImagePlus, acc: "var(--cyan)" },
    { href: "/app/criar?tab=creations", title: w.openStudio, desc: w.openStudioDesc, Icon: Sparkles, acc: "var(--warn2)" },
  ];
  const statuses: Record<string, string> = { novo: w.new, contatado: w.contact, respondeu: w.replied, proposta: w.proposal, ganho: w.won, perdido: w.lost };
  const stages = [
    { key: "new", label: w.new, acc: "var(--cyan)" },
    { key: "contact", label: w.contact, acc: "var(--violet-light)" },
    { key: "proposal", label: w.proposal, acc: "var(--warn2)" },
    { key: "won", label: w.won, acc: "var(--ok)" },
  ] as const;
  const maximum = Math.max(1, ...Object.values(pipeline).map(value => value ?? 0));
  return <>
    <div className="ws-dash-heading"><div><span className="eyebrow">{w.home}</span><h1>{t.welcome}, {name || t.welcomeFallback}<span className="gradient-text">.</span></h1><p>{w.overviewIntro}</p></div><Link href="/app/buscar" className="button button-primary"><Compass size={17} />{w.searchNow}</Link></div>
    <div className="ws-dashboard">
      <div className="ws-metrics">{stats.map(({ label, value, Icon, acc }) => <SpotlightCard className="ws-metric" key={label} role="group" aria-label={label} spotlightColor="var(--violet)" intensity={0.12} spotlightSize={240} proximity={0} flare={false} style={{ "--spotlight-card-surface": "var(--panel)", "--spotlight-card-border": "var(--border)", "--spotlight-card-shadow": "var(--card-shadow)" } as CSSProperties}><span className="ws-metric-label">{label}</span><span className="ws-metric-ico" style={{ "--acc": acc } as CSSProperties}><Icon size={19} aria-hidden="true" /></span><strong>{number(value)}</strong></SpotlightCard>)}</div>
      <section className="ws-quick"><h2>{w.quickTitle}</h2><div className="ws-quick-grid">{quick.map(({ href, title, desc, Icon, acc }) => <Link key={href} href={href}><span className="ws-action-icon" style={{ "--acc": acc } as CSSProperties}><Icon size={22} aria-hidden="true" /></span><div><strong>{title}</strong><p>{desc}</p></div></Link>)}</div></section>
      <div className="ws-projects-grid">
        <Card className="ws-panel"><div className="ws-section-heading"><div><h2>{w.recentSites}</h2><p>{w.sitesDesc}</p></div><Link href="/app/criar?tab=creations">{w.viewAll}</Link></div>{sitesError ? <p className="ws-empty" role="status">{w.loadError}</p> : sites.length ? <div className="ws-sites">{sites.slice(0, 2).map(site => <article className="ws-site-card" key={site.slug}>
          <a className="ws-site-art" href={`/site/${site.slug}`} target="_blank" rel="noopener noreferrer" aria-label={`${w.openSite}: ${site.nome}`}>
            {site.hero ? <img src={site.hero} alt={site.nome} width={640} height={400} loading="lazy" decoding="async" /> : <div className="ws-site-placeholder"><Globe size={35} aria-hidden="true" /><strong>{site.nome}</strong></div>}
            <span><Check size={12} aria-hidden="true" />{w.published}</span>
          </a><div className="ws-site-info"><strong>{site.nome}</strong><div><a href={`/site/${site.slug}`} target="_blank" rel="noopener noreferrer">{w.openSite}<ExternalLink size={12} aria-hidden="true" /></a><Link href={`/app/sites/${site.slug}/editar`}><Pencil size={12} aria-hidden="true" />{w.editSite}</Link></div></div>
        </article>)}</div> : <div className="ws-empty"><Globe size={26} aria-hidden="true" /><p>{w.sitesEmpty}</p><Link href="/app/criar" className="button button-glass">{w.createSite}</Link></div>}</Card>
        <Card className="ws-panel"><NoiseTexture frequency={0.65} octaves={2} noiseOpacity={0.35} /><ShineBorder duration={20} shineColor={["var(--violet)", "var(--violet-light)"]} /><div className="ws-section-heading"><div><h2>{w.pipeline}</h2><p>{w.pipelineDesc}</p></div></div><div className="ws-pipeline">{stages.map(stage => <div key={stage.key} className="ws-pipeline-row"><div><span className="ws-pipeline-name"><i style={{ background: stage.acc }} />{stage.label}</span><strong>{number(pipeline[stage.key])}</strong></div><div className="ws-pipeline-track" aria-hidden="true"><span style={{ width: `${(pipeline[stage.key] ?? 0) / maximum * 100}%`, background: stage.acc }} /></div></div>)}</div></Card>
        {feed.length > 0 && <Card className="ws-panel ws-feed"><div className="ws-section-heading"><div><h2>{t.opsTitle}</h2><p>{t.opsRecent}</p></div></div>
          <ul className="ws-feed-list">{feed.map(item => <li key={item.id}><i style={{ background: item.acc }} aria-hidden="true" /><div><strong>{item.label}</strong><small>{item.meta}</small></div></li>)}</ul>
        </Card>}
      </div>
      <Card className="ws-panel"><div className="ws-section-heading"><div><h2>{w.recentLeads}</h2><p>{w.leadDesc}</p></div><Link href="/app/leads">{w.viewAll}</Link></div>{leadsError ? <p className="ws-empty" role="status">{w.loadError}</p> : leads.length ? <table className="ws-data-table"><thead><tr><th scope="col">{w.business}</th><th scope="col" className="ws-table-category">{w.category}</th><th scope="col">{w.status}</th></tr></thead><tbody>{leads.map(lead => <tr key={lead.id}><td><Link href={`/app/leads/${lead.id}`} className="ws-lead-name" aria-label={`${w.openLead}: ${lead.nome ?? w.unknown}`}><span className="ws-lead-avatar" aria-hidden="true">{(lead.nome ?? "?").split(/\s+/).slice(0, 2).map(word => word[0]).join("")}</span><span><strong>{lead.nome ?? w.unknown}</strong>{lead.cidade && <small>{lead.cidade}</small>}</span></Link></td><td className="ws-table-category">{lead.categoria ?? w.unknown}</td><td><span className={`ws-lead-status${lead.status === "ganho" ? " is-won" : ""}`}>{statuses[lead.status] ?? w.unknown}</span></td></tr>)}</tbody></table> : <div className="ws-empty"><Users size={26} aria-hidden="true" /><p>{w.leadsEmpty}</p><Link href="/app/buscar" className="button button-glass">{w.searchNow}</Link></div>}</Card>
    </div>
  </>;
}
