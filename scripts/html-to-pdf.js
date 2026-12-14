const puppeteer = require("puppeteer");
const path = require("path");
const fs = require("fs");

(async () => {
  const browser = await puppeteer.launch({
    headless: "new",
    args: ["--no-sandbox", "--disable-setuid-sandbox"],
  });

  const page = await browser.newPage();
  
  // Set viewport for A4
  await page.setViewport({ width: 794, height: 1123 }); // A4 at 96dpi
  
  const htmlPath = path.join(process.cwd(), "relatorio-contestacao-pix-premium.html");
  await page.goto(`file://${htmlPath}`, { waitUntil: "networkidle0" });
  
  // Wait for fonts to load
  await new Promise(resolve => setTimeout(resolve, 2000));
  
  const pdfPath = path.join(process.cwd(), "relatorio-contestacao-pix.pdf");
  
  await page.pdf({
    path: pdfPath,
    format: "A4",
    printBackground: true,
    margin: {
      top: "0",
      right: "0",
      bottom: "0",
      left: "0",
    },
  });

  await browser.close();
  console.log("PDF gerado em:", pdfPath);
})();
