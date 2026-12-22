import type { Metadata } from "next";
import { LegalPage } from "@/components/legal-page";
import { getLocale } from "@/lib/i18n";
import { termsDocs } from "@/lib/i18n/legal-docs";
import { getMessages } from "@/lib/i18n/messages";

export async function generateMetadata(): Promise<Metadata> {
  return { title: termsDocs[(await getLocale()).lang].title };
}

export default async function TermsPage() {
  const { lang } = await getLocale();
  return <LegalPage doc={termsDocs[lang]} backLabel={getMessages(lang).misc.backHome} />;
}
