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
  modelo: string;
  ignorados: string[];
}

export async function runCopilot(input: {
  spec: ArtSpec;
  slide: number;
  elementos?: ArtElement[];
  selecionada?: string | null;
  mensagem: string;
  historico?: { de: "u" | "a"; txt: string }[];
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

  // Valida contra o spec real — o cliente reaplica os comandos via
  // applyCommands (mesma validação determinística); aqui só reportamos
  // o que seria ignorado para o usuário entender.
  const { skipped } = applyCommands(spec, reply.comandos);
  return {
    mensagem: reply.mensagem,
    comandos: reply.comandos,
    generativo: reply.generativo,
    modelo: r.modelo,
    ignorados: skipped,
  };
}
