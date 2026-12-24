// 점자블록 모양 아이콘을 그린다: 위는 줄무늬(가도 됨), 아래는 점(멈춤)
import { chromium } from 'playwright'; import fs from 'node:fs';
const bars = [0, 1, 2, 3].map((i) => `<rect x="${212 + i * 160}" y="190" width="120" height="300" rx="56"/>`).join('');
const dots = [0, 1, 2, 3].map((i) => `<circle cx="${272 + i * 160}" cy="600" r="62"/><circle cx="${272 + i * 160}" cy="772" r="62"/>`).join('');
export const svg = (pad = 1) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${pad ? '0 0 1024 1024' : '100 100 824 824'}"><rect x="100" y="100" width="824" height="824" rx="${pad ? 184 : 0}" fill="#ffd21f"/><g fill="#111">${bars}${dots}</g></svg>`;
const b = await chromium.launch({ channel: 'chrome' }); const p = await b.newPage({ viewport: { width: 1024, height: 1024 } });
const shot = async (file, size, pad) => { fs.mkdirSync(file.split('/').slice(0, -1).join('/'), { recursive: true }); await p.setViewportSize({ width: size, height: size }); await p.setContent(`<body style="margin:0;background:transparent">${svg(pad).replace('<svg', `<svg width="${size}" height="${size}" style="display:block"`)}`); await p.screenshot({ path: file, omitBackground: true }); };
await shot('desktop/assets/icon.png', 1024, 1); await shot('site/icon-512.png', 512, 0); await shot('site/icon-180.png', 180, 0);
fs.writeFileSync('site/icon.svg', svg(1)); await b.close();
