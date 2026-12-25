# 컴퓨터 손(mallo-hands) 약속

말로의 컴퓨터판이 "지금 쓰시는 다른 프로그램"의 화면을 읽고, 누르고, 쓰게 하는 작은 실행 파일.
맥은 Swift(`mac/Hands.swift`), 윈도우는 C#(`win/Hands.cs`, .NET Framework 4.8, exe 하나). 두 파일이 **똑같은 약속**을 지킨다.
안드로이드의 `Hands.java`가 돌려주는 모양과 같게 해서, 두뇌(`core/`)는 기기를 가리지 않는다.

- 만들기: 맥 `bash tools/build-hands.sh`, 윈도우 `powershell tools/build-hands.ps1` → `build/hands/`
- 시험: `tests/hands-mac.e2e.mjs`, `tests/hands-win.e2e.mjs`. 창을 여닫고 마우스를 움직이므로 깃허브의 컴퓨터에서 돌린다
- 앱에서 부르는 곳: `desktop/hands.cjs`

## 주고받기
- 표준 입력으로 한 줄에 JSON 하나, 표준 출력으로 한 줄에 JSON 하나. UTF-8, 줄 끝은 `\n`. 그 밖의 글은 표준 오류로만.
- 부탁 `{"id":1,"do":"look"}` → 답 `{"id":1,"ok":true,"v":…}` 또는 `{"id":1,"ok":false,"why":"쉬운 한국말 한 문장"}`.
- 부탁은 온 차례대로 하나씩. 길어도 8초 안에 답한다. 멈춘 프로그램이 있어도 다음 부탁을 받을 수 있어야 한다. `quiet`만 오래 걸려도 되고, 그동안에도 다른 부탁을 받는다.
- 표준 입력이 닫히면 스스로 끝난다.
- `--skip 123,456`: 말로 자신의 프로세스 번호. 그 창은 없는 것으로 친다. `--only 123`: 시험에서 그 프로그램만 본다.
- 파일과 인터넷을 쓰지 않는다. 읽은 글과 그림은 메모리에만 둔다.

## 어느 창을 보나
맨 앞의 창. 말로의 창이면 그 바로 뒤에 있는 창. 떠 있는 대화 상자나 열린 메뉴와 목록이 있으면 그것이 먼저다.
볼 창이 없으면 `{"title":"바탕 화면","app":"","window":"","items":[],"none":true}`.

## 부탁들
| do | 넣는 것 | 돌려주는 v |
|---|---|---|
| `ready` | | `{on, see, ocr}` on: 읽고 누를 권한(윈도우는 늘 true), see: 화면을 찍을 수 있음, ocr: 한국어 글자 읽기가 됨 |
| `ask` | `what`: `hands`/`see` | 맥만: 권한을 묻는 창과 설정 화면을 연다 |
| `skip` | `pids` | 없는 것으로 칠 프로그램을 바꾼다 |
| `front` | | `{title, app, window, wid}` 항목 없이 빨리 |
| `windows` | | `[{wid, title, window, app, front}]` 앞에서부터 |
| `go` | `wid`, `quiet` | 그 창을 앞으로. quiet면 `true`, 아니면 화면 |
| `look` | | 화면(아래) |
| `tap` | `item` | 누른 뒤의 화면. 글 쓰는 칸이면 커서를 그 칸으로 옮긴다 |
| `aim` | `item` | 누르지 않고 키보드의 자리만 그 항목으로 옮긴다. `{ok:true, key}` key는 거기서 누르는 키(`space`/`enter`), 글 쓰는 칸이면 `null`. 못 옮기면 `그 자리로 옮기지 못했습니다.` |
| `type` | `item`, `text`, `enter` | 쓴 뒤의 화면 |
| `key` | `keys` 예: `ctrl+s`, `enter`, `shift+tab` | 누른 뒤의 화면 |
| `scroll` | `dir`: down/up/left/right, `on`: 목록 번호(없으면 가장 큰 것) | 넘긴 뒤의 화면 |
| `see` | | 화면 + 찍어서 읽은 글자(`seen:true`) |
| `picture` | | `{title, app, lines:[{t,x,y,w,h}], image}` 창 그림(JPEG, 긴 쪽 1280). x~h는 0~1. 비밀번호 칸이 있으면 `{title, app, password:true}`만 |
| `photo` | `whole` | `{title, app, whole, image}` whole이 아니면 창에서 가장 큰 그림. 비밀번호 칸이 있으면 `password:true`만 |
| `point` | `x`, `y` 0~100 | 창 안의 그 자리를 누르고 `see` |
| `raise` | 윈도우 `hwnd`, 맥 `pid` | 말로 창을 앞으로. `true/false` |
| `apps` | | 맥만: 깔려 있는 프로그램의 우리말 이름(윈도우는 빈 목록) |
| `say` | `text` | 윈도우만: 켜져 있는 화면 낭독기에게 대신 말하게 한다. `{by:'nvda'\|'jaws'\|'sense'\|null}` |
| `quiet` | `ms` | 윈도우만: 엔브이디에이가 하던 말을 마칠 때까지 기다린다. `{by:'nvda'\|null}` |

## 화면의 모양
`{title:"메모장", app:"notepad.exe" 또는 "com.apple.TextEdit", window:"편지", wid, items:[…], more:false}`
- `title`은 사람이 부르는 프로그램 이름, `window`는 창 이름.
- 볼 수 없는 창은 `items:[]`에 `locked:true`(관리자 권한). 누른 뒤에 프로그램이 멈추면 `items:[]`에 `busy:true`. 이때는 "못 했다"고 하지 않는다. 한 번 더 눌러 두 번 보내질 수 있다. 윈도우에서 인터넷 화면이 6초 안에 준비되지 않아도 `look`이 `busy:true`로 답하고, 그때 `picture`·`photo`·`scroll`은 `화면이 아직 다 뜨지 않았습니다. 조금 뒤에 다시 해 보세요.`라고 한다.
- 항목 `{id, role, label}`에 필요할 때만 붙이는 것: `tap` 누를 수 있음, `value` 칸의 값(200자까지), `password` 비밀번호 칸(값은 절대 담지 않는다), `checked`, `open` 펼치고 접는 것, `disabled`, `focus` 지금 커서가 있는 자리, `hint` 이름이 없을 때 프로그램 속 이름, `bar` 제목 줄·메뉴·도구 모음처럼 내용이 아닌 것, `x`·`y` 창 안의 가운데 자리(0~100).
- `role`: `버튼 링크 입력칸 체크 라디오 스위치 탭 선택 상자 메뉴 선택지 항목 목록 제목 글 이미지 글자`
- 번호(`id`)는 1부터, 화면을 읽을 때마다 새로 매긴다. 부탁의 `id`와는 다른 것이라 누를 때는 `item`에 적는다.
- 보이는 것만 담고, 더 있으면 `more:true`. 260개, 글자 9000자까지.
- 버튼 안의 글은 버튼 이름으로 합치고 되풀이하지 않는다. 한 문단이 조각난 글이면 한 줄로 잇는다.
- 여러 줄 글 칸은 `입력칸` 뒤에, 보이는 글을 문단마다 `글`로 이어 담는다(합쳐서 3000자까지).

## 누르기와 쓰기
- 없어진 항목이면 `화면이 바뀌었습니다. 화면을 다시 읽으세요.` 못 누르는 항목이면 `지금은 누를 수 없는 버튼입니다.`
- 접근성 명령을 먼저 쓰고, 안 되면 창을 앞으로 가져와 마우스로 누른 뒤 마우스를 제자리로 돌린다.
- `항목`을 누르는 것은 여는 것이다(파일이면 열림, 폴더면 들어감).
- 비밀번호 칸에는 쓰지 않는다.
- 글쇠로 쓸 때 줄은 Shift+Enter로 바꾼다. 대화 칸에서 Enter는 보내기라, 여쭙지도 않은 말이 첫 줄에서 나가 버린다. 탭은 빈칸으로 바꾼다(다음 칸으로 넘어가 나머지를 딴 데에 쓰게 된다). 쓰는 사이에 다른 창이 앞에 뜨면 멈춘다.
- 한 줄 칸은 통째로 바꾸고, 여러 줄 칸은 있는 글을 지우지 않고 커서 자리에 넣는다.
- 행동한 뒤에는 화면이 잠잠해질 때까지(길어도 2.5초) 기다린 다음 읽는다.
- 키 이름: `enter esc tab space backspace delete up down left right home end pageup pagedown f1~f12`, 글자와 숫자, `ctrl alt shift win cmd`. 맥은 cmd와 win이 커맨드, 윈도우는 cmd가 컨트롤이다.
