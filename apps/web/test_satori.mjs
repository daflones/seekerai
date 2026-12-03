import { ImageResponse } from 'next/og.js';
import { readFileSync, writeFileSync } from 'fs';
const jpg = readFileSync('C:/Users/vanes/AppData/Local/Temp/e2e/base_img.png'); // bytes jpeg
const b64 = jpg.toString('base64');
const W = 400, H = 400;
// teste 1: img com data:image/jpeg
try {
  const el = { type: 'div', props: { style: { width: W, height: H, display: 'flex', position: 'relative', background: '#171226' }, children: [
    { type: 'img', props: { src: 'data:image/jpeg;base64,' + b64, style: { position: 'absolute', left: '0%', top: '0%', width: '100%', height: '100%', objectFit: 'cover' } } },
    { type: 'div', props: { style: { position: 'absolute', left: '10%', top: '10%', color: '#fff', fontSize: 24 }, children: 'TEXTO TESTE' } },
  ] } };
  const png = Buffer.from(await new ImageResponse(el, { width: W, height: H }).arrayBuffer());
  writeFileSync('C:/Users/vanes/AppData/Local/Temp/e2e/satori_jpeg.png', png);
  console.log('data:image/jpeg OK ->', png.length, 'bytes');
} catch (e) { console.log('data:image/jpeg FAIL:', e.message?.slice(0,200)); }
// teste 2: mesma coisa rotulada image/png (bytes jpeg) — reproduz o bug
try {
  const el = { type: 'div', props: { style: { width: W, height: H, display: 'flex', position: 'relative', background: '#171226' }, children: [
    { type: 'img', props: { src: 'data:image/png;base64,' + b64, style: { position: 'absolute', left: '0%', top: '0%', width: '100%', height: '100%', objectFit: 'cover' } } },
  ] } };
  const png = Buffer.from(await new ImageResponse(el, { width: W, height: H }).arrayBuffer());
  writeFileSync('C:/Users/vanes/AppData/Local/Temp/e2e/satori_mislabel.png', png);
  console.log('data:image/png(jpeg) OK ->', png.length, 'bytes');
} catch (e) { console.log('data:image/png(jpeg) FAIL:', e.message?.slice(0,200)); }
