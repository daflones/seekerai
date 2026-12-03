import { BriefcaseBusiness, Building2, MapPin, Radar, ShieldCheck } from "lucide-react";
import type { Messages } from "@/lib/i18n/messages";
import type { Lang } from "@/lib/i18n/shared";
import { getSearchUiMessages } from "@/lib/i18n/search-ui-messages";

export function SearchPageHeading({ t }: { t: Messages["seek"] }) {
  return <header className="seek-page-heading"><div className="seek-page-title"><span className="seek-page-symbol" aria-hidden="true"><Radar size={26} /></span><div><span className="eyebrow">{t.eyebrow}</span><h1>{t.title}<span className="gradient-text">.</span></h1></div></div><p className="private-intro">{t.intro}</p></header>;
}
export function SearchFormHeading({ lang }: { lang: Lang }) {
  const u = getSearchUiMessages(lang);
  return <div className="seek-form-heading"><div><h2>{u.configure}</h2><p>{u.configureDesc}</p></div><span className="seek-data-label"><ShieldCheck size={14} aria-hidden="true" />{u.publicData}</span></div>;
}
export function SearchEmptyState({ lang }: { lang: Lang }) {
  const u = getSearchUiMessages(lang);
  return <section className="seek-start-state"><div className="seek-start-art" aria-hidden="true"><div className="seek-radar"><span /><span /><span /><i /><b /><b /><b /></div></div><div className="seek-start-copy"><span className="seek-start-eyebrow">{u.emptyEyebrow}</span><h2>{u.emptyTitle}</h2><p>{u.emptyDesc}</p><div className="seek-start-steps"><span><BriefcaseBusiness size={14} aria-hidden="true" />{u.emptyService}</span><span><Building2 size={14} aria-hidden="true" />{u.emptyNiche}</span><span><MapPin size={14} aria-hidden="true" />{u.emptyCity}</span></div></div></section>;
}
