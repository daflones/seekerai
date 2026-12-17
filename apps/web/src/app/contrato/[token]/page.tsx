import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getLocale } from "@/lib/i18n";
import { getMessages } from "@/lib/i18n/messages";
import { ContractDoc, type ContractData } from "@/components/contract-doc";
import { ContractActions, ContractPartySign } from "@/components/contract-actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Contrato", robots: { index: false, follow: false } };

export default async function ContratoPublico({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[a-f0-9]{32}$/.test(token)) notFound();
  const admin = createSupabaseAdminClient();
  const { data } = await admin.from("contratos")
    .select("numero,modelo,contratada,contratante,itens,valor_total,moeda,recorrencia_meses,dia_vencimento,inicio,fim,foro,observacoes,status,assinatura_nome,assinatura_img,assinatura_em,contratante_assinatura_nome,contratante_assinatura_img,contratante_assinatura_em,created_at")
    .eq("share_token", token).maybeSingle();
  if (!data) notFound();
  const loc = await getLocale();
  const t = getMessages(loc.lang).contract;

  return (
    <main className="ctr-page">
      <div className="ctr-toolbar no-print">
        <ContractActions t={t} />
      </div>
      <ContractDoc c={data as ContractData} t={t} lang={loc.lang} />
      {data.status !== "cancelado" ? (
        <ContractPartySign token={token} t={t} defaultName={data.contratante?.nome ?? ""}
          done={!!data.contratante_assinatura_em} />
      ) : null}
    </main>
  );
}
