import "server-only";

// Design Copilot — chat de design que devolve comandos tipados.
// Roteamento: pedidos locais viram operações validadas sobre o spec;
// o que exige novos pixels volta como `generativo` para o cliente
// despachar pelo fluxo de edição generativa existente (com cobrança
// e confirmação). Preferência Groq → quase gratuito para a SeekerAI
// e gratuito para o usuário nas edições locais.
import { chatText, getAppSetting, parseJson } from "../ai";
import { sanitizeSpec, type ArtSpec } from "../layers";
import { applyCommands, parseCopilotReply } from "./commands";
import { copilotSystemPrompt, copilotUserPrompt } from "./prompts";
import type { ArtElement, CopilotCommand, CopilotReply } from "./schema";

export interface CopilotResult {
  mensagem: string;
  comandos: CopilotCommand[];
  generativo?: CopilotReply["generativo"];
  extracao?: CopilotReply["extracao"];
  modelo: string;
  aplicados: string[];
  ignorados: string[];
  /** false quando nada foi aplicado — a mensagem é de falha honesta. */
  ok: boolean;
}

export async function runCopilot(input: {
  spec: ArtSpec;
  slide: number;
  elementos?: ArtElement[];
  selecao?: { layerId?: string | null; layerNome?: string | null; elementId?: string | null; elementNome?: string | null };
  mensagem: string;
  historico?: { de: "u" | "a"; txt: string }[];
  brand?: { fontes?: string[]; paleta?: Record<string, string> };
}): Promise<CopilotResult | null> {
  const spec = sanitizeSpec(input.spec);
  if (!spec) return null;
  const model = (await getAppSetting("social_modelo_copiloto", "")) || undefined;
  const r = await chatText({
    system: copilotSystemPrompt(),
    user: copilotUserPrompt({ ...input, spec }),
    maxTokens: 2200,
    model,
    prefer: "groq",
    timeoutMs: 45_000,
  });
  if (!r?.content) return null;
  const reply = parseCopilotReply(parseJson<unknown>(r.content));
  if (!reply) return null;

  // Execução real contra o spec — a mensagem NUNCA afirma sucesso sem
  // aplicação. O cliente reaplica os mesmos comandos (mesma validação).
  const { applied, skipped } = applyCommands(spec, reply.comandos);
  const hadCmds = reply.comandos.length > 0;
  const ok = !hadCmds || applied.length > 0;

  // Falha total (ex.: ids inventados): substitui a mensagem otimista do
  // modelo por uma honesta e roteia o caminho certo — se o alvo é um
  // elemento rasterizado conhecido, propõe extração; senão, generativo.
  let mensagem = reply.mensagem;
  let extracao = reply.extracao;
  let generativo = reply.generativo;
  if (hadCmds && applied.length === 0) {
    const selEl = input.elementos?.find((e) => e.id === input.selecao?.elementId);
    mensagem = selEl
      ? `Esse elemento ainda faz parte da imagem — não é uma camada editável. Posso transformá-lo em camada (extrair) ou alterá-lo direto com IA.`
      : "Não consegui localizar a camada dessa alteração — nada foi modificado. Tente selecionar o elemento ou descrever qual camada quer mudar.";
    if (selEl && !extracao && !generativo) {
      extracao = { elementoId: selEl.id, motivo: "elemento rasterizado" };
      generativo = { instrucao: input.mensagem.slice(0, 400), modo: "pontual", motivo: "edição direta sem extrair" };
    }
  } else if (hadCmds && skipped.length) {
    mensagem += ` (${skipped.length} comando${skipped.length > 1 ? "s" : ""} ignorado${skipped.length > 1 ? "s" : ""}.)`;
  }

  return {
    mensagem,
    comandos: applied.length ? reply.comandos : [],
    generativo,
    extracao,
    modelo: r.modelo,
    aplicados: applied,
    ignorados: skipped,
    ok,
  };
}
