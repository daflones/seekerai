import puppeteer from "puppeteer";
const url = process.argv[2];
const b = await puppeteer.launch({ headless: "shell" });
const p = await b.newPage();
await p.setViewport({ width: 1440, height: 940 });
await p.goto(url, { waitUntil: "networkidle2", timeout: 60000 });
await new Promise(r => setTimeout(r, 2000));
const out = await p.evaluate(() => {
  const doc = document.documentElement;
  const secs = [...document.querySelectorAll("section, .el-sec, [class*='corridor'], [class*='bento'], [class*='mani']")];
  return { docH: doc.scrollHeight, secs: secs.map(el => {
    const r = el.getBoundingClientRect();
    // conteúdo visível real dentro da seção
    let content = 0;
    el.querySelectorAll("img,video,h1,h2,h3,p,strong,button,iframe,svg").forEach(c => { const cr = c.getBoundingClientRect(); if (cr.height > 4 && cr.width > 4) content = Math.max(content, cr.bottom - r.top); });
    return { cls: (el.className || "").toString().slice(0, 55), top: Math.round(r.top + window.scrollY), h: Math.round(r.height), contentH: Math.round(content) };
  }).filter(s => s.h > 10).slice(0, 30) };
});
console.log(JSON.stringify(out, null, 1));
await b.close();
