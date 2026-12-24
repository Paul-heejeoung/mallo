import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { createRequire } from 'node:module';
const { makeBox } = createRequire(import.meta.url)('../desktop/secrets.cjs');
test('맥 열쇠 보관: 잠그고 다시 켜도 열리고, 파일은 나만 읽고, 키체인은 부르지 않는다', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'mallo-')); const never = new Proxy({}, { get() { throw new Error('키체인을 불렀다'); } });
  const mk = () => makeBox({ dir: () => d, safeStorage: never, platform: 'darwin' });
  const v = mk().seal('비밀 abc'); assert.ok(!JSON.stringify(v).includes('abc')); assert.equal(mk().open(v), '비밀 abc');
  assert.equal(fs.statSync(path.join(d, 'lock.bin')).mode & 0o777, 0o600); assert.equal(mk().open({ f: 'AAAA' }), null);
});
