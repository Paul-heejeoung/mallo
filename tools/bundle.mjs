import { build } from 'esbuild'; import fs from 'node:fs';
const targets = ['build/app', 'android/app/src/main/assets/app'];
for (const out of targets) {
  if (out.startsWith('android') && !fs.existsSync('android/app')) continue;
  fs.mkdirSync(out, { recursive: true });
  await build({ entryPoints: ['ui/main.js'], bundle: true, format: 'esm', target: ['chrome100'], outfile: `${out}/app.js`, minify: false, charset: 'utf8', logLevel: 'warning', supported: { 'top-level-await': true } });
  for (const f of ['index.html', 'style.css']) fs.copyFileSync(`ui/${f}`, `${out}/${f}`);
}
console.log('묶음 완료');
