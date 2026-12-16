// Screenshots de um site SeekerAI pra QA visual — fatiado por seção.
// Uso: node scripts/shot-site.mjs <url> [largura] [prefixo]
import puppeteer from "puppeteer";

const url = process.argv[2];
const width = Number(process.argv[3] ?? 1440);
const prefix = process.argv[4] ?? "shot";
if (!url) { console.error("uso: node scripts/shot-site.mjs <url> [largura] [prefixo]"); process.exit(1); }

const browser = await puppeteer.launch({ headless: "shell" });
const page = await browser.newPage();
await page.setViewport({ width, height: 940, deviceScaleFactor: 1 });
await page.goto(url, { waitUntil: "networkidle2", timeout: 90_000 });
await new Promise((r) => setTimeout(r, 3500));
// Rola até o fim pra disparar lazy/InView e volta — captura com tudo revelado.
await page.evaluate(async () => {
  const h = document.body.scrollHeight;
  for (let y = 0; y < h; y += 600) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 60)); }
  window.scrollTo(0, 0);
});
await new Promise((r) => setTimeout(r, 1800));
const height = Math.min(await page.evaluate(() => document.body.scrollHeight), 32000);
const slices = Math.ceil(height / 940);
for (let i = 0; i < slices; i++) {
  await page.screenshot({
    path: `C:/Users/EDUARD~1/AppData/Local/Temp/${prefix}-${String(i).padStart(2, "0")}.png`,
    clip: { x: 0, y: i * 940, width, height: Math.min(940, height - i * 940) },
  });
}
console.log(`${slices} slices, altura ${height}px → %TEMP%/${prefix}-*.png`);
await browser.close();
