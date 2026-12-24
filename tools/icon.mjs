// 말로 아이콘: 손에 오는 신호의 짧게(점), 길게(막대), 짧게(점)
import { chromium } from 'playwright'; import fs from 'node:fs';
export const svg = (pad = 1) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${pad ? '0 0 1024 1024' : '100 100 824 824'}"><rect x="100" y="100" width="824" height="824" rx="${pad ? 232 : 0}" fill="#ffc92e"/><g fill="#171a2c"><circle cx="274" cy="512" r="72"/><rect x="432" y="244" width="160" height="536" rx="80"/><circle cx="750" cy="512" r="72"/></g></svg>`;
const b = await chromium.launch({ channel: 'chrome' }); const p = await b.newPage({ viewport: { width: 1024, height: 1024 } });
const shot = async (file, size, pad) => { fs.mkdirSync(file.split('/').slice(0, -1).join('/'), { recursive: true }); await p.setViewportSize({ width: size, height: size }); await p.setContent(`<body style="margin:0;background:transparent">${svg(pad).replace('<svg', `<svg width="${size}" height="${size}" style="display:block"`)}`); await p.screenshot({ path: file, omitBackground: true }); };
await shot('desktop/assets/icon.png', 1024, 1); await shot('site/icon-512.png', 512, 0); await shot('site/icon-180.png', 180, 0);
fs.writeFileSync('site/icon.svg', svg(1)); await b.close();
