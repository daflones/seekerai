import type { Metadata } from "next";
import { requireSession } from "@/lib/auth/session";
import { readFlowSettings } from "@/lib/onboarding-settings";
import { FlowControls } from "./flow-controls";
import { TourControls } from "./tour-controls";
import { ClipboardList, MessageCircle, UserCheck, UserX, Users } from "lucide-react";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Onboarding", robots: { index: false, follow: false } };

// Mesmos values do WelcomeQuiz — o que vem no jsonb é a chave, aqui vira rótulo.
const ORIGENS: Record<string, string> = {
  instagram: "Instagram", tiktok: "TikTok", youtube: "YouTube",
  google: "Pesquisa no Google", indicacao: "Indicação de amigos",
  whatsapp: "WhatsApp", facebook: "Facebook", outro: "Outro",
};
const DIFICULDADES: Record<string, string> = {
  encontrar_clientes: "Encontrar clientes",
  o_que_oferecer: "Saber o que oferecer",
  primeira_mensagem: "Primeira mensagem",
  converter: "Converter leads em vendas",
  portfolio: "Portfólio que passa confiança",
  organizar: "Organizar contatos",
  outra: "Outra coisa",
};

// Mesmos values do SignupQuiz (/comecar) — chave estável → rótulo no admin.
const DORES: Record<string, string> = {
  encontrar_clientes: "Achar clientes", criar_sites: "Criar sites",
  posts_redes: "Posts pras redes", fechar_vendas: "Responder e fechar vendas",
  tempo: "Falta de tempo", comecar: "Começando do zero",
};
const AJUDAS: Record<string, string> = {
  achar_leads: "Encontrar clientes", sites_apps: "Criar sites e apps",
  posts: "Posts e imagens com IA", mensagens: "Mensagens de venda",
  copiloto: "Fechar no WhatsApp", tudo: "Pacote completo",
};
const OBJETIVOS: Record<string, string> = {
  renda_extra: "Renda extra", primeiro_cliente: "Primeiro cliente",
  agencia: "Própria agência", escalar: "Escalar o que vende",
};

interface Row {
  id: string; nome: string; telefone: string | null;
  answers: QuizRow["quiz"] & { origem?: string; dificuldade?: string };
  vistoEm: string; cadastro: string;
}

interface QuizRow {
  id: string; nome: string; telefone: string | null; cadastro: string;
  quiz: { idade?: string; dor?: string; ajuda?: string; objetivo?: string; plano?: string };
  quizEm: string | null;
}

const fmtData = (iso: string) =>
  new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })
    .format(new Date(iso));

function dist(rows: Row[], key: "origem" | "dificuldade") {
  const counts = new Map<string, number>();
  for (const r of rows) {
    const v = key === "dificuldade" ? r.answers.dor ?? r.answers.dificuldade : r.answers.origem;
    if (v) counts.set(v, (counts.get(v) ?? 0) + 1);
  }
  const total = [...counts.values()].reduce((a, b) => a + b, 0);
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([k, n]) => ({
      label: (key === "origem" ? ORIGENS[k] : DORES[k] ?? DIFICULDADES[k]) ?? k,
      n, pct: total ? Math.round((n / total) * 100) : 0,
    }));
}

function distQuiz(rows: QuizRow[], key: "dor" | "ajuda" | "objetivo") {
  const labels = { dor: DORES, ajuda: AJUDAS, objetivo: OBJETIVOS }[key];
  const counts = new Map<string, number>();
  for (const r of rows) {
    const v = r.quiz[key];
    if (v) counts.set(v, (counts.get(v) ?? 0) + 1);
  }
  const total = [...counts.values()].reduce((a, b) => a + b, 0);
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([k, n]) => ({ label: labels[k] ?? k, n, pct: total ? Math.round((n / total) * 100) : 0 }));
}

export default async function AdminOnboardingPage() {
  const { supabase } = await requireSession("/admin/onboarding", { admin: true });

  const [{ data: rows }, { data: quizRows }, { count: totalUsers }, settings] = await Promise.all([
    supabase.from("profiles")
      .select("id,nome,telefone,onboarding_answers,onboarding_visto_em,created_at")
      .not("onboarding_visto_em", "is", null)
      .order("onboarding_visto_em", { ascending: false })
      .limit(500),
    supabase.from("profiles")
      .select("id,nome,telefone,signup_quiz,signup_quiz_em,created_at")
      .not("signup_quiz_em", "is", null)
      .order("signup_quiz_em", { ascending: false })
      .limit(500),
    supabase.from("profiles").select("id", { count: "exact", head: true }),
    readFlowSettings(),
  ]);

  const list: Row[] = (rows ?? []).map((p) => ({
    id: p.id as string,
    nome: (p.nome as string) || "—",
    telefone: p.telefone as string | null,
    answers: (p.onboarding_answers as Row["answers"]) ?? {},
    vistoEm: p.onboarding_visto_em as string,
    cadastro: p.created_at as string,
  }));

  const quizList: QuizRow[] = (quizRows ?? []).map((p) => ({
    id: p.id as string,
    nome: (p.nome as string) || "—",
    telefone: p.telefone as string | null,
    quiz: (p.signup_quiz as QuizRow["quiz"]) ?? {},
    quizEm: p.signup_quiz_em as string | null,
    cadastro: p.created_at as string,
  }));

  const quizUsers = new Set(quizList.map(r => r.id));
  for (const r of list) {
    if (!quizUsers.has(r.id) && (r.answers.idade || r.answers.dor || r.answers.ajuda || r.answers.objetivo)) {
      quizList.push({ ...r, quiz: r.answers, quizEm: r.vistoEm });
    }
  }
  quizList.sort((a, b) => (b.quizEm ?? "").localeCompare(a.quizEm ?? ""));
  const answered = (r: Row) => Boolean(r.answers.origem || r.answers.dificuldade || r.answers.dor || r.answers.ajuda || r.answers.objetivo || r.answers.idade);
  const responderam = list.filter(answered);
  const pularam = list.length - responderam.length;
  const pendentes = Math.max(0, (totalUsers ?? 0) - list.length);
  const taxa = list.length ? Math.round((responderam.length / list.length) * 100) : 0;
  const distOrigem = dist(responderam, "origem");
  const distDif = dist(responderam, "dificuldade");
  const distDor = distQuiz(quizList, "dor");
  const distAjuda = distQuiz(quizList, "ajuda");
  const distObj = distQuiz(quizList, "objetivo");

  return <>
    <header className="adm-pagehead">
      <div className="adm-pagehead-main">
        <span className="eyebrow">AQUISIÇÃO</span>
        <h1>Quiz de boas-vindas<span className="gradient-text">.</span></h1>
        <p className="private-intro">
          Veja como os usuários conheceram o SeekerAi. Respostas de perfil de cadastros anteriores continuam disponíveis no histórico.
        </p>
      </div>
      <div className="adm-pagehead-side">
        <span className="adm-pill adm-pill-ok"><UserCheck size={12} /> taxa de resposta {taxa}%</span>
      </div>
    </header>

    <FlowControls settings={settings} />
    <div className="stat-grid">
      <section className="stat-card"><span className="stat-icon"><UserCheck size={18} /></span>
        <small>RESPONDERAM</small><strong>{responderam.length}</strong>
        <span className="stat-sub">taxa {taxa}% do quiz</span></section>
      <section className="stat-card"><span className="stat-icon"><UserX size={18} /></span>
        <small>PULARAM</small><strong>{pularam}</strong>
        <span className="stat-sub">viram e não responderam</span></section>
      <section className="stat-card"><span className="stat-icon"><Users size={18} /></span>
        <small>PENDENTES</small><strong>{pendentes}</strong>
        <span className="stat-sub">não chegaram ainda (de {totalUsers ?? 0} contas)</span></section>
      <section className="stat-card"><span className="stat-icon"><ClipboardList size={18} /></span>
        <small>TOP ORIGEM</small><strong style={{ fontSize: 20 }}>{distOrigem[0]?.label ?? "—"}</strong>
        <span className="stat-sub">maior dificuldade: {distDif[0]?.label ?? "—"}</span></section>
    </div>

    <div className="adm-onb-charts">
      <section className="dash-panel">
        <div className="dash-panel-heading"><h2>Como conheceu o SeekerAi <span className="adm-count">{responderam.filter((r) => r.answers.origem).length}</span></h2></div>
        <ul className="adm-dist">
          {distOrigem.map((d) => (
            <li key={d.label} className="adm-dist-row">
              <span className="adm-dist-label">{d.label}</span>
              <span className="adm-dist-track"><span className="adm-dist-fill" style={{ width: `${d.pct}%` }} /></span>
              <strong className="adm-mono">{d.n} <small>({d.pct}%)</small></strong>
            </li>
          ))}
          {!distOrigem.length && <p className="dash-empty">Nenhuma resposta ainda.</p>}
        </ul>
      </section>
      <section className="dash-panel">
        <div className="dash-panel-heading"><h2>Maior dificuldade pra vender <span className="adm-count">{distDif.reduce((sum, row) => sum + row.n, 0)}</span></h2></div>
        <ul className="adm-dist">
          {distDif.map((d) => (
            <li key={d.label} className="adm-dist-row">
              <span className="adm-dist-label">{d.label}</span>
              <span className="adm-dist-track"><span className="adm-dist-fill" style={{ width: `${d.pct}%` }} /></span>
              <strong className="adm-mono">{d.n} <small>({d.pct}%)</small></strong>
            </li>
          ))}
          {!distDif.length && <p className="dash-empty">Nenhuma resposta ainda.</p>}
        </ul>
      </section>
    </div>

    <section className="dash-panel">
      <div className="dash-panel-heading"><h2>Respostas por usuário <span className="adm-count">{list.length}</span></h2></div>
      <div className="adm-onb-table">
        <div className="adm-onb-row adm-onb-head">
          <span>Usuário</span><span>Como conheceu</span><span>Maior dificuldade</span><span>Quando</span>
        </div>
        {list.map((r) => {
          const pulou = !answered(r);
          const wa = r.telefone ? `https://wa.me/${r.telefone.replace(/\D/g, "")}` : null;
          return (
            <div key={r.id} className="adm-onb-row">
              <span className="adm-onb-user">
                <strong>{r.nome}</strong>
                {wa
                  ? <a href={wa} target="_blank" rel="noreferrer" title={r.telefone ?? ""}><MessageCircle size={12} /> {r.telefone}</a>
                  : <small>cadastro {fmtData(r.cadastro)}</small>}
              </span>
              <span>{pulou ? <em className="adm-onb-skip">Pulou</em> : r.answers.origem ? <span className="lead-status lead-status-novo">{ORIGENS[r.answers.origem] ?? r.answers.origem}</span> : "—"}</span>
              <span>{pulou ? "" : r.answers.dor ? DORES[r.answers.dor] : r.answers.dificuldade ? <span className="lead-status lead-status-respondeu">{DIFICULDADES[r.answers.dificuldade] ?? r.answers.dificuldade}</span> : "—"}</span>
              <span className="adm-onb-date">{fmtData(r.vistoEm)}</span>
            </div>
          );
        })}
        {!list.length && <p className="dash-empty">Ninguém passou pelo quiz ainda.</p>}
      </div>
    </section>

    <header className="adm-pagehead" style={{ marginTop: 30 }}>
      <div className="adm-pagehead-main">
        <span className="eyebrow">PERFIL DO PÚBLICO</span>
        <h1>Quiz de conversão<span className="gradient-text">.</span></h1>
        <p className="private-intro">
          Dores, expectativas e plano de interesse informados nas boas-vindas ou no recepcionista.
        </p>
      </div>
      <div className="adm-pagehead-side">
        <span className="adm-pill"><Users size={12} /> {quizList.length} respostas</span>
      </div>
    </header>

    <div className="stat-grid">
      <section className="stat-card"><span className="stat-icon"><UserCheck size={18} /></span>
        <small>RESPONDENDO</small><strong>{quizList.length}</strong>
        <span className="stat-sub">responderam sobre o perfil</span></section>
      <section className="stat-card"><span className="stat-icon"><ClipboardList size={18} /></span>
        <small>MAIOR DOR</small><strong style={{ fontSize: 20 }}>{distDor[0]?.label ?? "—"}</strong>
        <span className="stat-sub">principal bloqueio</span></section>
      <section className="stat-card"><span className="stat-icon"><ClipboardList size={18} /></span>
        <small>MAIS PEDIDO</small><strong style={{ fontSize: 20 }}>{distAjuda[0]?.label ?? "—"}</strong>
        <span className="stat-sub">o que querem do Seeker</span></section>
      <section className="stat-card"><span className="stat-icon"><ClipboardList size={18} /></span>
        <small>OBJETIVO TOP</small><strong style={{ fontSize: 20 }}>{distObj[0]?.label ?? "—"}</strong>
        <span className="stat-sub">objetivo mais comum</span></section>
    </div>

    <div className="adm-onb-charts">
      <section className="dash-panel">
        <div className="dash-panel-heading"><h2>O que mais trava <span className="adm-count">{quizList.filter((r) => r.quiz.dor).length}</span></h2></div>
        <ul className="adm-dist">
          {distDor.map((d) => (
            <li key={d.label} className="adm-dist-row">
              <span className="adm-dist-label">{d.label}</span>
              <span className="adm-dist-track"><span className="adm-dist-fill" style={{ width: `${d.pct}%` }} /></span>
              <strong className="adm-mono">{d.n} <small>({d.pct}%)</small></strong>
            </li>
          ))}
          {!distDor.length && <p className="dash-empty">Nenhuma resposta ainda.</p>}
        </ul>
      </section>
      <section className="dash-panel">
        <div className="dash-panel-heading"><h2>O que querem do Seeker <span className="adm-count">{quizList.filter((r) => r.quiz.ajuda).length}</span></h2></div>
        <ul className="adm-dist">
          {distAjuda.map((d) => (
            <li key={d.label} className="adm-dist-row">
              <span className="adm-dist-label">{d.label}</span>
              <span className="adm-dist-track"><span className="adm-dist-fill" style={{ width: `${d.pct}%` }} /></span>
              <strong className="adm-mono">{d.n} <small>({d.pct}%)</small></strong>
            </li>
          ))}
          {!distAjuda.length && <p className="dash-empty">Nenhuma resposta ainda.</p>}
        </ul>
      </section>
      <section className="dash-panel">
        <div className="dash-panel-heading"><h2>Objetivo <span className="adm-count">{quizList.filter((r) => r.quiz.objetivo).length}</span></h2></div>
        <ul className="adm-dist">
          {distObj.map((d) => (
            <li key={d.label} className="adm-dist-row">
              <span className="adm-dist-label">{d.label}</span>
              <span className="adm-dist-track"><span className="adm-dist-fill" style={{ width: `${d.pct}%` }} /></span>
              <strong className="adm-mono">{d.n} <small>({d.pct}%)</small></strong>
            </li>
          ))}
          {!distObj.length && <p className="dash-empty">Nenhuma resposta ainda.</p>}
        </ul>
      </section>
    </div>

    <section className="dash-panel">
      <div className="dash-panel-heading"><h2>Respostas de perfil <span className="adm-count">{quizList.length}</span></h2></div>
      <div className="adm-onb-table">
        <div className="adm-quiz-row adm-onb-head">
          <span>Usuário</span><span>Idade</span><span>Maior dor</span><span>Quer do Seeker</span><span>Objetivo</span><span>Plano</span><span>Quando</span>
        </div>
        {quizList.map((r) => {
          const wa = r.telefone ? `https://wa.me/${r.telefone.replace(/\D/g, "")}` : null;
          return (
            <div key={r.id} className="adm-quiz-row">
              <span className="adm-onb-user">
                <strong>{r.nome}</strong>
                {wa
                  ? <a href={wa} target="_blank" rel="noreferrer" title={r.telefone ?? ""}><MessageCircle size={12} /> {r.telefone}</a>
                  : <small>cadastro {fmtData(r.cadastro)}</small>}
              </span>
              <span>{r.quiz.idade ?? "—"}</span>
              <span>{r.quiz.dor ? <span className="lead-status lead-status-novo">{DORES[r.quiz.dor] ?? r.quiz.dor}</span> : "—"}</span>
              <span>{r.quiz.ajuda ? <span className="lead-status lead-status-respondeu">{AJUDAS[r.quiz.ajuda] ?? r.quiz.ajuda}</span> : "—"}</span>
              <span>{r.quiz.objetivo ? <span className="lead-status lead-status-ganho">{OBJETIVOS[r.quiz.objetivo] ?? r.quiz.objetivo}</span> : "—"}</span>
              <span>{r.quiz.plano ?? "—"}</span>
              <span className="adm-onb-date">{r.quizEm ? fmtData(r.quizEm) : "—"}</span>
            </div>
          );
        })}
        {!quizList.length && <p className="dash-empty">Nenhuma resposta de perfil ainda.</p>}
      </div>
    </section>

    <TourControls />
  </>;
}
