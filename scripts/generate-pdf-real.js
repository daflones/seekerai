const PDFDocument = require("pdfkit");
const fs = require("fs");
const path = require("path");

const userData = [
  { nome: "Caua Yuri", valor: "R$ 30,97", creditos: 147, leads: 11, buscas: 5, sites: 9, pagamentos: 2 },
  { nome: "Otávio souza", valor: "R$ 19,97", creditos: 62, leads: 80, buscas: 6, sites: 7, pagamentos: 1 },
  { nome: "Frank Silva", valor: "R$ 31,98", creditos: 63, leads: 9, buscas: 3, sites: 8, pagamentos: 1 },
  { nome: "Fabiana pereira", valor: "R$ 23,98", creditos: 51, leads: 11, buscas: 8, sites: 4, pagamentos: 1 },
  { nome: "Francisco Sousa", valor: "R$ 15,98", creditos: 43, leads: 4, buscas: 4, sites: 4, pagamentos: 1 },
  { nome: "kadson gonçalves brito", valor: "R$ 15,98", creditos: 40, leads: 2, buscas: 3, sites: 2, pagamentos: 1 },
  { nome: "Tiago", valor: "R$ 23,98", creditos: 36, leads: 3, buscas: 3, sites: 3, pagamentos: 1 },
  { nome: "Fabricio silva", valor: "R$ 79,98", creditos: 36, leads: 21, buscas: 2, sites: 3, pagamentos: 1 },
  { nome: "Phillipe", valor: "R$ 15,98", creditos: 26, leads: 3, buscas: 4, sites: 4, pagamentos: 1 },
  { nome: "Dhyego Barbosa", valor: "R$ 15,98", creditos: 19, leads: 23, buscas: 2, sites: 2, pagamentos: 1 },
  { nome: "gabriel", valor: "R$ 15,98", creditos: 14, leads: 3, buscas: 2, sites: 1, pagamentos: 1 },
  { nome: "Ana Livia", valor: "R$ 15,98", creditos: 0, leads: 0, buscas: 8, sites: 0, pagamentos: 1 },
  { nome: "Augusto Costa", valor: "R$ 31,98", creditos: 0, leads: 0, buscas: 0, sites: 0, pagamentos: 1 },
];

const totalValor = userData.reduce((sum, u) => sum + parseFloat(u.valor.replace("R$ ", "").replace(",", ".")), 0);
const totalCreditos = userData.reduce((sum, u) => sum + u.creditos, 0);
const totalLeads = userData.reduce((sum, u) => sum + u.leads, 0);
const totalBuscas = userData.reduce((sum, u) => sum + u.buscas, 0);
const totalSites = userData.reduce((sum, u) => sum + u.sites, 0);
const totalUsuarios = userData.length;
const totalPagamentos = userData.reduce((sum, u) => sum + u.pagamentos, 0);

const doc = new PDFDocument({ size: "A4", margin: 50 });
const outputPath = path.join(process.cwd(), "relatorio-contestacao-pix.pdf");
const stream = fs.createWriteStream(outputPath);
doc.pipe(stream);

// Colors
const dark = "#0f0f23";
const cyan = "#6be3cc";
const purple = "#a879d1";
const light = "#f8f9fa";
const border = "#e9ecef";

// Header
doc.rect(50, 50, 495, 100).fill(dark);
doc.fillColor("#ffffff").fontSize(28).font("Helvetica-Bold")
  .text("SeekerAi", 70, 70);
doc.fillColor(cyan).fontSize(14).font("Helvetica")
  .text("Relatório de Contestação PIX", 70, 105);
doc.fillColor("#cccccc").fontSize(11)
  .text("Gateway de Pagamento", 70, 125);
doc.fillColor("#888888").fontSize(10)
  .text(`Data: ${new Date().toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" })}`, 70, 140);

// Summary cards
doc.y = 170;
const cardWidth = 150;
const cardHeight = 70;
const cardGap = 15;
const startX = 50;

// Card 1 - Users
doc.rect(startX, doc.y, cardWidth, cardHeight).fill(light);
doc.stroke(border);
doc.fillColor(dark).fontSize(24).font("Helvetica-Bold")
  .text(totalUsuarios.toString(), startX + 20, doc.y + 15);
doc.fillColor("#666666").fontSize(10).font("Helvetica")
  .text("USUÁRIOS", startX + 20, doc.y + 45);

// Card 2 - Total
doc.rect(startX + cardWidth + cardGap, doc.y, cardWidth, cardHeight).fill(light);
doc.stroke(border);
doc.fillColor(dark).fontSize(20).font("Helvetica-Bold")
  .text(`R$ ${totalValor.toFixed(2).replace(".", ",")}`, startX + cardWidth + cardGap + 20, doc.y + 15);
doc.fillColor("#666666").fontSize(10).font("Helvetica")
  .text("VALOR TOTAL", startX + cardWidth + cardGap + 20, doc.y + 45);

// Card 3 - Credits
doc.rect(startX + (cardWidth + cardGap) * 2, doc.y, cardWidth, cardHeight).fill(light);
doc.stroke(border);
doc.fillColor(dark).fontSize(24).font("Helvetica-Bold")
  .text(totalCreditos.toString(), startX + (cardWidth + cardGap) * 2 + 20, doc.y + 15);
doc.fillColor("#666666").fontSize(10).font("Helvetica")
  .text("CRÉDITOS", startX + (cardWidth + cardGap) * 2 + 20, doc.y + 45);

doc.y = 260;

// Table
doc.fillColor(dark).fontSize(16).font("Helvetica-Bold")
  .text("Resumo de Uso por Usuário", 50, doc.y);
doc.moveDown(0.5);

// Table header
const tableTop = doc.y;
const colWidths = [150, 80, 70, 60, 60, 60, 60];
const tableLeft = 50;
const rowHeight = 25;

// Header row
doc.rect(tableLeft, tableTop, 495, rowHeight).fill(dark);
doc.fillColor("#ffffff").fontSize(9).font("Helvetica-Bold");
let headerX = tableLeft + 5;
doc.text("Nome", headerX, tableTop + 8);
headerX += colWidths[0];
doc.text("Valor", headerX, tableTop + 8);
headerX += colWidths[1];
doc.text("Créditos", headerX, tableTop + 8);
headerX += colWidths[2];
doc.text("Leads", headerX, tableTop + 8);
headerX += colWidths[3];
doc.text("Buscas", headerX, tableTop + 8);
headerX += colWidths[4];
doc.text("Sites", headerX, tableTop + 8);
headerX += colWidths[5];
doc.text("Pag.", headerX, tableTop + 8);

doc.y = tableTop + rowHeight;

// Data rows
userData.forEach((u, i) => {
  const rowY = doc.y;
  if (i % 2 === 0) {
    doc.rect(tableLeft, rowY, 495, rowHeight).fill("#f8f9fa");
  }
  doc.stroke(border);
  
  doc.fillColor("#1a1a2e").fontSize(9).font("Helvetica");
  let rowX = tableLeft + 5;
  doc.text(u.nome, rowX, rowY + 8, { width: colWidths[0] - 10 });
  rowX += colWidths[0];
  doc.fillColor("#0f0f23").font("Helvetica-Bold");
  doc.text(u.valor, rowX, rowY + 8);
  doc.font("Helvetica");
  rowX += colWidths[1];
  doc.text(u.creditos.toString(), rowX, rowY + 8);
  rowX += colWidths[2];
  doc.text(u.leads.toString(), rowX, rowY + 8);
  rowX += colWidths[3];
  doc.text(u.buscas.toString(), rowX, rowY + 8);
  rowX += colWidths[4];
  doc.text(u.sites.toString(), rowX, rowY + 8);
  rowX += colWidths[5];
  doc.text(u.pagamentos.toString(), rowX, rowY + 8);
  
  doc.y = rowY + rowHeight;
});

// Total row
doc.rect(tableLeft, doc.y, 495, rowHeight).fill("#e9ecef");
doc.stroke(border);
doc.fillColor(dark).fontSize(9).font("Helvetica-Bold");
let totalX = tableLeft + 5;
doc.text("TOTAL", totalX, doc.y + 8);
totalX += colWidths[0];
doc.text(`R$ ${totalValor.toFixed(2).replace(".", ",")}`, totalX, doc.y + 8);
doc.font("Helvetica");
totalX += colWidths[1];
doc.text(totalCreditos.toString(), totalX, doc.y + 8);
totalX += colWidths[2];
doc.text(totalLeads.toString(), totalX, doc.y + 8);
totalX += colWidths[3];
doc.text(totalBuscas.toString(), totalX, doc.y + 8);
totalX += colWidths[4];
doc.text(totalSites.toString(), totalX, doc.y + 8);
totalX += colWidths[5];
doc.text(totalPagamentos.toString(), totalX, doc.y + 8);

doc.y += rowHeight + 20;

// Note
doc.rect(50, doc.y, 495, 60).fill("#e7f3ff");
doc.stroke("#2196F3");
doc.fillColor("#0c5460").fontSize(9).font("Helvetica");
doc.text(
  `Observação: Dos ${totalUsuarios} usuários que contestaram pagamentos PIX, ${
    totalUsuarios - 2
  } utilizaram o sistema de forma substancial (buscas, geração de sites, créditos consumidos). ` +
    `Apenas 2 usuários (${userData
      .filter((u) => u.creditos === 0)
      .map((u) => u.nome)
      .join(" e ")}) pagaram e não utilizaram o sistema.`,
  60,
  doc.y + 10,
  { width: 475 }
);

doc.y += 80;

// Footer
doc.fillColor("#666666").fontSize(9).font("Helvetica");
doc.text("SeekerAi - Plataforma de Inteligência Artificial para Prospeção de Clientes", 50, doc.y, { align: "center" });
doc.text(`Este relatório foi gerado automaticamente em ${new Date().toLocaleString("pt-BR")}`, 50, doc.y + 15, { align: "center" });

// Additional stats
doc.y = 750;
doc.fillColor("#888888").fontSize(8);
doc.text(
  `Estatísticas: ${totalLeads} leads salvos | ${totalBuscas} buscas realizadas | ${totalSites} sites gerados | ${totalCreditos} créditos consumidos`,
  50,
  doc.y,
  { align: "center" }
);

doc.end();

stream.on("finish", () => {
  console.log("PDF gerado em:", outputPath);
});
