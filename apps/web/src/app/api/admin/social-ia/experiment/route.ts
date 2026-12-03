import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import sharp from "sharp";
import { verifiedSession } from "@/lib/auth/session";
import { authRateLimit } from "@/lib/auth/rate-limit";
import { allowedOrigin } from "@/lib/auth/validation";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getSecret } from "@/lib/social/ai";
import { sniffImageMime } from "@/lib/social/layers";
import { runArtLab } from "@/lib/social/pipeline";
import { colorDigestForAD } from "@/lib/social/color-kit";
import { typoDigestForAD } from "@/lib/social/typography-kit";
import { DIRECTOR, IMAGE_MODEL, digest, finishLabImage, labPrompt, nativeImage, type LabImage, type Snapshot } from "@/lib/social/native-lab";

export const runtime = "nodejs";
export const maxDuration = 300;
const uuid = z.string().uuid();
const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("freeze"), workspace: uuid, brief: z.string().trim().max(1500).default(""),
    objective: z.string().max(500), mandatory: z.string().max(800), manual: z.string().trim().max(5000),
    format: z.enum(["feed", "portrait"]), modify: z.boolean(),
    images: z.array(z.object({ role: z.enum(["primary","style","instagram","design","logo"]), data: z.string().max(3_000_000) })).max(6) }),
  z.object({ action: z.literal("run"), caseId: uuid, sampleId: uuid, mode: z.enum(["A","B","C"]), confirm: z.literal(true),
    parent: uuid.optional(), edit: z.string().trim().min(1).max(1200).optional() }),
  z.object({ action: z.literal("judge"), id: uuid, approved: z.boolean(), billed: z.number().nonnegative().max(1000).nullable() }),
]);
const json = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });
const bucketName = "art-lab";

export async function GET(req: NextRequest) {
  if ((await verifiedSession())?.profile?.role !== "admin") return json({error:"Acesso administrativo necessário."},403);
  const db = createSupabaseAdminClient();
  if (req.nextUrl.searchParams.get("readiness") === "C") {
    const [cases, samples, bucket, key] = await Promise.all([
      db.from("art_lab_cases").select("id").limit(0),
      db.from("art_lab_samples").select("id").limit(0),
      db.storage.getBucket(bucketName),
      getSecret("OPENROUTER_API_KEY"),
    ]);
    const problems = [];
    if (cases.error || samples.error || bucket.error) problems.push(
      "O banco ou o armazenamento privado do experimento está indisponível. Verifique a migração 202612170000_native_art_lab.sql no Supabase configurado.");
    if (!key) problems.push("Configure OPENROUTER_API_KEY no servidor.");
    return problems.length ? json({error:problems.join(" ")+" Nenhuma geração iniciada."},503) : json({ready:true});
  }
  const id = req.nextUrl.searchParams.get("case");
  if (!id) {
    const list = await db.from("art_lab_cases").select("id,workspace_id,created_at").order("created_at",{ascending:false}).limit(50);
    return list.error ? json({error:"Histórico indisponível. Confira a migração do laboratório."},503) : json({cases:list.data});
  }
  if (!uuid.safeParse(id).success) return json({error:"Caso inválido."},400);
  const [c, samples] = await Promise.all([db.from("art_lab_cases").select("*").eq("id",id).single(),
    db.from("art_lab_samples").select("*").eq("case_id",id).order("created_at")]);
  if (c.error || samples.error) return json({error:"Caso ou histórico indisponível."},404);
  const bucket = db.storage.from(bucketName);
  const sign = async (path: string) => (await bucket.createSignedUrl(path,1800)).data?.signedUrl;
  const snapshot = c.data.snapshot as Snapshot;
  return json({snapshot, refs: await Promise.all(snapshot.refs.map(async r => ({...r,url:await sign(r.path)}))),
    samples:await Promise.all(samples.data.map(async r => ({...r,url:r.status==="done" ? await sign(`${id}/${r.id}.png`) : null})))});
}

export async function POST(req: NextRequest) {
  if (!allowedOrigin(req.headers.get("origin"))) return json({error:"Origem inválida."},403);
  const session = await verifiedSession();
  if (session?.profile?.role !== "admin") return json({error:"Acesso administrativo necessário."},403);
  const limit = await authRateLimit("admin-social-ia", session.user.id,req.headers);
  if (!limit.allowed) return json({error:"Aguarde antes de tentar novamente."},429);
  if (Number(req.headers.get("content-length")) > 12_000_000) return json({error:"Imagens muito grandes."},413);
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({error:"Confira os campos e limites do laboratório."},400);
  const b = parsed.data;
  const db = createSupabaseAdminClient();
  const bucket = db.storage.from(bucketName);
  if (b.action === "judge") {
    const {error,data} = await db.from("art_lab_samples").update({approved:b.approved,billed_usd:b.billed}).eq("id",b.id).in("status",b.approved?["done"]:["done","failed"]).select("id").maybeSingle();
    return error || !data ? json({error:"Avaliação não salva."},400) : json({ok:true});
  }
  if (b.action === "freeze") {
    const id = crypto.randomUUID();
    if (["primary","logo"].some(role=>b.images.filter(i=>i.role===role).length>1)) return json({error:"Use só uma referência principal e uma logo."},400);
    const [ws,kit,diag] = await Promise.all([
      db.from("social_workspaces").select("nome").eq("id",b.workspace).single(),
      db.from("brand_kits").select("kit").eq("workspace_id",b.workspace).eq("status","aprovado").order("versao",{ascending:false}).limit(1).maybeSingle(),
      db.from("social_diagnostics").select("conteudo").eq("workspace_id",b.workspace).order("created_at",{ascending:false}).limit(1).maybeSingle(),
    ]);
    if (ws.error || kit.error || diag.error) return json({error:"Falha ao carregar a identidade do espaço."},400);
    const k = kit.data?.kit ?? {}, d = diag.data?.conteudo ?? {};
    const s:Snapshot = {name:ws.data.nome,brief:b.brief,objective:b.objective,mandatory:b.mandatory,manual:b.manual,modify:b.modify,format:b.format,
      brand:[colorDigestForAD(k),typoDigestForAD(k.fontes ?? {}),JSON.stringify(k.direcao_arte ?? {}),JSON.stringify(k.tom_voz ?? {})].join("\n").slice(0,8000),
      company:[d.nicho,d.publico_alvo,d.posicionamento_atual].filter(v=>typeof v==="string").join("; ").slice(0,1200),refs:[]};
    const files = b.images.sort((a,b)=>Number(b.role==="primary")-Number(a.role==="primary")).map(r=>({...r,bytes:Buffer.from(r.data,"base64")}));
    if (files.some(r=>!["image/png","image/jpeg","image/webp"].includes(sniffImageMime(r.bytes) ?? ""))) return json({error:"Use arquivos PNG, JPEG ou WebP."},400);
    try {
      for (const [i,file] of files.entries()) {
        try { await sharp(file.bytes,{limitInputPixels:24_000_000}).metadata(); }
        catch { return json({error:`A referência ${i+1} não pôde ser lida. Use uma imagem válida de até 24 megapixels.`},400); }
        const path = `${id}/ref-${i}`, mime = sniffImageMime(file.bytes)!;
        const {error} = await bucket.upload(path,file.bytes,{contentType:mime});
        if (error) return json({error:`Falha ao salvar a referência ${i+1} no bucket privado art-lab. Verifique se o bucket existe e permite gravação pelo servidor.`},503);
        s.refs.push({role:file.role,path,hash:digest(file.bytes),mime});
      }
      const {error} = await db.from("art_lab_cases").insert({id,workspace_id:b.workspace,snapshot:s});
      if (error) return json({error:"Não foi possível registrar o caso em art_lab_cases. Confira a migração do laboratório e as permissões do servidor."},503);
      return json({caseId:id});
    } catch {return json({error:"Falha de comunicação ao salvar o caso no Supabase. Nenhuma geração iniciada."},503);}
  }
  if (Boolean(b.parent)!==Boolean(b.edit) || (b.parent && b.mode!=="C")) return json({error:"Continuidade disponível só no modo C."},400);
  const {data:c} = await db.from("art_lab_cases").select("*").eq("id",b.caseId).single();
  if (!c) return json({error:"Caso não encontrado."},404);
  const s = c.snapshot as Snapshot;
  if (b.mode==="B" && !s.manual) return json({error:"Para comparar o modo B, congele um caso com prompt manual."},400);
  const cap = await db.from("app_settings").select("value").eq("key","social_lab_max_usd").maybeSingle();
  const estimate = b.mode==="C" ? .40 : .20;
  if (cap.error || !(estimate <= Number(cap.data?.value ?? 1.5))) return json({error:"Estimativa acima do limite do laboratório ou limite indisponível."},402);
  const parent = b.parent ? (await db.from("art_lab_samples").select("trace").eq("case_id",b.caseId).eq("id",b.parent).eq("mode","C").eq("status","done").maybeSingle()).data : null;
  if (b.parent && !parent?.trace?.response_id) return json({error:"Amostra anterior inválida para este caso."},400);
  const trace: Record<string,unknown> = { estimate_usd:estimate, quality:"high", format:s.format,model:IMAGE_MODEL,
    director:b.mode==="C"?DIRECTOR:null,inputs:s.refs.map(r=>({role:r.role,sha256:r.hash})), prompt:b.edit ?? (b.mode==="B"?`${s.manual}\n\n`:"")+labPrompt(s), edit:b.edit, fallback:b.mode==="A"?"cadeias de texto do baseline; gerador fixo":"nenhum" };
  const ins = await db.from("art_lab_samples").insert({id:b.sampleId,case_id:b.caseId,mode:b.mode,parent_id:b.parent,trace});
  if (ins.error) return json({error:"Não foi possível reservar esta amostra. Nenhuma geração iniciada."},409);
  const t0 = Date.now();
  try {
    const load = async (path:string) => {
      const file = await bucket.download(path);
      if (file.error || !file.data) throw Error("Arquivo congelado indisponível.");
      return Buffer.from(await file.data.arrayBuffer());
    };
    const refs: LabImage[] = await Promise.all(s.refs.map(async r=>{
      const bytes = await load(r.path);
      if (digest(bytes)!==r.hash) throw Error("Hash da referência mudou.");
      return {...r,bytes};
    }));
    let raw: Buffer;
    if (b.mode==="A") {
      const urls = await Promise.all(refs.map(async r=>{
        const link = await bucket.createSignedUrl(r.path,900);
        if (!link.data) throw Error("Não foi possível autorizar a referência.");
        return link.data.signedUrl;
      }));
      const baseline = await runArtLab({admin:db,ws:{id:c.workspace_id,nome:s.name,user_id:session.user.id,lead_id:null,status:"lab",dados:{},preferencias:{},instagram:null},
        kit:null,diag:null,lead:null,formato:s.format,modelos:[IMAGE_MODEL],prompt:s.brief,direcao:s.brand.slice(0,500),
        refImages:urls,experiment:{context:labPrompt(s),roles:refs.map(r=>r.role)}});
      const result = baseline.resultados[0];
      Object.assign(trace,{prompt:result?.finalPrompt,copy:baseline.copy,briefing:baseline.briefing,models:result?.models, image_cost_usd:result?.costUsd,review:result?.review});
      if (!result?.url) throw Error(result?.erro ?? "Baseline sem imagem.");
      if (result.url.startsWith("data:image/")) raw = Buffer.from(result.url.split(",")[1],"base64");
      else {
        const res = await fetch(result.url,{signal:AbortSignal.timeout(30000)});
        if (!res.ok) throw Error("Imagem do baseline indisponível.");
        raw = Buffer.from(await res.arrayBuffer());
      }
    } else {
      const key = await getSecret("OPENROUTER_API_KEY");
      if (!key) throw Error("OPENROUTER_API_KEY ausente no servidor.");
      const previous = b.parent && parent ? {id:parent.trace.response_id,edit:b.edit!,final:`data:image/png;base64,${(await load(`${b.caseId}/${b.parent}.png`)).toString("base64")}`} : undefined;
      const result = await nativeImage(b.mode,key,s,refs,previous);
      raw = result.bytes; Object.assign(trace,result.trace,{parent_request_id:previous?.id});
    }
    const final = await finishLabImage(raw,refs,s.modify);
    const {error} = await bucket.upload(`${b.caseId}/${b.sampleId}.png`,final,{contentType:"image/png"});
    if (error) throw Error("Falha ao guardar a arte.");
    trace.ms=Date.now()-t0;
    const done = await db.from("art_lab_samples").update({status:"done",trace}).eq("id",b.sampleId);
    if (done.error) throw Error("Falha ao salvar o histórico.");
    return json({id:b.sampleId});
  } catch(e) {
    trace.ms=Date.now()-t0; trace.error=e instanceof Error ? e.message.slice(0,240) : "Falha no experimento.";
    await db.from("art_lab_samples").update({status:"failed",trace}).eq("id",b.sampleId);
    return json({error:trace.error},502);
  }
}
