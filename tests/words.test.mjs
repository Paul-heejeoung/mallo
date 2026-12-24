import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { BANNED } from '../core/words.js'; import { ANSWERS } from '../core/connect.js'; import { speakable, josa } from '../core/text.js';
test('들려주는 말에 전문 용어가 없다', () => {
  for (const f of ['core/app.js', 'core/connect.js', 'core/skills.js', 'core/speaker.js', 'core/llm.js', 'core/services.js', 'core/gate.js']) {
    const src = fs.readFileSync(f, 'utf8').replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
    for (const m of src.matchAll(/(['`])((?:(?!\1)[^\\\n]|\\.)*[가-힣](?:(?!\1)[^\\\n]|\\.)*(?:요|다|까요|세요)[.?!]?)\1/g)) { const t = m[2].replace(/\$\{[^}]*\}/g, ''); assert.ok(!BANNED.test(t), `${f}: ${t}`); }
  }
  for (const a of Object.values(ANSWERS).flat()) assert.ok(!BANNED.test(a), a);
});
test('귀로 듣기 좋게 바꾼다', () => {
  assert.equal(speakable('## 결과\n- **KTX** 09:30 출발 [예매](https://a.b)'), '결과\nKTX 오전 9시 30분 출발 예매');
  assert.equal(speakable('2026-12-24 😀 습도 45%'), '2026년 12월 24일 습도 45퍼센트');
  assert.equal(speakable('02-123-4567'), '0 2, 1 2 3, 4 5 6 7');
});
test('조사', () => { assert.equal(josa('카카오톡', '을/를'), '카카오톡을'); assert.equal(josa('서울', '으로/로'), '서울로'); assert.equal(josa('금액', '이/가'), '금액이'); assert.equal(josa('전화번호', '이/가'), '전화번호가'); });
