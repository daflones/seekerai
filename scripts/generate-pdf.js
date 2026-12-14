const fs = require("fs");
const path = require("path");

// PDF generation using pdfkit (simpler than pdfmake)
// We'll create a clean HTML -> PDF approach or use pdfkit directly

const userData = [
  {
    nome: "Caua Yuri",
    valor: "R$ 30,97",
    creditos: 147,
    leads: 11,
    buscas: 5,
    sites: 9,
    pagamentos: 2,
  },
  {
    nome: "Otávio souza",
    valor: "R$ 19,97",
    creditos: 62,
    leads: 80,
    buscas: 6,
    sites: 7,
    pagamentos: 1,
  },
  {
    nome: "Frank Silva",
    valor: "R$ 31,98",
    creditos: 63,
    leads: 9,
    buscas: 3,
    sites: 8,
    pagamentos: 1,
  },
  {
    nome: "Fabiana pereira",
    valor: "R$ 23,98",
    creditos: 51,
    leads: 11,
    buscas: 8,
    sites: 4,
    pagamentos: 1,
  },
  {
    nome: "Francisco Sousa",
    valor: "R$ 15,98",
    creditos: 43,
    leads: 4,
    buscas: 4,
    sites: 4,
    pagamentos: 1,
  },
  {
    nome: "kadson gonçalves brito",
    valor: "R$ 15,98",
    creditos: 40,
    leads: 2,
    buscas: 3,
    sites: 2,
    pagamentos: 1,
  },
  {
    nome: "Tiago",
    valor: "R$ 23,98",
    creditos: 36,
    leads: 3,
    buscas: 3,
    sites: 3,
    pagamentos: 1,
  },
  {
    nome: "Fabricio silva",
    valor: "R$ 79,98",
    creditos: 36,
    leads: 21,
    buscas: 2,
    sites: 3,
    pagamentos: 1,
  },
  {
    nome: "Phillipe",
    valor: "R$ 15,98",
    creditos: 26,
    leads: 3,
    buscas: 4,
    sites: 4,
    pagamentos: 1,
  },
  {
    nome: "Dhyego Barbosa",
    valor: "R$ 15,98",
    creditos: 19,
    leads: 23,
    buscas: 2,
    sites: 2,
    pagamentos: 1,
  },
  {
    nome: "gabriel",
    valor: "R$ 15,98",
    creditos: 14,
    leads: 3,
    buscas: 2,
    sites: 1,
    pagamentos: 1,
  },
  {
    nome: "Ana Livia",
    valor: "R$ 15,98",
    creditos: 0,
    leads: 0,
    buscas: 8,
    sites: 0,
    pagamentos: 1,
  },
  {
    nome: "Augusto Costa",
    valor: "R$ 31,98",
    creditos: 0,
    leads: 0,
    buscas: 0,
    sites: 0,
    pagamentos: 1,
  },
];

const totalValor = userData.reduce((sum, u) => {
  return sum + parseFloat(u.valor.replace("R$ ", "").replace(",", "."));
}, 0);

const totalCreditos = userData.reduce((sum, u) => sum + u.creditos, 0);
const totalLeads = userData.reduce((sum, u) => sum + u.leads, 0);
const totalBuscas = userData.reduce((sum, u) => sum + u.buscas, 0);
const totalSites = userData.reduce((sum, u) => sum + u.sites, 0);
const totalUsuarios = userData.length;
const totalPagamentos = userData.reduce((sum, u) => sum + u.pagamentos, 0);

// Generate HTML for PDF
const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
      background: #ffffff;
      color: #1a1a2e;
      line-height: 1.6;
    }
    .container {
      max-width: 800px;
      margin: 0 auto;
      padding: 40px 20px;
    }
    .header {
      background: linear-gradient(135deg, #0f0f23 0%, #1a1a3e 100%);
      color: white;
      padding: 40px 30px;
      border-radius: 12px;
      margin-bottom: 30px;
    }
    .logo {
      font-size: 32px;
      font-weight: 700;
      margin-bottom: 10px;
      background: linear-gradient(90deg, #6be3cc 0%, #a879d1 100%);
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
    }
    .subtitle {
      font-size: 16px;
      opacity: 0.9;
      margin-bottom: 5px;
    }
    .date {
      font-size: 14px;
      opacity: 0.7;
    }
    .summary {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 20px;
      margin-bottom: 30px;
    }
    .stat-card {
      background: #f8f9fa;
      border: 1px solid #e9ecef;
      border-radius: 8px;
      padding: 20px;
      text-align: center;
    }
    .stat-value {
      font-size: 28px;
      font-weight: 700;
      color: #0f0f23;
      margin-bottom: 5px;
    }
    .stat-label {
      font-size: 13px;
      color: #666;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }
    .table-section {
      margin-bottom: 30px;
    }
    .section-title {
      font-size: 20px;
      font-weight: 600;
      color: #0f0f23;
      margin-bottom: 15px;
      padding-bottom: 10px;
      border-bottom: 2px solid #6be3cc;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 20px;
    }
    th {
      background: #0f0f23;
      color: white;
      padding: 12px;
      text-align: left;
      font-weight: 600;
      font-size: 13px;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }
    td {
      padding: 12px;
      border-bottom: 1px solid #e9ecef;
      font-size: 14px;
    }
    tr:hover {
      background: #f8f9fa;
    }
    .highlight {
      background: #fff3cd;
      font-weight: 600;
    }
    .footer {
      margin-top: 40px;
      padding-top: 20px;
      border-top: 1px solid #e9ecef;
      font-size: 12px;
      color: #666;
      text-align: center;
    }
    .note {
      background: #e7f3ff;
      border-left: 4px solid #2196F3;
      padding: 15px;
      margin: 20px 0;
      border-radius: 4px;
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="logo">SeekerAi</div>
      <div class="subtitle">Relatório de Contestação PIX - Gateway de Pagamento</div>
      <div class="date">Data: ${new Date().toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" })}</div>
    </div>

    <div class="summary">
      <div class="stat-card">
        <div class="stat-value">${totalUsuarios}</div>
        <div class="stat-label">Usuários</div>
      </div>
      <div class="stat-card">
        <div class="stat-value">R$ ${totalValor.toFixed(2).replace(".", ",")}</div>
        <div class="stat-label">Valor Total</div>
      </div>
      <div class="stat-card">
        <div class="stat-value">${totalCreditos}</div>
        <div class="stat-label">Créditos Consumidos</div>
      </div>
    </div>

    <div class="table-section">
      <h2 class="section-title">Resumo de Uso por Usuário</h2>
      <table>
        <thead>
          <tr>
            <th>Nome</th>
            <th>Valor Pago</th>
            <th>Créditos</th>
            <th>Leads</th>
            <th>Buscas</th>
            <th>Sites IA</th>
            <th>Pagamentos</th>
          </tr>
        </thead>
        <tbody>
          ${userData
            .map(
              (u) => `
          <tr>
            <td><strong>${u.nome}</strong></td>
            <td class="highlight">${u.valor}</td>
            <td>${u.creditos}</td>
            <td>${u.leads}</td>
            <td>${u.buscas}</td>
            <td>${u.sites}</td>
            <td>${u.pagamentos}</td>
          </tr>
        `
            )
            .join("")}
          <tr style="background: #f0f0f0; font-weight: bold;">
            <td>TOTAL</td>
            <td class="highlight">R$ ${totalValor.toFixed(2).replace(".", ",")}</td>
            <td>${totalCreditos}</td>
            <td>${totalLeads}</td>
            <td>${totalBuscas}</td>
            <td>${totalSites}</td>
            <td>${totalPagamentos}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <div class="note">
      <strong>Observação:</strong> Dos ${totalUsuarios} usuários que contestaram pagamentos PIX, 
      ${totalUsuarios - 2} utilizaram o sistema de forma substancial (buscas, geração de sites, créditos consumidos). 
      Apenas 2 usuários (${userData
        .filter((u) => u.creditos === 0)
        .map((u) => u.nome)
        .join(" e ")}) pagaram e não utilizaram o sistema.
    </div>

    <div class="footer">
      <p>SeekerAi - Plataforma de Inteligência Artificial para Prospeção de Clientes</p>
      <p>Este relatório foi gerado automaticamente em ${new Date().toLocaleString("pt-BR")}</p>
    </div>
  </div>
</body>
</html>
`;

// Save HTML for now - user can print to PDF or we can convert later
const outputPath = path.join(process.cwd(), "relatorio-contestacao-pix.html");
fs.writeFileSync(outputPath, html);
console.log("HTML gerado em:", outputPath);
console.log("Abra no navegador e use Ctrl+P para salvar como PDF");
