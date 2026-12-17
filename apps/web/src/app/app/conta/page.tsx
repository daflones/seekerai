import type { Metadata } from "next";
import { requireSession } from "@/lib/auth/session";
import { getLocale } from "@/lib/i18n";
import { getMessages } from "@/lib/i18n/messages";
import { AccountSettings } from "@/components/account-settings";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Minha conta", robots: { index: false } };

export default async function ContaPage() {
  const [{ supabase, user, profile }, loc] = await Promise.all([
    requireSession("/app/conta"), getLocale(),
  ]);
  const msgs = getMessages(loc.lang);
  const t = msgs.account;
  // telefone/documento/serviços não vêm no perfil da sessão — busca direto.
  const { data: row } = await supabase.from("profiles")
    .select("telefone,documento,razao_social,servicos").eq("id", user.id).single();

  return <>
    <span className="eyebrow">{t.eyebrow}</span>
    <h1>{t.title}<span className="gradient-text">.</span></h1>
    <p className="private-intro">{t.intro}</p>
    <AccountSettings
      nome={profile?.nome ?? ""}
      email={user.email ?? ""}
      telefone={(row?.telefone as string | null) ?? null}
      documento={(row?.documento as string | null) ?? null}
      razaoSocial={(row?.razao_social as string | null) ?? null}
      servicos={Array.isArray(row?.servicos) ? row!.servicos as { id: string; nome: string; valor: number }[] : []}
      tc={msgs.contract}
      t={t} />
  </>;
}
