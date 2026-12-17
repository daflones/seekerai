import puppeteer from "puppeteer";
const url = process.argv[2];
const b = await puppeteer.launch({ headless: "shell" });
const p = await b.newPage();
await p.setViewport({ width: 1440, height: 940 });
await p.goto(url, { waitUntil: "networkidle2", timeout: 60000 });
await new Promise(r => setTimeout(r, 1500));
const out = await p.evaluate(() => {
  const figs = document.querySelectorAll(".bbeauty-hero-photo img, .bbeauty-hero-photos img, .bshop-hero img");
  return [...figs].map(im => ({
    src: im.src.slice(-80), nw: im.naturalWidth, nh: im.naturalHeight,
    complete: im.complete, visible: im.getBoundingClientRect().width,
  }));
});
console.log(JSON.stringify(out, null, 1));
await b.close();
