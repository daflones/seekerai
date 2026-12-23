// Um Chromium só, aberto no primeiro uso e fechado quando fica parado. As abas
// são reaproveitadas: abrir uma nova custa quase 1 s de processador.
// Baixa apenas o HTML: scripts, imagens e estilos nem são pedidos.

import { chromium } from "playwright-core";
import { UpstreamError } from "./instagram.mjs";

const IDLE_MS = 2 * 60 * 1000;
const TIMEOUT_MS = 15_000;

let launching = null;
let idle = null;
let open = 0;

async function launch() {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
    args: ["--no-sandbox", "--disable-dev-shm-usage"],
  });
  const context = await browser.newContext({ locale: "pt-BR", javaScriptEnabled: false });
  await context.route("**/*", (route) =>
    route.request().resourceType() === "document" ? route.continue() : route.abort());
  return { browser, context, tabs: [] };
}

function session() {
  if (launching) return launching;
  const mine = launch();
  const forget = () => { if (launching === mine) launching = null; };
  mine.then(({ browser }) => browser.on("disconnected", forget), forget);
  launching = mine;
  return mine;
}

export async function closeBrowser() {
  const closing = launching;
  launching = null;
  const current = await closing?.catch(() => null);
  await current?.browser.close();
}

/** Abre a página e devolve { status, url, html }. */
export async function loadPage(url) {
  clearTimeout(idle);
  open++;
  let tab;
  try {
    const { context, tabs } = await session();
    tab = tabs.pop() ?? await context.newPage();
    const res = await tab.goto(url, { waitUntil: "commit", timeout: TIMEOUT_MS });
    if (!res) throw new Error("sem resposta");
    const page = { status: res.status(), url: res.url(), html: await res.text() };
    tabs.push(tab);
    return page;
  } catch (err) {
    await tab?.close().catch(() => {});
    throw new UpstreamError(`Instagram não abriu: ${String(err?.message ?? err).split("\n")[0]}`);
  } finally {
    if (--open === 0) {
      idle = setTimeout(() => { closeBrowser().catch(() => {}); }, IDLE_MS);
      idle.unref();
    }
  }
}
