// 작은 도우미가 배운 문장에 나온 낱말을 뜻마다 모아 core/helper-words.js 로 적는다. helper-data.mjs 를 고치면 다시 돌린다.
import fs from 'node:fs';
import { DATA, expand } from './helper-data.mjs';
const SKIP = new Set(['task', 'weather', 'open_app', 'press', 'calendar', 'read_screen', 'unmask', 'connect', 'connect_service', 'what_ai']); // 앱, 곳, 버튼 이름처럼 끝이 없는 말이 들어간다
const out = Object.fromEntries(Object.keys(DATA).filter((k) => !SKIP.has(k)).map((k) => [k, [...new Set(DATA[k].flatMap(expand).flatMap((s) => s.replace(/[.,!?~]/g, '').split(/\s+/)).filter(Boolean))].sort().join(' ')]));
fs.writeFileSync('core/helper-words.js', `// tools/helper-words.mjs 가 만든다. 손으로 고치지 않는다.\nexport const WORDS = ${JSON.stringify(out, null, 1).replace(/"(\w+)":/g, '$1:')};\n`);
console.log(Object.entries(out).map(([k, v]) => `${k} ${v.split(' ').length}`).join(', '));
