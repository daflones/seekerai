import puppeteer from "puppeteer";
const url = process.argv[2];
const sel = process.argv[3] || "img, video, canvas, svg, [class*='hero'] *";
const b = await puppeteer.launch({ headless: "shell" });
const p = await b.newPage();
await p.setViewport({ width: 1440, height: 940 });
await p.goto(url, { waitUntil: "networkidle2", timeout: 60000 });
await new Promise(r => setTimeout(r, 1500));
const out = await p.evaluate(() => {
  const els = [];
  // acha elementos escuros grandes na área do hero (y < 1000)
  const all = document.querySelectorAll("*");
  for (const el of all) {
    const r = el.getBoundingClientRect();
    if (r.width > 200 && r.height > 200 && r.top < 900 && r.top > 100) {
      const bg = getComputedStyle(el).backgroundColor;
      const dark = /rgba?\((\d+)[, ]+(\d+)[, ]+(\d+)/.exec(bg);
      if (dark && +dark[1] < 40 && +dark[2] < 40 && +dark[3] < 40) {
        els.push({ tag: el.tagName, cls: (el.className || "").toString().slice(0, 70), x: Math.round(r.x), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), bg });
      }
    }
  }
  return els.slice(0, 12);
});
console.log(JSON.stringify(out, null, 1));
await b.close();
