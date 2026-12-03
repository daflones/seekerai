"use client";

import { useEffect, useState } from "react";
import Image from "next/image";

const endpoint = "/api/admin/social-ia/experiment";
const modes = { A: "SeekerAI · copy + direção + imagem", B: "Images API · prompt manual", C: "Responses · direção nativa" };
type Mode = keyof typeof modes;
type Sample = { id:string; mode:Mode; parent_id:string|null; status:string; approved:boolean|null; billed_usd:number|null; url:string|null; trace:Record<string,unknown> };
type Case = { id:string; created_at:string; workspace_id:string };
type Detail = { snapshot:Record<string,unknown>; refs:{role:string;hash:string;url:string}[]; samples:Sample[] };
export async function labRequest(data?:Record<string,unknown>, id?:string) {
  const res=await fetch(endpoint+(id?`?case=${encodeURIComponent(id)}`:""),data?{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data)}:{cache:"no-store"});
  const result=await res.json();
  if(!res.ok) throw Error(result.error || "Falha no laboratório.");
  return result;
}
const api = labRequest;
export async function encodeLabImage(file:Blob) {
  if(file.size>2_000_000) throw Error("Cada referência deve ter no máximo 2 MB.");
  return new Promise<string>((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(String(reader.result).split(",")[1]); reader.onerror=()=>reject(Error("Falha de leitura."));
    reader.readAsDataURL(file);
  });
}

export function NativeArtLab({workspaces}:{workspaces:{id:string;nome:string}[]}) {
  const [cases,setCases]=useState<Case[]>([]), [id,setId]=useState(""), [detail,setDetail]=useState<Detail|null>(null);
  const [busy,setBusy]=useState(false), [msg,setMsg]=useState(""), [mode,setMode]=useState<Mode>("C"), [count,setCount]=useState(1);
  const [parent,setParent]=useState(""), [edit,setEdit]=useState("");
  useEffect(()=>{api().then(j=>setCases(j.cases)).catch(e=>setMsg(String(e.message)));},[]);
  async function perform(task:()=>Promise<void>) {
    setBusy(true); setMsg("");
    try {await task();} catch(e) {setMsg(e instanceof Error?e.message:"Falha.");} finally {setBusy(false);}
  }
  async function select(caseId:string) {
    setDetail(null); setParent(""); setEdit(""); setId(caseId);
    if(caseId) setDetail(await api(undefined,caseId));
  }
  async function freeze(form:HTMLFormElement) {
    const f=new FormData(form);
    const images=[];
    for(const role of ["primary","style","instagram","design","logo"]) {
      if(role==="instagram" && !f.has("igOn")) continue;
      for(const file of f.getAll(role)) if(file instanceof File && file.size) images.push({role,data:await encodeLabImage(file)});
    }
    if(images.length>6) throw Error("Selecione até seis imagens no total.");
    const j=await api({action:"freeze",workspace:f.get("workspace"),brief:f.get("brief"),objective:f.get("objective"),mandatory:f.get("mandatory"),
      manual:f.get("manual"),format:f.get("format"),modify:f.has("modify"),images});
    setCases((await api()).cases); await select(j.caseId);
  }
  const reps=parent?1:count;
  async function run() {
    if(!window.confirm(`Enviar as referências aos provedores e executar ${reps} geração(ões) ${mode}? Estimativa US$ ${(reps*(mode==="C"?.4:.2)).toFixed(2)}, não é preço garantido.`)) return;
    await perform(async()=>{
      try {
        for(let i=0;i<reps;i++) await api({action:"run",caseId:id,sampleId:crypto.randomUUID(),mode,confirm:true,...(parent?{parent,edit}:{})});
      } finally {setDetail(await api(undefined,id));}
    });
  }
  return <section className="dash-panel">
    <h3>Creative Lab · experimento A/B/C</h3>
    <p className="dash-hint">Congele um caso uma vez. Os três modos usam os mesmos arquivos, formato e texto obrigatório. Não publica posts. B/C usam OpenRouter; no refinamento, C reenvia as referências e a arte anterior.</p>
    <fieldset disabled={busy}>
      <details><summary>Novo caso comparativo</summary>
        <form className="lb-grid" onSubmit={e=>{e.preventDefault();const form=e.currentTarget;void perform(()=>freeze(form));}}>
          <label className="lb-field">Espaço<select required name="workspace"><option value="">Selecione</option>{workspaces.map(w=><option key={w.id} value={w.id}>{w.nome}</option>)}</select></label>
          <label className="lb-field">Formato<select name="format"><option value="feed">Feed quadrado</option><option value="portrait">Retrato 4:5</option></select></label>
          {([["brief","Briefing (opcional)"],["objective","Objetivo comercial (opcional)"],["mandatory","Texto literal na arte (opcional)"],["manual","Prompt profissional manual em inglês · necessário apenas para o modo B"]] as const).map(([key,label])=><label key={key} className="lb-field">{label}<textarea name={key} /></label>)}
          {([["primary","Assunto principal"],["style","Estilo do usuário"],["instagram","Fotos selecionadas do Instagram"],["design","Peças de design selecionadas"],["logo","Logo oficial"]] as const).map(([role,label])=><label key={role} className="lb-field">{label}<input type="file" name={role} multiple={role==="instagram" || role==="design"} accept="image/png,image/jpeg,image/webp" /></label>)}
          <label><input type="checkbox" name="igOn" defaultChecked /> Incluir fotos selecionadas do Instagram</label>
          <label><input type="checkbox" name="modify" /> Autorizar transformação do assunto principal</label>
          <button className="button button-small" type="submit">Congelar caso · sem geração</button>
        </form>
      </details>
      <label className="lb-field">Caso congelado<select value={id} onChange={e=>void perform(()=>select(e.target.value))}>
        <option value="">Selecione</option>{cases.map(c=><option key={c.id} value={c.id}>{workspaces.find(w=>w.id===c.workspace_id)?.nome ?? "Espaço"} · {new Date(c.created_at).toLocaleString()} · {c.id.slice(0,8)}</option>)}
      </select></label>
      {detail && <>
        <details><summary>Contexto e referências efetivas</summary><pre style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{JSON.stringify(detail.snapshot,null,2)}</pre>
          {detail.refs.map(r=><a key={r.role+r.hash} href={r.url} target="_blank" rel="noreferrer">{r.role} · {r.hash.slice(0,10)}{" "}</a>)}</details>
        <label className="lb-field">Abordagem<select value={mode} onChange={e=>{setMode(e.target.value as Mode);setParent("");}}>{Object.entries(modes).map(([k,v])=><option key={k} value={k}>{k} — {v}</option>)}</select></label>
        {mode==="C" && <label className="lb-field">Continuidade<select value={parent} onChange={e=>setParent(e.target.value)}><option value="">Nova proposta independente</option>
          {detail.samples.filter(s=>s.mode==="C" && s.status==="done").map(s=><option key={s.id} value={s.id}>Refinar {s.id.slice(0,8)}</option>)}</select></label>}
        {parent?<label className="lb-field">Ajuste solicitado<textarea value={edit} onChange={e=>setEdit(e.target.value)} maxLength={1200}/></label>:
          <label className="lb-field">Amostras independentes<select value={count} onChange={e=>setCount(Number(e.target.value))}>{[1,2,3].map(n=><option key={n}>{n}</option>)}</select></label>}
        <button type="button" className="button button-primary" disabled={!!parent && !edit.trim()} onClick={()=>void run()}>{busy?"Processando…":"Confirmar geração paga"}</button>
        <p className="dash-hint">Avalie legibilidade, hierarquia, construção gráfica e fidelidade sem usar a nota automática como aprovação. Para custo por aprovada, informe o custo total conciliado, incluindo direção e revisão.</p>
        {(["A","B","C"] as const).map(m=>{
          const rows=detail.samples.filter(s=>s.mode===m && !s.parent_id), approvals=rows.filter(s=>s.approved===true).length;
          const known=rows.every(s=>s.billed_usd!==null);
          return <p key={m}>{m}: {rows.length} tentativas · {approvals} aprovadas · custo/aprovada: {known && approvals?`US$ ${(rows.reduce((n,s)=>n+Number(s.billed_usd),0)/approvals).toFixed(3)}`:"indisponível"}</p>;
        })}
        <div className="lb-grid">{detail.samples.map(s=><article className="ft-card" key={s.id}>
          <strong>{s.mode} · {s.id.slice(0,8)} · {s.status}{s.parent_id?" · refinamento":""}</strong>
          {s.url && <a href={s.url} target="_blank" rel="noreferrer"><Image unoptimized width={1024} height={detail.snapshot.format==="portrait"?1280:1024} src={s.url} alt={`Arte experimental ${s.mode}`} style={{width:"100%",height:"auto"}} /></a>}
          <details><summary>Modelos, parâmetros, prompts, custo e tempo</summary><pre style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{JSON.stringify(s.trace,null,2)}</pre></details>
          {s.status!=="started" && <form onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);void perform(async()=>{
            await api({action:"judge",id:s.id,approved:f.get("decision")==="yes",billed:f.get("cost")===""?null:Number(f.get("cost"))});setDetail(await api(undefined,id));
          });}}>
            <select name="decision" aria-label="Decisão visual" required defaultValue={s.status==="failed"?"no":s.approved===null?"":s.approved?"yes":"no"}><option value="">Avaliar</option>{s.status==="done"&&<option value="yes">Aprovada</option>}<option value="no">Reprovada</option></select>
            <input aria-label="Custo conciliado em dólares" name="cost" type="number" min="0" step="any" placeholder="Custo total US$" defaultValue={s.billed_usd??""}/>
            <button type="submit">Salvar avaliação</button>
          </form>}
        </article>)}</div>
      </>}
    </fieldset>{msg && <p role="alert">{msg}</p>}
  </section>;
}
