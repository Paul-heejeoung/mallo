// 정해지지 않은 이름을 쓰면 그 줄이 돌 때에야 멈춘다. 드물게 도는 줄도 미리 찾아 둔다
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const run = (...a) => spawnSync(process.execPath, ['--expose-internals', '--no-warnings', 'tools/names.mjs', ...a], { encoding: 'utf8' });
test('정해지지 않은 이름을 쓰는 곳이 없다', (t) => {
  const f = join(mkdtempSync(join(tmpdir(), 'mallo-names-')), 'a.js'); writeFileSync(f, "import { a } from './b.js';\nexport const go = ({ x, y = a }) => { const z = x + y; return zz + z; };\n");
  const bad = run(f); if (/ERR_|Cannot find/.test(bad.stderr)) return t.skip('이 노드에는 코드를 읽는 부품이 없다'); assert.match(bad.stdout, /a\.js: zz \(2줄\)/, '잘못 쓴 이름은 찾아낸다'); assert.equal(bad.status, 1);
  const r = run(); assert.equal(r.status, 0, r.stdout); assert.ok(+r.stdout.match(/파일 (\d+)개/)[1] > 50, r.stdout);
});
