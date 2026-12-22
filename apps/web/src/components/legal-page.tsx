import Link from "next/link";
import type { ReactNode } from "react";
import type { LegalDoc } from "@/lib/i18n/legal-docs";
import { InnerHeader } from "./inner-header";

/** Troca [texto](url) por link; o resto é texto puro. */
function withLinks(body: string): ReactNode[] {
  return body.split(/(\[[^\]]+\]\([^)]+\))/g).map((part, i) => {
    const m = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(part);
    if (!m) return part;
    return m[2].startsWith("/")
      ? <Link key={i} href={m[2]}>{m[1]}</Link>
      : <a key={i} href={m[2]} target="_blank" rel="noopener noreferrer">{m[1]}</a>;
  });
}

export function LegalPage({ doc, backLabel }: { doc: LegalDoc; backLabel: string }) {
  return <div className="inner-page"><InnerHeader label={backLabel} /><main id="conteudo" className="container legal-content">
    <span className="eyebrow">{doc.eyebrow}</span><h1>{doc.title}</h1>
    <p className="legal-intro">{doc.intro}</p>
    {doc.sections.map(([title, body]) => <section key={title}><h2>{title}</h2><p>{withLinks(body)}</p></section>)}
  </main></div>;
}
