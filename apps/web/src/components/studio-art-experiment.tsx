"use client";

import { useState } from "react";
import Image from "next/image";
import { FlaskConical } from "lucide-react";
import type { PostRef } from "./social-ref-picker";
import { encodeLabImage, labRequest } from "./native-art-lab";

type Props = {
  workspace:string; brief:string; format:string; refs:PostRef[]; instagram:string[];
  logo?:string; text:boolean; human:string; disabled:boolean;
};
type Asset = { role:string; url:string; ref?:PostRef };
export function StudioArtExperiment(p:Props) {
  const [open,setOpen]=useState(false), [busy,setBusy]=useState(false), [error,setError]=useState("");
  const [design,setDesign]=useState<File|null>(null), [mandatory,setMandatory]=useState(""), [manual,setManual]=useState("");
  const [sample,setSample]=useState<{id:string;url:string}|null>(null);
  const assets:Asset[]=p.refs.map(ref=>({ref,url:ref.url,role:ref.finalidade==="logo"?"logo":
    ["estetica","composicao","identidade","iluminacao"].includes(ref.finalidade)?"style":"primary"}));
  if(p.logo && !assets.some(a=>a.role==="logo")) assets.push({role:"logo",url:p.logo});
  for(const url of p.instagram.slice(0,2)) {
    if(assets.length+Number(!!design)>=6) break;
    if(!assets.some(a=>a.url===url)) assets.push({role:"instagram",url});
  }
  const invalid = !["feed","portrait"].includes(p.format) ? "Escolha Feed ou Retrato para comparar com o laboratório."
    : assets.filter(a=>a.role==="primary").length>1 ? "O experimento aceita um único assunto principal. Remova os outros ou classifique as referências de estilo."
    : assets.length+Number(!!design)>6 || assets.filter(a=>a.role==="logo").length>1 ? "Use até seis imagens e uma única logo." : "";
  async function generate() {
    if(invalid || busy) return;
    setBusy(true); setError(""); setSample(null);
    try {
      const ready = await fetch("/api/admin/social-ia/experiment?readiness=C",{cache:"no-store"});
      if (!ready.ok) throw Error((await ready.json().catch(()=>null))?.error ?? "Não foi possível verificar a configuração do experimento.");
      const images=await Promise.all(assets.map(async a=>{
        const res=await fetch(a.url,{credentials:"omit",referrerPolicy:"no-referrer"});
        if(!res.ok) throw Error(`Não foi possível ler a referência ${a.role}. Nenhuma geração iniciada.`);
        return {role:a.role,data:await encodeLabImage(await res.blob())};
      }));
      if(design) images.push({role:"design",data:await encodeLabImage(design)});
      const brief=[p.brief,...assets.map((a,i)=>a.ref && `Ref ${a.role} (${a.ref.finalidade}, ${i+1}): ${a.ref.instrucao??""}${a.ref.obrigatoria?" · obrigatória":""}`).filter(Boolean),
        !p.text && "Sem texto na arte.", p.human==="nunca" && "Não introduza pessoas.", p.human==="priorizar" && "Priorize humanização se compatível com o assunto."].filter(Boolean).join("\n");
      const {caseId}=await labRequest({action:"freeze",workspace:p.workspace,brief,objective:p.brief.slice(0,500),mandatory:p.text?mandatory:"",manual,format:p.format,
        modify:assets.find(a=>a.role==="primary")?.ref?.permiteIA===true, images});
      const id=crypto.randomUUID();
      await labRequest({action:"run",caseId,sampleId:id,mode:"C",confirm:true});
      const result=await labRequest(undefined,caseId);
      const url=result.samples.find((s:{id:string})=>s.id===id)?.url;
      if(!url) throw Error("Consulte a amostra salva no Creative Lab.");
      setSample({id,url});
    } catch(e) {setError(e instanceof Error?e.message:"Geração experimental indisponível.");}
    finally {setBusy(false);}
  }
  return <>
    <button type="button" className="st-btn" disabled={p.disabled||busy} aria-expanded={open} onClick={()=>setOpen(v=>!v)}><FlaskConical size={14}/> Experimento</button>
    {open && <section className="ft-card" style={{flexBasis:"100%",minWidth:0,padding:16}}>
      <strong>Arte experimental · Responses API</strong>
      <p>Uma proposta com Astra e Sunburst via OpenRouter. Não publica nem substitui sua arte. Para refinar, o laboratório reenvia as referências e a versão anterior.</p>
      <p>{assets.map(a=>({primary:"Assunto principal",logo:"Logo oficial",style:"Estilo",instagram:"Instagram"}[a.role])).join(" · ") || "Sem referências selecionadas."}</p>
      <label className="lb-field">Referência profissional de design (opcional)<input type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>setDesign(e.target.files?.[0]??null)}/></label>
      {p.text && <label className="lb-field">Texto obrigatório, sem alterações<input value={mandatory} maxLength={800} onChange={e=>setMandatory(e.target.value)}/></label>}
      <details><summary>Preparar comparação com o modo B</summary><label className="lb-field">Prompt profissional manual em inglês<textarea value={manual} maxLength={5000} onChange={e=>setManual(e.target.value)}/></label></details>
      {invalid && <p>{invalid}</p>}
      <button type="button" className="st-btn st-btn-primary" disabled={busy||!!invalid||p.disabled} onClick={()=>void generate()}>{busy?"Preparando proposta…":"Confirmar geração paga · custo ainda não medido"}</button>
      {error && <p role="alert">{error}</p>}
      {sample && <a href={sample.url} target="_blank" rel="noreferrer"><Image unoptimized width={400} height={p.format==="portrait"?500:400} style={{display:"block",maxWidth:"100%",height:"auto"}} src={sample.url} alt="Proposta experimental gerada"/></a>}
      <a className="so-link" href="/admin/social-ia" target="_blank" rel="noreferrer">Comparar propostas e refinar no Creative Lab</a>
    </section>}
  </>;
}
