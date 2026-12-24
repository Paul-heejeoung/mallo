// 기기별 소리 알아듣기 부품을 내려받아 build/native/ 에 푼다 (예: darwin-arm64, darwin-x64, win-x64)
import { execFileSync as run } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path';
const v = JSON.parse(fs.readFileSync('node_modules/sherpa-onnx-node/package.json')).version;
for (const t of process.argv.slice(2)) {
  const out = path.resolve('build/native', t); if (fs.existsSync(path.join(out, 'sherpa-onnx.node'))) continue;
  fs.mkdirSync(out, { recursive: true });
  const tgz = run('npm', ['pack', `sherpa-onnx-${t}@${v}`, '--silent', '--pack-destination', out], { encoding: 'utf8' }).trim().split('\n').pop();
  run('tar', ['-xzf', path.join(out, tgz), '--strip-components=1', '-C', out]); fs.unlinkSync(path.join(out, tgz)); console.log(t, v, fs.readdirSync(out).join(' '));
}
