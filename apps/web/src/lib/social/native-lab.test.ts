import sharp from "sharp";
import { afterEach, expect, it, vi } from "vitest";
import { DIRECTOR, IMAGE_MODEL, digest, finishLabImage, nativeImage, responseBody, type LabImage, type Snapshot } from "./native-lab";

const raw = Buffer.from("reference");
const primary: LabImage = {role:"primary", bytes:raw, mime:"image/png", path:"ref-0", hash:digest(raw)};
const instagram: LabImage = {...primary, role:"instagram", bytes:Buffer.from("secondary"), path:"ref-1"};
const s: Snapshot = {name:"Dumare",brief:"Campanha editorial",objective:"Reservas",mandatory:"À mesa.",manual:"Manual art direction",
  brand:"Brand kit", company:"Restaurante",format:"feed",modify:false,refs:[primary,instagram]};
afterEach(()=>vi.unstubAllGlobals());

it("envia pixels ordenados e mantém a tool e o diretor fixos também no refinamento",()=>{
  const body=responseBody(s,[primary,instagram]);
  expect(body.model).toBe(DIRECTOR);
  expect(body.tools[0]).toMatchObject({type:"openrouter:image_generation", parameters:{model:IMAGE_MODEL}});
  expect(body.input[0].content[0].text).toContain(s.mandatory);
  expect(body.input[0].content.slice(1).map(i=>i.image_url)).toEqual([primary,instagram].map(r=>`data:image/png;base64,${r.bytes.toString("base64")}`));
  const edit=responseBody(s,[primary,instagram],{id:"resp_case",edit:"Preserve o prato",final:"final-render"});
  expect(edit).not.toHaveProperty("previous_response_id");
  expect(edit).not.toHaveProperty("store");
  expect(edit.input[0].content.slice(0,3)).toEqual(body.input[0].content);
  expect(edit.input[0].content.at(-1)?.image_url).toBe("final-render");
  expect(edit.instructions).toBe(body.instructions);
});
it("usa a Images API do OpenRouter com os arquivos reais ou apenas com o prompt",async()=>{
  const fetcher=vi.fn(async()=>Response.json({data:[{b64_json:"eA=="}]}));
  vi.stubGlobal("fetch",fetcher);
  await nativeImage("B","test",s,[primary,instagram]);
  await nativeImage("B","test",{...s,refs:[]},[]);
  const [[edit,first],[gen,second]]=fetcher.mock.calls as unknown as [string,RequestInit][];
  expect(edit).toBe("https://openrouter.ai/api/v1/images");
  expect(JSON.parse(String(first.body)).input_references.map((r:{image_url:{url:string}})=>r.image_url.url)).toEqual([primary,instagram].map(r=>`data:image/png;base64,${r.bytes.toString("base64")}`));
  expect(gen).toBe(edit);
  expect(JSON.parse(String(second.body))).not.toHaveProperty("input_references");
  expect(JSON.parse(String(second.body))).toMatchObject({model:IMAGE_MODEL,quality:"high"});
});
it("registra revised_prompt se presente e não tenta outro modelo após recusa",async()=>{
  const fetcher=vi.fn().mockResolvedValueOnce(Response.json({id:"resp",model:DIRECTOR,status:"completed",output:[
    {type:"openrouter:image_generation",status:"completed",result:"data:image/png;base64,eA==",prompt:"Tool prompt",id:"ig"}]}))
    .mockResolvedValueOnce(Response.json({error:{code:"model_not_found"}},{status:404}));
  vi.stubGlobal("fetch",fetcher);
  const generated=await nativeImage("C","test",s,[primary]);
  expect(generated.bytes.toString()).toBe("x");
  expect(generated.trace).toMatchObject({tool_prompt:"Tool prompt",revised_prompt:null});
  await expect(nativeImage("C","test",s,[primary])).rejects.toThrow("model_not_found");
  expect(fetcher).toHaveBeenCalledTimes(2);
});
it("compõe os pixels originais só quando o assunto está protegido",async()=>{
  const color=(w:number,h:number,background:string)=>sharp({create:{width:w,height:h,channels:3,background}}).png().toBuffer();
  const [bg,photo]=await Promise.all([color(40,40,"#112233"),color(40,20,"#cc8844")]);
  const pixel=async(modify:boolean)=>[...await sharp(await finishLabImage(bg,[{...primary,bytes:photo}],modify)).extract({left:20,top:30,width:1,height:1}).removeAlpha().raw().toBuffer()];
  expect(await pixel(false)).toEqual([204,136,68]);
  expect(await pixel(true)).toEqual([17,34,51]);
});
