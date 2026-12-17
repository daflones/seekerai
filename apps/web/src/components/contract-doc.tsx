import type { Messages } from "@/lib/i18n/messages";

export interface ContractItem { nome: string; descricao?: string; valor: number; qtd: number; recorrente?: boolean; }
export interface ContractParty { nome: string; documento?: string | null; endereco?: string | null; cidade?: string | null; uf?: string | null; razao_social?: string | null; }
export interface ContractData {
  id?: string;
  share_token?: string;
  numero: string;
  modelo: "avulso" | "recorrente";
  contratada: ContractParty;
  contratante: ContractParty;
  itens: ContractItem[];
  valor_total: number;
  moeda: string;
  recorrencia_meses: number | null;
  dia_vencimento: number | null;
  inicio: string;
  fim: string | null;
  foro: string | null;
  observacoes: string | null;
  status: string;
  assinatura_nome: string | null;
  assinatura_img: string | null;
  assinatura_em: string | null;
  contratante_assinatura_nome?: string | null;
  contratante_assinatura_img?: string | null;
  contratante_assinatura_em?: string | null;
  created_at: string;
}

function tpl(s: string, vars: Record<string, string | number>) {
  return s.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ""));
}

export function fmtMoney(v: number, moeda = "BRL") {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: moeda }).format(v);
}

function fmtDate(iso: string | null | undefined) {
  if (!iso) return "—";
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00` : iso);
  return d.toLocaleDateString("pt-BR");
}

function docLabel(doc?: string | null) {
  const d = (doc ?? "").replace(/\D/g, "");
  if (d.length === 14) return `CNPJ ${d.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, "$1.$2.$3/$4-$5")}`;
  if (d.length === 11) return `CPF ${d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4")}`;
  return "";
}

function partyLine(p: ContractParty) {
  const nome = p.razao_social || p.nome;
  const parts = [`<b>${esc(nome)}</b>`];
  const d = docLabel(p.documento);
  if (d) parts.push(esc(d));
  if (p.endereco) parts.push(esc(p.endereco));
  const cu = [p.cidade, p.uf].filter(Boolean).join("/");
  if (cu) parts.push(esc(cu));
  return parts.join(", ");
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Documento do contrato — mesmo render p/ dono e link público. */
export function ContractDoc({ c, t, lang = "pt" }: { c: ContractData; t: Messages["contract"]; lang?: string }) {
  const recorrente = c.modelo === "recorrente";
  // Em recorrente, valor_total = mensalidade. O avulso (itens marcados
  // como pagamento único) sai da lista de itens — contratos antigos sem
  // o flag recorrente contam todos como mensais.
  const mensal = recorrente ? c.valor_total : 0;
  const unico = recorrente
    ? c.itens.filter((i) => i.recorrente === false).reduce((a, i) => a + i.valor * i.qtd, 0) : 0;
  const total = recorrente ? fmtMoney(mensal, c.moeda) : fmtMoney(c.valor_total, c.moeda);
  const totalGeral = recorrente && c.recorrencia_meses
    ? fmtMoney(mensal * c.recorrencia_meses + unico, c.moeda) : total;
  const inicio = fmtDate(c.inicio);
  const fim = fmtDate(c.fim);
  const quando = c.assinatura_em ? new Date(c.assinatura_em).toLocaleString("pt-BR") : "";

  return (
    <div className="ctr-doc">
      <header className="ctr-head">
        <div className="ctr-brand">SeekerAI</div>
        <h1>{t.docTitle}</h1>
        <p className="ctr-meta">{tpl(t.docNum, { num: c.numero })} · {tpl(t.docDate, { data: fmtDate(c.created_at) })}</p>
      </header>

      <section>
        <h2>{t.parties}</h2>
        <p><b>{t.contratadaL}:</b> <span dangerouslySetInnerHTML={{ __html: partyLine(c.contratada) }} /></p>
        <p><b>{t.contratanteL}:</b> <span dangerouslySetInnerHTML={{ __html: partyLine(c.contratante) }} /></p>
      </section>

      <section>
        <h2>{t.cObj}</h2>
        <p>{c.modelo === "recorrente" ? t.objRec : t.objAvulso}</p>
        <table className="ctr-items">
          <thead><tr><th>{t.colItem}</th><th>{t.colQty}</th><th>{t.colVal}</th></tr></thead>
          <tbody>
            {c.itens.map((i, k) => (
              <tr key={k}>
                <td>{i.nome}{i.descricao ? <small> — {i.descricao}</small> : null}</td>
                <td>{i.qtd}</td>
                <td>{fmtMoney(i.valor * i.qtd, c.moeda)}{recorrente && i.recorrente !== false ? t.perMonth : ""}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            {recorrente && unico > 0 ? <>
              <tr><td colSpan={2}><b>{t.totMonth}</b></td>
                <td><b>{fmtMoney(mensal, c.moeda)}{t.perMonth}</b></td></tr>
              <tr><td colSpan={2}><b>{t.totOnce}</b></td>
                <td><b>{fmtMoney(unico, c.moeda)}</b></td></tr>
            </> : (
              <tr><td colSpan={2}><b>{t.totalL}</b></td>
                <td><b>{total}{recorrente ? t.perMonth : ""}</b></td></tr>
            )}
          </tfoot>
        </table>
      </section>

      <section>
        <h2>{t.cPrice}</h2>
        <p>{c.modelo === "recorrente"
          ? unico > 0
            ? tpl(t.priceRecMixed, {
              mensal: total, meses: c.recorrencia_meses ?? "",
              totalRec: fmtMoney(mensal * (c.recorrencia_meses ?? 1), c.moeda),
              unico: fmtMoney(unico, c.moeda), totalGeral, dia: c.dia_vencimento ?? 10,
            })
            : tpl(t.priceRec, { total, meses: c.recorrencia_meses ?? "", totalGeral, dia: c.dia_vencimento ?? 10 })
          : tpl(t.priceAvulso, { total })}</p>
      </section>

      <section>
        <h2>{t.cTerm}</h2>
        <p>{c.modelo === "recorrente" ? tpl(t.termRec, { inicio, fim }) : tpl(t.termAvulso, { inicio })}</p>
      </section>

      <section>
        <h2>{t.cOb}</h2>
        <p>4.1 {t.ob1}</p>
        <p>4.2 {t.ob2}</p>
        <p>4.3 {t.ob3}</p>
      </section>

      <section><h2>{t.cResc}</h2><p>{t.rescBody}</p></section>
      <section><h2>{t.cForo}</h2><p>{tpl(t.foroBody, { foro: c.foro || "—" })}</p></section>

      {c.observacoes ? <section><h2>{t.obsL}</h2><p>{c.observacoes}</p></section> : null}

      <section className="ctr-sign">
        <p>{t.signTitle}</p>
        <p className="ctr-place">{c.contratante.cidade || ""} {c.contratante.uf ? `/ ${c.contratante.uf}` : ""}, {fmtDate(c.assinatura_em ?? c.inicio)}</p>
        <div className="ctr-sign-grid">
          <div className="ctr-sign-box">
            {c.assinatura_img ? <img src={c.assinatura_img} alt="assinatura" className="ctr-sign-img" /> : null}
            <div className="ctr-sign-line" />
            <b>{t.signUs}</b>
            <small>{c.assinatura_nome || c.contratada.nome}</small>
            {c.assinatura_em ? <small className="ctr-signed">{tpl(t.signedAt, { quando, nome: c.assinatura_nome ?? "" })}</small> : null}
          </div>
          <div className="ctr-sign-box">
            {c.contratante_assinatura_img ? <img src={c.contratante_assinatura_img} alt="assinatura" className="ctr-sign-img" /> : null}
            <div className="ctr-sign-line" />
            <b>{t.signHirer}</b>
            <small>{c.contratante_assinatura_nome || c.contratante.nome}</small>
            {c.contratante_assinatura_em ? (
              <small className="ctr-signed">
                {tpl(t.signedAt, {
                  quando: new Date(c.contratante_assinatura_em).toLocaleString("pt-BR"),
                  nome: c.contratante_assinatura_nome ?? "",
                })}
              </small>
            ) : null}
          </div>
        </div>
      </section>
    </div>
  );
}
