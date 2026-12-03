import { Bookmark, Check, Globe, Image as ImageIcon, MessageCircle, MousePointer2, Sparkles } from "lucide-react";
import type { LandingMessages } from "@/lib/i18n/landing-messages";
import type { OvBag } from "./landing-experience";
import { ovProps, ovText } from "@/lib/landing-overrides";
import { BentoCard, BentoGrid } from "./landing-bento";

function ToolVisual({ index }: { index: number }) {
  if (index === 0) return <div className="lp-mini-browser"><div className="lp-mini-bar"><i /><i /><i /><span>seekerai.</span></div><div className="lp-mini-site"><span className="lp-mini-overline" /><span className="lp-mini-headline" /><span className="lp-mini-headline short" /><span className="lp-mini-line" /><span className="lp-mini-button" /><div className="lp-mini-site-art"><Sparkles size={32} /></div><span className="lp-mini-edit"><MousePointer2 size={16} /></span></div></div>;
  if (index === 1) return <div className="lp-mini-chat"><div><MessageCircle size={16} /><span className="lp-mini-line" /></div><div><Sparkles size={16} /><span><i /><i /><i /></span></div><span className="lp-mini-chat-check"><Check size={12} /></span></div>;
  if (index === 2) return <div className="lp-mini-board">{[0, 1, 2].map(column => <div key={column}><span className="lp-mini-column-label" />{Array.from({ length: column === 1 ? 2 : 1 }, (_, row) => <div className="lp-mini-task" key={row}><i /><span /><span /></div>)}</div>)}</div>;
  return <div className="lp-mini-studio"><div><ImageIcon size={24} /></div><div><Sparkles size={22} /></div><div><ImageIcon size={24} /></div><span className="lp-mini-studio-chip"><Sparkles size={14} /> IA</span></div>;
}

export function LandingTools({ t, ov, lang, builder }: { t: LandingMessages } & OvBag) {
  const P = (lid: string) => ovProps(ov, lid, builder);
  const T = (lid: string, fallback: string) => ovText(ov, lid, lang, fallback);
  const icons = [Globe, MessageCircle, Bookmark, Sparkles];
  return <section id="recursos" className="lp-section lp-tools-section" {...P("sec:tools")}><div className="container">
    <div className="lp-heading"><span className="eyebrow" {...P("tools.kicker")}>{T("tools.kicker", t.tools.kicker)}</span><h2 {...P("tools.title")}>{T("tools.title", t.tools.title)}</h2></div>
    <BentoGrid>{t.tools.items.map(([title, description], index) => <BentoCard key={index} className={`lp-bento-tool-${index}`} Icon={icons[index]} background={<ToolVisual index={index} />} name={<span {...P(`tools.card${index}.title`)}>{T(`tools.card${index}.title`, title)}</span>} description={<span {...P(`tools.card${index}.desc`)}>{T(`tools.card${index}.desc`, description)}</span>} />)}</BentoGrid>
    <p className="lp-small-note" {...P("tools.note")}>{T("tools.note", t.tools.note)}</p>
  </div></section>;
}
