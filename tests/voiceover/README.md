# 맥판을 보이스오버로 써 보기

깃허브의 맥에서 진짜 보이스오버를 켜고, 키보드만으로 말로를 쓰고, **들리는 말을 그대로** 적습니다. 쓰시는 맥에서는 돌지 않게 막아 두었습니다. 보이스오버를 켜고 소리 장치와 권한을 바꾸기 때문입니다.

## 돌리기

`vo-lab` 가지에 `tests/voiceover/**`(이 글은 빼고)나 `.github/workflows/voiceover-app.yml`을 올리면 저절로 돕니다. 올리지 않고 돌리려면 이렇게 합니다.

```
# 어떤 가지의 소스로 (시험 도구는 vo-lab의 것을 쓴다)
gh workflow run voiceover-app.yml -R Paul-heejeoung/mallo --ref vo-lab -f branch=desk-07
# 공개된 판으로 (branch를 비우면 tag의 앱을 받아서 쓴다)
gh workflow run voiceover-app.yml -R Paul-heejeoung/mallo --ref vo-lab -f tag=v0.7.0
# 묶음을 골라서. 이름 뒤에 @macos-26을 붙이면 macOS 26에서 돈다
gh workflow run voiceover-app.yml -R Paul-heejeoung/mallo --ref vo-lab -f branch=desk-07 -f sets=own1,own1@macos-26,ways
# 한 갈래만, 또는 견주기를 직접 적어서
gh workflow run voiceover-app.yml -R Paul-heejeoung/mallo --ref vo-lab -f branch=desk-07 -f run="app.mjs --own --used --only missed"
gh workflow run voiceover-app.yml -R Paul-heejeoung/mallo --ref vo-lab -f run="compare/compare.mjs --when key,typing --times 2 --ways front400,output"
```

결과 받기: `gh run download <실행 번호> -R Paul-heejeoung/mallo -D <폴더>`. 묶음 하나에 맥 한 대, 10분 안쪽입니다. 맥은 한꺼번에 다섯 대까지 돕니다. 맥이 모자라 15분 안에 배정되지 않으면 깃허브가 그 묶음을 취소합니다. 그때는 `gh run rerun <실행 번호> --failed -R Paul-heejeoung/mallo`로 그것만 다시 돌립니다.

## 묶음 (`plan.mjs`)

| 이름 | 하는 일 |
|---|---|
| new | 처음 쓰는 맥. 손쉬운 사용 권한이 없는 말로를 처음 켜고, 텍스트 편집기에서 단축키로 부르고, 권한을 묻는 말 듣기, 두 번째로 켜기 |
| own1, own2 | 권한을 켠 맥. 짧은 답과 여러 줄 답, Esc와 커맨드 탭, 여쭙는 말, 놓친 답, 치는 동안 온 답, "지금 창 읽어 줘" |
| fix1, fix2, fix3, fix4 | 고칠 제안(`proposal.patch`)을 덧댄 0.7로 own1, own2, new, start와 같은 일. 제안은 깃허브 맥이 받은 사본에만 덧대고, 저장소의 앱 파일은 바꾸지 않는다 |
| focus1~4 | **권하는 제안**(`proposal-focus.patch`)을 덧댄 0.7로 fix1~4와 같은 일. 첫째는 초점을 먼저 두고 알림말로 읽어 주고, 이것은 창을 먼저 가져오고 0.4초 뒤에 초점을 옮긴다 |
| named1~4 | 셋째 제안(`proposal-note.patch`): 둘째에 더해, 초점이 갈 답 글을 role=note, 이름 "답"으로 올린다. 답 뒤의 "그룹이(가) 비어 있음"은 없어지지만, 커맨드 탭으로 돌아오면 같은 답을 또 읽고 "자세한 내용이 1개 이어져요"가 "및 1개의 항목"으로 들려서 권하지 않는다 |
| shape | 답 뒤에 붙는 "그룹이(가) 비어 있음"을 없앨 수 있는 글 모양(태그) 찾기 (시험용 작은 앱). role=note가 없앴다 |
| note | role=note의 이름을 "답"으로 바꾸기, 초점을 먼저 둔 때에도 읽는지 (시험용 작은 앱) |
| cut | 답을 읽는 도중에 Esc나 커맨드 탭으로 쓰던 창에 돌아가기 |
| start | 여덟 번 켜 보며 인사가 들리는지, 창을 닫은 뒤 불러도 되는지 |
| ways | 다른 프로그램이 앞에 있을 때 답을 들려주는 방법 견주기 |
| walk1~4 | 말로를 앞에 두고 화면마다 돌아다니기 |

## 갈래 (`app.mjs --only`)

| 이름 | 하는 일 |
|---|---|
| ear | 귀 시험: 보이스오버가 내놓은 글과 실제로 난 소리가 맞는지 |
| mic | 소리가 마이크를 겸하지 않는 장치로 나갈 때, 처음 켜면 마이크를 묻는 창이 뜨는지 |
| first | 처음 켠 화면에서 보이스오버 커서와 탭으로 돌아다니기 |
| weather, ask | 글로 "오늘 날씨", "수원" / "지금 몇 시야"를 두 번 |
| call, long | 텍스트 편집기에서 불러 짧은 답, 여러 줄 답 듣기. Esc로 돌아가기, 커맨드와 탭 |
| question | 텍스트 편집기에서 부른 뒤 여쭙는 말을 듣고 고르기 |
| cut | 답을 2.5초쯤 듣다가 Esc, 커맨드와 탭 |
| missed, typing | 답이 나오기 전에 다른 창으로 옮긴 때, 글자를 계속 치는 동안 답이 온 때 |
| window, denied | "지금 창 읽어 줘". 손쉬운 사용 권한이 있는 때와 없는 때 |
| confirm, job | 되묻는 말과 고르는 버튼, 오래 걸리는 일과 Esc |
| things, settings | 할 수 있는 일, 설정 |
| vo | 보이스오버 커서로 처음부터 끝까지, 로터, 다음 제목, 여기부터 읽기 |
| start, again | 여러 번 켜기, 두 번째로 켜기 |
| shut, closed | 창을 닫은 뒤(커맨드 W), 말로를 끝낸 뒤 단축키 |

- `--own`: 파인더에서 연 것처럼 켜지 않고 시험 프로그램이 직접 켭니다. 깃허브 맥이 시험 프로그램에 준 손쉬운 사용 권한을 말로가 물려받아, 권한을 켠 맥처럼 됩니다. 빼면 권한이 없는 맥처럼 됩니다.
- `--used`: 처음 인사를 벌써 들은 사람으로 시작합니다.
- `--fixed`: 고칠 제안을 덧댄 소스라는 표시입니다. 방법을 바꿔 보지 않고 말로가 하는 대로 듣습니다. 0.7의 `ui/main.js`, `desktop/main.cjs`, `core/speaker.js`가 바뀌어 제안이 안 맞으면 그 묶음은 덧대는 자리에서 멈춥니다. 첫째 제안(fix)은 0.7의 486f622까지만 맞고, 둘째와 셋째는 3658d0a까지 맞춰 두었습니다. 제안이 0.7에 들어가면 fix 묶음 대신 own1, own2, new를 쓰면 됩니다.
- 부르기 갈래에서는 마이크 자리에 받아 적은 글을 바로 넣습니다. 단축키는 진짜로 누릅니다.
- `[지금 그대로]`는 말로를 손대지 않은 것, 나머지는 켜져 있는 말로 안에서만 잠깐 바꿔 본 고칠 방법입니다(`app.mjs`의 `HOW`).

## 견주기 (`compare/compare.mjs`)

작은 일렉트론 앱(`compare/main.cjs`)이 텍스트 편집기 뒤에서 답을 냅니다. `--ways`는 들려주는 방법, `--when`은 답이 온 때(`key` 단축키로 부르고 2.5초 뒤, `still`, `typing`, `reading`, `called`)입니다. 이름은 파일 앞의 `WAYS`, `WHEN`에 있습니다.

## 결과 읽기

- `answers.txt`, `compare-table.txt`: 답마다 한 줄. 들림, 늦게 들림(2.5초 넘게), 잘림(답의 4분의 1 넘게 빠짐), 안 들림, 답 앞뒤에 들린 말.
- `voiceover-app.txt`, `compare.txt`: `[차례] 한 일`, `+1.2초 말`(보이스오버가 내놓은 글), `소리가 난 때`, `귀로 들은 것`(스피커로 나간 소리를 말로의 소리 알아듣기로 다시 옮긴 글), `앞`(앞에 있는 프로그램과 초점).
- **글과 소리가 다르면 소리가 맞습니다.** 보이스오버는 말하다가 끊겨도 글은 통째로 내놓습니다. 다만 소리를 옮긴 글은 비슷한 소리의 다른 글자로 적힐 때가 있습니다.
- `sound.wav`(들린 소리 전부), `*.png`(화면), `ready.txt`(준비 기록), `voiceover-settings.txt`.

## 알아 둘 것

- 드물게 소리가 녹음되지 않는 맥이 배정됩니다. 그때는 글로만 보고 `(글로만)`이라고 적습니다.
- 보이스오버를 글로 물어보려면 보이스오버 유틸리티의 "AppleScript로 제어하도록 허용"이 켜져 있어야 합니다. 맥 15부터 그 설정은 `~/Library/Group Containers/group.com.apple.VoiceOver/Library/Preferences/com.apple.VoiceOver4/default`에 있습니다(`ready.sh`).
- 한글은 다 만든 글자를 바로 넣습니다. 입력기를 거치지 않으므로 한글을 치는 동안 들리는 말은 실제와 다릅니다.
- 깃허브의 맥은 알림 센터를 꺼 둡니다. 알림을 시험할 때만 켭니다.
