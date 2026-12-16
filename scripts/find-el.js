const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new' });
  const p = await b.newPage();
  await p.setViewport({ width: 1440, height: 900 });
  await p.goto('https://bonaparte-barbearia-botafogo-praia-shopping-rio-de-janeir-2.seekerai.com.br', { waitUntil: 'networkidle2', timeout: 90000 });
  await new Promise(r => setTimeout(r, 3000));
  const res = await p.evaluate(() => {
    const out = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let n; const seen = new Set();
    while (n = walker.nextNode()) {
      if (/CORTE|CONTA|HIST.RIA/i.test(n.textContent)) {
        let el = n.parentElement;
        for (let d = 0; d < 4 && el; d++, el = el.parentElement) {
          const key = el.className + '|' + el.tagName;
          if (!seen.has(el)) {
            seen.add(el);
            const r = el.getBoundingClientRect();
            out.push({ depth: d, tag: el.tagName, cls: (el.className + '').slice(0, 70), top: Math.round(r.top + scrollY), h: Math.round(r.height), fs: getComputedStyle(el).fontSize, pos: getComputedStyle(el).position, z: getComputedStyle(el).zIndex });
          }
        }
      }
    }
    return out;
  });
  res.forEach(e => console.log(`d${e.depth} ${e.tag}.${e.cls} top=${e.top} h=${e.h} fs=${e.fs} pos=${e.pos} z=${e.z}`));
  await b.close();
})().catch(e => { console.error('ERR', e.message); process.exit(1); });
