const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new' });
  const p = await b.newPage();
  await p.setViewport({ width: 1440, height: 900 });
  await p.goto('https://bonaparte-barbearia-botafogo-praia-shopping-rio-de-janeir-2.seekerai.com.br', { waitUntil: 'networkidle2', timeout: 90000 });
  await new Promise(r => setTimeout(r, 4000));
  const els = await p.evaluate(() => {
    const out = [];
    document.querySelectorAll('section, .el-sec, .bshop-section, .bshop-corridor, .bshop-marquee, .bshop-stats, .bshop-ig, .bshop-banner, footer, .el-mani, .bshop-revm').forEach(el => {
      const r = el.getBoundingClientRect();
      const top = r.top + scrollY;
      out.push({ cls: (el.className + '').slice(0, 60), tag: el.tagName, top: Math.round(top), h: Math.round(r.height), bottom: Math.round(top + r.height) });
    });
    return out.sort((a, b) => a.top - b.top);
  });
  els.forEach(e => console.log(`${String(e.top).padStart(6)} +${String(e.h).padStart(5)} → ${e.bottom}  ${e.tag} ${e.cls}`));
  // elementos que se sobrepõem (check de pares adjacentes com interseção > 40px)
  console.log('\n--- OVERLAPS ---');
  for (let i = 0; i < els.length; i++) for (let j = i + 1; j < els.length; j++) {
    const a = els[i], c = els[j];
    if (c.top >= a.bottom) break;
    if (a.bottom - c.top > 40) console.log(`${a.cls} [${a.top}–${a.bottom}] ⊃ ${c.cls} [${c.top}–${c.bottom}]  (${a.bottom - c.top}px)`);
  }
  await b.close();
})().catch(e => { console.error('ERR', e.message); process.exit(1); });
