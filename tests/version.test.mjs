// 판 번호가 두 곳에 적힌다. 하나만 고치면 새 버전 알림이 틀리므로 맞춰 본다
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
test('안드로이드와 컴퓨터의 판 번호가 같다', () => { const v = JSON.parse(fs.readFileSync('package.json')).version; assert.equal(fs.readFileSync('android/app/build.gradle', 'utf8').match(/versionName\D+([\d.]+)/)[1], v); });
