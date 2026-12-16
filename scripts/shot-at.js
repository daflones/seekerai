const puppeteer = require('puppeteer-core');
(async () => {
  const ys = process.argv.slice(2).map(Number);
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new' });
  const p = await b.newPage();
  await p.setViewport({ width: 1440, height: 900 });
  await p.goto('https://bonaparte-barbearia-botafogo-praia-shopping-rio-de-janeir-2.seekerai.com.br', { waitUntil: 'networkidle2', timeout: 90000 });
  await new Promise(r => setTimeout(r, 3000));
  for (const y of ys) {
    await p.evaluate(v => window.scrollTo(0, v), y);
    await new Promise(r => setTimeout(r, 2500));
    await p.screenshot({ path: `${process.env.TEMP}/at-${y}.png` });
    console.log('shot', y);
  }
  await b.close();
})().catch(e => { console.error('ERR', e.message); process.exit(1); });
