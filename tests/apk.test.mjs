// 기본판은 막히는 권한이 없어야 설치가 쉽다. 전화와 연락처는 휴대폰의 화면으로 잇기만 하므로 그 권한도 달라고 하지 않는다
import test from 'node:test'; import assert from 'node:assert/strict'; import { existsSync, readFileSync, readdirSync } from 'node:fs'; import { execFileSync } from 'node:child_process';
const at = (f) => new URL(`../${f}`, import.meta.url).pathname, NO = ['BIND_ACCESSIBILITY', 'BIND_NOTIFICATION', '_SMS', 'CALL_PHONE', '_CONTACTS', 'CALL_LOG'], bad = (s) => s.match(new RegExp(`[\\w.]*(${NO.join('|')})\\w*`, 'g')) ?? [];

test('기본판에 들어가는 매니페스트에 막히는 권한이 없다', () => {
  for (const f of ['android/app/src/main/AndroidManifest.xml', 'android/app/src/basic/AndroidManifest.xml']) if (existsSync(at(f))) assert.deepEqual(bad(readFileSync(at(f), 'utf8')), [], f);
  assert.ok(bad(readFileSync(at('android/app/src/full/AndroidManifest.xml'), 'utf8')).length >= 2, '이 시험이 전체판의 권한은 알아본다'); assert.deepEqual(bad('android.permission.READ_SMS android.permission.RECEIVE_SMS android.permission.READ_CONTACTS').length, 3);
});
test('배포용 설치 파일을 만드는 스크립트도 같은 권한을 막는다', () => { const s = readFileSync(at('tools/build-apk.sh'), 'utf8').split('\n').find((l) => l.includes('aapt2')); for (const n of NO) assert.ok(s?.includes(n), n); });
/** 라이브러리가 몰래 더하는 권한은 합쳐진 뒤에야 보인다 */
test('빌드한 기본판 설치 파일에 막히는 권한이 없다', (t) => {
  const apk = at('android/app/build/outputs/apk/basic/debug/app-basic-debug.apk'), tools = `${process.env.ANDROID_HOME ?? `${process.env.HOME}/Library/Android/sdk`}/build-tools`; if (!existsSync(apk) || !existsSync(tools)) return t.skip('빌드한 파일이 없다');
  const x = execFileSync(`${tools}/${readdirSync(tools).sort().at(-1)}/aapt2`, ['dump', 'xmltree', '--file', 'AndroidManifest.xml', apk], { encoding: 'utf8', maxBuffer: 1e8 }); assert.match(x, /android\.permission\.INTERNET/); assert.match(x, /com\.android\.alarm\.permission\.SET_ALARM/); assert.deepEqual(bad(x), []);
});
