// 어느 맥에서 무엇을 돌릴지 정한다. voiceover-app.yml이 부르고, 맥 한 대에 한 줄씩 돌려준다.
// SETS: 쉼표로 이은 묶음 이름. 이름 뒤에 @macos-26처럼 붙이면 그 맥에서 돈다. RUN: 묶음 대신 직접 적은 한 줄(예: app.mjs --own --only missed)
const ALL = {
  // 0.7부터: 다른 프로그램을 쓰다가 부르기
  new: 'app.mjs --only mic,call,typing,denied,again', // 처음 쓰는 맥. 손쉬운 사용 권한이 없다
  own1: 'app.mjs --own --only call,long,again', // 권한을 켠 맥
  own2: 'app.mjs --own --used --only question,missed,typing,window',
  // 고칠 제안(proposal.patch)을 이 시험에서만 덧댄 0.7
  fix1: 'app.mjs --fixed --own --only call,long,cut,again', fix2: 'app.mjs --fixed --own --used --only question,missed,typing,window', fix3: 'app.mjs --fixed --only call,typing,denied,again', fix4: 'app.mjs --fixed --used --only start,shut',
  cut: 'app.mjs --own --used --only cut', start: 'app.mjs --used --only start,shut', // 여러 번 켜 보기, 창을 닫은 뒤 부르기
  // 말로를 앞에 두고 써 보기
  walk1: 'app.mjs --only ear,first,weather,again', walk2: 'app.mjs --only ask,closed', walk3: 'app.mjs --only confirm,job,things', walk4: 'app.mjs --only settings,vo',
  // 들려주는 방법 견주기 (시험용 작은 앱)
  ways: 'compare/compare.mjs --when key --times 3 --ways before,beforeNotify,beforeLive,front150,front250,before:h2,before:label,beforeAgain --deny yes',
  shape: 'compare/compare.mjs --when key --times 2 --ways front400,front400:tail,front400:namedSpan,front400:named,front400:div,front400:span,front400:note', // 답 뒤에 붙는 말을 줄이는 모양 찾기
  note: 'compare/compare.mjs --when key --times 2 --ways front400:noteNamed,before:note,before:noteNamed,front400:noteMore,front150:noteNamed',
};
for (const n of [1, 2, 3, 4]) for (const [k, v] of [['focus', 'focus'], ['named', 'note']]) ALL[k + n] = ALL[`fix${n}`].replace('--fixed', `--fixed ${v}`); // 둘째 제안(proposal-focus.patch), 셋째 제안(proposal-note.patch)
const { SETS = '', RUN = '', OS = '', SOURCE = '' } = process.env, os = OS || 'xcode-27';
const list = RUN ? [{ name: 'run', os, run: RUN }] : (SETS || 'new,own1,own2').split(',').map((x) => { const [k, at] = x.trim().split('@'); if (!ALL[k]) throw new Error(`그런 묶음이 없음: ${k}. 있는 것: ${Object.keys(ALL).join(', ')}`); return { name: `${k}-${at || os}`, os: at || os, run: ALL[k] }; });
for (const x of list) if (x.run.startsWith('app.mjs')) x.run += SOURCE ? ' --source' : ' --app /Applications/Mallo.app';
console.log(`list=${JSON.stringify(list)}`);
