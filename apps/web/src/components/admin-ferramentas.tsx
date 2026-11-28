"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft, ArrowRight, FileImage, FileText, Image, Loader2, Download,
  Plus, RotateCcw, RotateCw, Trash2, FileDown, Layers, Stamp,
} from "lucide-react";

// Suíte de utilitários do admin — tudo client-side: relatórios em PDF
// (dados via /api/admin/reports), conversor PDF↔imagem, editor de PDF
// (juntar, remover, girar, reordenar páginas, marca d'água) e gerador de
// imagens em canvas. Nada sobe pro servidor além do JSON dos relatórios.

type PdfJs = typeof import("pdfjs-dist");
type ReportType = "vendas" | "pagamentos" | "usuarios";

const REPORTS: { type: ReportType; label: string; hint: string; columns: string[] }[] = [
  { type: "vendas", label: "Vendas (pagos)", hint: "Pagamentos confirmados no período", columns: ["Data", "Cliente", "Valor", "Moeda", "Método", "Provedor", "Status"] },
  { type: "pagamentos", label: "Pagamentos (todos)", hint: "Todas as cobranças — inclui pendentes, falhas e expiradas", columns: ["Data", "Cliente", "Valor", "Moeda", "Método", "Provedor", "Status"] },
  { type: "usuarios", label: "Usuários", hint: "Cadastro, saldo de créditos e uso", columns: ["Nome", "Papel", "Onboarding", "Créditos", "Leads", "Sites", "Cadastro"] },
];

const IMAGE_SIZES = [
  { label: "Post 1080×1080", w: 1080, h: 1080 },
  { label: "Story 1080×1920", w: 1080, h: 1920 },
  { label: "OG 1200×630", w: 1200, h: 630 },
  { label: "Banner 1920×1080", w: 1920, h: 1080 },
];

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

async function loadPdfJs(): Promise<PdfJs> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
  return pdfjs;
}

async function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality = 0.92): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob((b) => b ? resolve(b) : reject(new Error("Falha ao gerar imagem.")), type, quality));
}

export function AdminFerramentas() {
  const [tab, setTab] = useState<"relatorios" | "converter" | "editor" | "imagens">("relatorios");
  return <section className="dash-panel ft-panel">
    <div className="ft-tabs" role="tablist">
      {([["relatorios", FileText, "Relatórios PDF"], ["converter", FileImage, "PDF ↔ Imagem"], ["editor", Layers, "Editor de PDF"], ["imagens", Image, "Gerador de imagens"]] as const).map(([key, Icon, label]) => (
        <button key={key} type="button" role="tab" aria-selected={tab === key} className={tab === key ? "is-on" : ""} onClick={() => setTab(key)}><Icon size={15} />{label}</button>
      ))}
    </div>
    {tab === "relatorios" && <ReportTool />}
    {tab === "converter" && <ConvertTool />}
    {tab === "editor" && <PdfEditor />}
    {tab === "imagens" && <ImageGen />}
  </section>;
}

/* ── 1. Relatórios → PDF ── */
function ReportTool() {
  const [type, setType] = useState<ReportType>("vendas");
  const [days, setDays] = useState(30);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");

  async function generate() {
    setBusy(true); setError(""); setDone("");
    try {
      const res = await fetch(`/api/admin/reports?type=${type}&days=${days}`);
      const data = await res.json().catch(() => null);
      if (!res.ok || !data) { setError(data?.error ?? "Falha ao buscar os dados."); return; }
      const [{ default: JsPDF }, { default: autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
      const meta = REPORTS.find((r) => r.type === type)!;
      const doc = new JsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
      doc.setFont("helvetica", "bold"); doc.setFontSize(18); doc.setTextColor(124, 58, 237);
      doc.text("seekerai.", 40, 46);
      doc.setFontSize(13); doc.setTextColor(30, 30, 40);
      doc.text(`Relatório — ${meta.label}`, 40, 70);
      doc.setFont("helvetica", "normal"); doc.setFontSize(9); doc.setTextColor(120);
      doc.text(`Período: últimos ${days} dias · Gerado em ${new Date().toLocaleString("pt-BR")} · ${data.rows.length} linhas`, 40, 86);
      const keys = type === "usuarios"
        ? ["nome", "papel", "onboarding", "creditos", "leads", "sites", "cadastro"]
        : ["data", "cliente", "valor", "moeda", "metodo", "provedor", "status"];
      autoTable(doc, {
        startY: 100, head: [meta.columns],
        body: (data.rows as Record<string, string | number>[]).map((r) => keys.map((k) => String(r[k] ?? ""))),
        styles: { fontSize: 8, cellPadding: 5 }, headStyles: { fillColor: [124, 58, 237] },
        alternateRowStyles: { fillColor: [245, 243, 255] },
      });
      if (data.totalPago) {
        doc.setFont("helvetica", "bold"); doc.setFontSize(11); doc.setTextColor(30, 30, 40);
        doc.text(`Total pago no período: R$ ${Number(data.totalPago).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`, 40, (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 24);
      }
      doc.save(`relatorio-${type}-${days}d.pdf`);
      setDone(`${data.rows.length} linhas exportadas em relatorio-${type}-${days}d.pdf`);
    } catch { setError("Falha de conexão ao gerar o relatório."); }
    finally { setBusy(false); }
  }

  return <div className="ft-tool">
    <p className="dash-hint">Exporta dados reais da plataforma em PDF formatado — mesmo padrão dos relatórios de contestação.</p>
    <div className="ft-report-grid">
      {REPORTS.map((r) => <button key={r.type} type="button" className={`ft-report-card${type === r.type ? " is-on" : ""}`} onClick={() => setType(r.type)}>
        <strong>{r.label}</strong><small>{r.hint}</small>
      </button>)}
    </div>
    <label className="lb-field" style={{ maxWidth: 180 }}><span>Período (dias)</span>
      <input type="number" min={1} max={365} value={days} onChange={(e) => setDays(Math.min(365, Math.max(1, Number(e.target.value) || 30)))} /></label>
    <button type="button" className="button button-primary" onClick={() => void generate()} disabled={busy}>
      {busy ? <Loader2 size={15} className="spin" /> : <FileDown size={15} />} Gerar PDF
    </button>
    {error && <p className="form-error">{error}</p>}
    {done && <p className="editor-saved">{done}</p>}
  </div>;
}

/* ── 2. PDF ↔ Imagem ── */
function ConvertTool() {
  const [pages, setPages] = useState<{ name: string; url: string }[]>([]);
  const [imgs, setImgs] = useState<{ name: string; url: string }[]>([]);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  async function pdfToImages(file: File) {
    setBusy("Renderizando páginas…"); setError(""); setPages([]);
    try {
      const pdfjs = await loadPdfJs();
      const doc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
      const out: { name: string; url: string }[] = [];
      for (let i = 1; i <= Math.min(doc.numPages, 60); i++) {
        const page = await doc.getPage(i);
        const scale = 1600 / page.getViewport({ scale: 1 }).width;
        const viewport = page.getViewport({ scale: Math.max(scale, .8) });
        const canvas = document.createElement("canvas");
        canvas.width = viewport.width; canvas.height = viewport.height;
        await page.render({ canvasContext: canvas.getContext("2d")!, viewport }).promise;
        out.push({ name: `${file.name.replace(/\.pdf$/i, "")}-p${i}`, url: canvas.toDataURL("image/png") });
        setBusy(`Renderizando página ${i}/${doc.numPages}…`);
      }
      setPages(out);
    } catch { setError("Não consegui ler esse PDF."); }
    finally { setBusy(""); }
  }

  async function downloadPages(format: "png" | "jpeg") {
    for (const [i, p] of pages.entries()) {
      const img = new window.Image();
      img.src = p.url;
      await img.decode();
      const canvas = document.createElement("canvas");
      canvas.width = img.width; canvas.height = img.height;
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0);
      const blob = await canvasToBlob(canvas, `image/${format}`, 0.92);
      download(blob, `${p.name}.${format === "png" ? "png" : "jpg"}`);
      setBusy(`Baixando ${i + 1}/${pages.length}…`);
    }
    setBusy("");
  }

  async function imagesToPdf() {
    if (!imgs.length) return;
    setBusy("Montando PDF…"); setError("");
    try {
      const { default: JsPDF } = await import("jspdf");
      const doc = new JsPDF({ unit: "pt", format: "a4" });
      const W = 595, H = 842, M = 30;
      for (const [i, item] of imgs.entries()) {
        const img = new window.Image();
        img.src = item.url; await img.decode();
        const ratio = Math.min((W - 2 * M) / img.width, (H - 2 * M) / img.height);
        const w = img.width * ratio, h = img.height * ratio;
        if (i > 0) doc.addPage();
        doc.addImage(img, "PNG", (W - w) / 2, (H - h) / 2, w, h);
      }
      doc.save("imagens.pdf");
      setImgs([]);
    } catch { setError("Falha ao montar o PDF."); }
    finally { setBusy(""); }
  }

  return <div className="ft-tool">
    <div className="ft-two">
      <div className="ft-card">
        <h3><FileText size={16} /> PDF → Imagens</h3>
        <p className="dash-hint">Cada página vira uma imagem PNG ou JPG em alta resolução (até 60 páginas).</p>
        <label className="ft-drop"><Plus size={15} /> Escolher PDF
          <input type="file" accept="application/pdf" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void pdfToImages(f); e.target.value = ""; }} /></label>
        {pages.length > 0 && <>
          <div className="ft-thumbs">{pages.map((p, i) => <img key={i} src={p.url} alt={`Página ${i + 1}`} />)}</div>
          <div className="ft-actions">
            <button type="button" className="button button-primary button-small" onClick={() => void downloadPages("png")} disabled={!!busy}><Download size={14} /> PNG</button>
            <button type="button" className="button button-glass button-small" onClick={() => void downloadPages("jpeg")} disabled={!!busy}><Download size={14} /> JPG</button>
          </div>
        </>}
      </div>
      <div className="ft-card">
        <h3><FileImage size={16} /> Imagens → PDF</h3>
        <p className="dash-hint">Selecione várias imagens — cada uma vira uma página A4 centralizada.</p>
        <label className="ft-drop"><Plus size={15} /> Escolher imagens
          <input type="file" accept="image/*" multiple hidden onChange={(e) => {
            const files = Array.from(e.target.files ?? []);
            setImgs((cur) => [...cur, ...files.map((f) => ({ name: f.name, url: URL.createObjectURL(f) }))]);
            e.target.value = "";
          }} /></label>
        {imgs.length > 0 && <>
          <div className="ft-thumbs">{imgs.map((p, i) => <span key={i} className="ft-thumb-rm"><img src={p.url} alt={p.name} /><button type="button" aria-label="Remover" onClick={() => setImgs(imgs.filter((_, j) => j !== i))}><Trash2 size={12} /></button></span>)}</div>
          <button type="button" className="button button-primary button-small" onClick={() => void imagesToPdf()} disabled={!!busy}><FileDown size={14} /> Gerar PDF ({imgs.length} pág.)</button>
        </>}
      </div>
    </div>
    {busy && <p className="dash-hint"><Loader2 size={13} className="spin" /> {busy}</p>}
    {error && <p className="form-error">{error}</p>}
  </div>;
}

/* ── 3. Editor de PDF ── */
type EditPage = { key: string; fileIdx: number; pageIdx: number; rotation: number; thumb: string };

function PdfEditor() {
  const [files, setFiles] = useState<{ name: string; bytes: ArrayBuffer }[]>([]);
  const [pages, setPages] = useState<EditPage[]>([]);
  const [watermark, setWatermark] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const seq = useRef(0);

  async function addFiles(list: FileList) {
    setBusy("Carregando PDFs…"); setError("");
    try {
      const pdfjs = await loadPdfJs();
      const newFiles = [...files];
      const newPages = [...pages];
      for (const file of Array.from(list)) {
        const bytes = await file.arrayBuffer();
        const fileIdx = newFiles.length;
        newFiles.push({ name: file.name, bytes });
        const doc = await pdfjs.getDocument({ data: bytes.slice(0) }).promise;
        for (let i = 1; i <= Math.min(doc.numPages, 80); i++) {
          const page = await doc.getPage(i);
          const viewport = page.getViewport({ scale: .28 });
          const canvas = document.createElement("canvas");
          canvas.width = viewport.width; canvas.height = viewport.height;
          await page.render({ canvasContext: canvas.getContext("2d")!, viewport }).promise;
          newPages.push({ key: `p${seq.current++}`, fileIdx, pageIdx: i - 1, rotation: 0, thumb: canvas.toDataURL("image/png") });
        }
      }
      setFiles(newFiles); setPages(newPages);
    } catch { setError("Não consegui ler um dos PDFs."); }
    finally { setBusy(""); }
  }

  function move(i: number, delta: number) {
    const next = [...pages];
    const j = i + delta;
    if (j < 0 || j >= next.length) return;
    [next[i], next[j]] = [next[j], next[i]];
    setPages(next);
  }

  async function exportPdf() {
    if (!pages.length) return;
    setBusy("Montando PDF final…"); setError("");
    try {
      const { PDFDocument, StandardFonts, degrees, rgb } = await import("pdf-lib");
      const out = await PDFDocument.create();
      const srcDocs = new Map<number, Awaited<ReturnType<typeof PDFDocument.load>>>();
      for (const p of pages) {
        if (!srcDocs.has(p.fileIdx)) srcDocs.set(p.fileIdx, await PDFDocument.load(files[p.fileIdx].bytes, { ignoreEncryption: true }));
        const src = srcDocs.get(p.fileIdx)!;
        const [copied] = await out.copyPages(src, [p.pageIdx]);
        if (p.rotation) copied.setRotation(degrees((copied.getRotation().angle + p.rotation) % 360));
        out.addPage(copied);
      }
      if (watermark.trim()) {
        const font = await out.embedFont(StandardFonts.HelveticaBold);
        for (const page of out.getPages()) {
          const { width, height } = page.getSize();
          const size = Math.min(64, Math.max(18, width / 12));
          const tw = font.widthOfTextAtSize(watermark.trim(), size);
          page.drawText(watermark.trim(), {
            x: (width - tw) / 2, y: height / 2 - size / 2, size, font,
            color: rgb(0.55, 0.4, 0.95), opacity: 0.14, rotate: degrees(-30),
          });
        }
      }
      const bytes = await out.save();
      download(new Blob([bytes.buffer as ArrayBuffer], { type: "application/pdf" }), "documento-editado.pdf");
    } catch { setError("Falha ao montar o PDF final."); }
    finally { setBusy(""); }
  }

  return <div className="ft-tool">
    <p className="dash-hint">{"Junte vários PDFs, gire ou remova páginas, reordene com as setas e aplique marca d'água em diagonal."}</p>
    <label className="ft-drop"><Plus size={15} /> Adicionar PDFs
      <input type="file" accept="application/pdf" multiple hidden onChange={(e) => { if (e.target.files?.length) void addFiles(e.target.files); e.target.value = ""; }} /></label>
    {files.length > 0 && <p className="dash-hint">{files.length} arquivo(s) · {pages.length} página(s) — {files.map((f) => f.name).join(", ")}</p>}
    {pages.length > 0 && <>
      <div className="ft-pagegrid">
        {pages.map((p, i) => <div key={p.key} className="ft-page">
          <img src={p.thumb} alt={`Página ${i + 1}`} style={{ transform: `rotate(${p.rotation}deg)` }} />
          <small>{files[p.fileIdx]?.name} · p.{p.pageIdx + 1}</small>
          <div className="ft-page-ops">
            <button type="button" aria-label="Mover antes" disabled={i === 0} onClick={() => move(i, -1)}><ArrowLeft size={13} /></button>
            <button type="button" aria-label="Girar anti-horário" onClick={() => setPages(pages.map((x, j) => j === i ? { ...x, rotation: (x.rotation + 270) % 360 } : x))}><RotateCcw size={13} /></button>
            <button type="button" aria-label="Girar horário" onClick={() => setPages(pages.map((x, j) => j === i ? { ...x, rotation: (x.rotation + 90) % 360 } : x))}><RotateCw size={13} /></button>
            <button type="button" aria-label="Remover página" onClick={() => setPages(pages.filter((_, j) => j !== i))}><Trash2 size={13} /></button>
            <button type="button" aria-label="Mover depois" disabled={i === pages.length - 1} onClick={() => move(i, 1)}><ArrowRight size={13} /></button>
          </div>
        </div>)}
      </div>
      <div className="ft-actions">
        <label className="lb-field" style={{ flex: 1, maxWidth: 320 }}><span><Stamp size={11} /> {"Marca d'água (opcional)"}</span>
          <input value={watermark} maxLength={60} placeholder="ex.: CONFIDENCIAL — SeekerAi" onChange={(e) => setWatermark(e.target.value)} /></label>
        <button type="button" className="button button-primary" onClick={() => void exportPdf()} disabled={!!busy}>
          {busy ? <Loader2 size={15} className="spin" /> : <FileDown size={15} />} Baixar PDF final ({pages.length} pág.)
        </button>
      </div>
    </>}
    {busy && <p className="dash-hint"><Loader2 size={13} className="spin" /> {busy}</p>}
    {error && <p className="form-error">{error}</p>}
  </div>;
}

/* ── 4. Gerador de imagens ── */
function ImageGen() {
  const [title, setTitle] = useState("Encontre clientes hoje");
  const [sub, setSub] = useState("Busca, site e abordagem com contexto — tudo com IA.");
  const [badge, setBadge] = useState("SEEKERAI");
  const [c1, setC1] = useState("#7c3aed");
  const [c2, setC2] = useState("#312e81");
  const [size, setSize] = useState(0);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { w, h } = IMAGE_SIZES[size];

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    canvas.width = w; canvas.height = h;
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, c2); g.addColorStop(.55, "#14101f"); g.addColorStop(1, c1);
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    // Anéis decorativos.
    ctx.strokeStyle = "rgba(255,255,255,.07)"; ctx.lineWidth = w * .002;
    for (let i = 1; i <= 4; i++) { ctx.beginPath(); ctx.arc(w * .82, h * .18, i * w * .09, 0, Math.PI * 2); ctx.stroke(); }
    // Selo.
    ctx.fillStyle = "rgba(255,255,255,.12)";
    const badgeW = ctx.measureText(badge).width + w * .05;
    ctx.font = `700 ${Math.round(h * .024)}px sans-serif`;
    const bx = w * .07, by = h * .1, bh = h * .065;
    ctx.beginPath(); ctx.roundRect(bx, by, Math.max(badgeW, w * .12), bh, bh / 2); ctx.fill();
    ctx.fillStyle = "#c4b5fd"; ctx.textBaseline = "middle";
    ctx.fillText(badge, bx + w * .025, by + bh / 2 + 1);
    // Título e subtítulo.
    ctx.fillStyle = "#fff"; ctx.font = `750 ${Math.round(h * .075)}px sans-serif`;
    wrapText(ctx, title, w * .07, h * .48, w * .82, h * .09);
    ctx.fillStyle = "rgba(255,255,255,.72)"; ctx.font = `400 ${Math.round(h * .032)}px sans-serif`;
    wrapText(ctx, sub, w * .07, h * .72, w * .78, h * .05);
    // Marca.
    ctx.fillStyle = "rgba(255,255,255,.5)"; ctx.font = `650 ${Math.round(h * .028)}px sans-serif`;
    ctx.fillText("seekerai.", w * .07, h * .92);
  }, [title, sub, badge, c1, c2, w, h]);

  async function save() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const blob = await canvasToBlob(canvas, "image/png");
    download(blob, `seekerai-${w}x${h}.png`);
  }

  return <div className="ft-tool">
    <p className="dash-hint">Gera banners e cards de divulgação com a identidade da marca — útil pra landing, posts e materiais.</p>
    <div className="ft-two">
      <div className="ft-card">
        <label className="lb-field"><span>Selo</span><input value={badge} maxLength={24} onChange={(e) => setBadge(e.target.value.toUpperCase())} /></label>
        <label className="lb-field"><span>Título</span><input value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} /></label>
        <label className="lb-field"><span>Subtítulo</span><textarea rows={2} value={sub} maxLength={160} onChange={(e) => setSub(e.target.value)} /></label>
        <div className="lb-grid">
          <label className="lb-field"><span>Cor A</span><input type="color" value={c1} onChange={(e) => setC1(e.target.value)} /></label>
          <label className="lb-field"><span>Cor B</span><input type="color" value={c2} onChange={(e) => setC2(e.target.value)} /></label>
        </div>
        <label className="lb-field"><span>Tamanho</span>
          <select value={size} onChange={(e) => setSize(Number(e.target.value))}>
            {IMAGE_SIZES.map((s, i) => <option key={s.label} value={i}>{s.label}</option>)}
          </select></label>
        <button type="button" className="button button-primary button-small" onClick={() => void save()}><Download size={14} /> Baixar PNG</button>
      </div>
      <div className="ft-card ft-canvas-wrap"><canvas ref={canvasRef} /></div>
    </div>
  </div>;
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, maxW: number, lineH: number) {
  const words = text.split(" ");
  let line = "", yy = y;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxW && line) { ctx.fillText(line, x, yy); line = word; yy += lineH; }
    else line = test;
  }
  if (line) ctx.fillText(line, x, yy);
}
