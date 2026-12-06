import { it } from "vitest";
import sharp from "sharp";
import { extractAdaptive } from "./logo-engine";
it("dbg2", async () => {
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400"><rect width="400" height="400" fill="#ffffff"/><circle cx="200" cy="200" r="120" fill="none" stroke="#111111" stroke-width="40"/><text x="200" y="215" font-size="52" font-family="serif" text-anchor="middle" fill="#111111">DM</text></svg>';
  const buf=await sharp(Buffer.from(svg)).png().toBuffer();
  const r=await extractAdaptive(buf);
  console.log("method",r!.method,"cov",r!.alphaCoverage,"int",JSON.stringify({rem:r!.interiorRemoved,kept:r!.interiorKept,amb:r!.interiorAmbiguous}),"dims",r!.w,r!.h,"warn",r!.warnings);
  const {data,info}=await sharp(r!.png).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  const a=(x:number,y:number)=>data[(y*info.width+x)*info.channels+3];
  for(const [x,y,l] of [[2,2,"canto"],[140,20,"topo-anel"],[140,140,"centro"],[140,250,"baixo"]] as const) console.log(l,a(x,y));
});
