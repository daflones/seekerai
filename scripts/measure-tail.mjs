import puppeteer from "puppeteer";
const url = process.argv[2] ?? "http://localhost:3300/site/teste-barbearia";
const b = await puppeteer.launch({ headless: "shell" });
const p = await b.newPage();
await p.setViewport({ width: 1440, height: 940 });
await p.goto(url, { waitUntil: "networkidle2", timeout: 60000 });
await new Promise(r => setTimeout(r, 2500));
const info = await p.evaluate(() => {
  const doc = document.documentElement;
  const out = { docH: doc.scrollHeight, items: [] };
  document.querySelectorAll(".bshop > *, .bshop-main > *, .bbeauty > *, .bbeauty-main > *, main > *, body > *").forEach(el => {
    const r = el.getBoundingClientRect();
    const abs = Math.round(r.top + window.scrollY);
    if (abs > out.docH - 5000 && r.height > 4) {
      out.items.push({ tag: el.tagName, cls: (el.className || "").toString().slice(0, 55), top: abs, h: Math.round(r.height) });
    }
  });
  const seen = new Set();
  out.items = out.items.filter(i => !seen.has(i.tag + i.cls + i.top) && seen.add(i.tag + i.cls + i.top));
  const f = document.querySelector(".bshop-footer, .bbeauty-footer");
  if (f) { const r = f.getBoundingClientRect(); out.footer = { top: Math.round(r.top + window.scrollY), h: Math.round(r.height), pos: getComputedStyle(f).position }; }
  return out;
});
console.log(JSON.stringify(info, null, 1));
await b.close();
