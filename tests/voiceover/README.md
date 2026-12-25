# 맥판을 보이스오버로 써 보기

깃허브의 맥에서 진짜 보이스오버를 켜고, 키보드만으로 말로를 쓰고, **들리는 말을 그대로** 적습니다. 쓰시는 맥에서는 돌지 않게 막아 두었습니다. 보이스오버를 켜고 소리 장치와 권한을 바꾸기 때문입니다.

## 돌리기

`vo-lab` 가지에 `tests/voiceover/**`나 `.github/workflows/voiceover-app.yml`을 올리면 저절로 돕니다. 올리지 않고 돌리려면 이렇게 합니다.

```
# 공개된 판 (비우면 v0.6.1)
gh workflow run voiceover-app.yml -R Paul-heejeoung/mallo --ref vo-lab -f tag=v0.7.0
# 어떤 가지의 소스. 시험 도구는 vo-lab의 것을 쓴다
gh workflow run voiceover-app.yml -R Paul-heejeoung/mallo --ref vo-lab -f branch=desk-07
# 몇 갈래만 / 들려주는 방법 견주기까지 / macOS 26에서
gh workflow run voiceover-app.yml -R Paul-heejeoung/mallo --ref vo-lab -f only=ear,first,weather -f compare=yes -f os=macos-26
```

결과 받기: `gh run download <실행 번호> -R Paul-heejeoung/mallo -D <폴더>`. 한 대가 10분쯤 걸리고, 맥은 한꺼번에 다섯 대까지 돕니다.

## 갈래 (`app.mjs --only`)

| 이름 | 하는 일 |
|---|---|
| ear | 귀 시험: 보이스오버가 내놓은 글과 실제로 난 소리가 맞는지 |
| first | 처음 켠 화면에서 보이스오버 커서와 탭으로 돌아다니기 |
| weather | "오늘 날씨", "수원" |
| ask | "지금 몇 시야"를 두 번 |
| front | 텍스트 편집기를 앞에 두고 단축키로 부르기, 뒤에 있을 때 온 답, 커맨드와 탭으로 돌아가기 |
| confirm, job | 되묻는 말과 고르는 버튼, 오래 걸리는 일과 Esc |
| things, settings | 할 수 있는 일, 설정 |
| vo | 보이스오버 커서로 처음부터 끝까지, 로터, 다음 제목, 여기부터 읽기 |
| again, closed | 두 번째로 켜기, 끝낸 뒤 단축키 |

## 견주기 (`compare/compare.mjs`)

작은 일렉트론 앱(`compare/main.cjs`)이 텍스트 편집기 뒤에서 답을 냅니다. `--ways`는 들려주는 방법, `--when`은 답이 온 때(`key` 단축키로 부르고 2.5초 뒤, `still`, `typing`, `reading`, `called`)입니다. 이름은 파일 앞의 `WAYS`, `WHEN`에 있습니다.

## 결과 읽기

- `voiceover-app.txt`, `compare.txt`: `[차례] 한 일`, `+1.2초 말`(보이스오버가 내놓은 글), `소리가 난 때`, `귀로 들은 것`(스피커로 나간 소리를 말로의 소리 알아듣기로 다시 옮긴 글), `앞`(앞에 있는 프로그램과 초점).
- **글과 소리가 다르면 소리가 맞습니다.** 보이스오버는 말하다가 끊겨도 글은 통째로 내놓습니다. 다만 소리를 옮긴 글은 비슷한 소리의 다른 글자로 적힐 때가 있습니다.
- `compare-table.txt`: 방법마다 들림, 늦게 들림(2.5초 넘게), 잘림(답의 4분의 1 넘게 빠짐), 안 들림.
- `sound.wav`(들린 소리 전부), `*.png`(화면), `ready.txt`(준비 기록), `voiceover-settings.txt`.

## 알아 둘 것

- 보이스오버를 글로 물어보려면 보이스오버 유틸리티의 "AppleScript로 제어하도록 허용"이 켜져 있어야 합니다. 맥 15부터 그 설정은 `~/Library/Group Containers/group.com.apple.VoiceOver/Library/Preferences/com.apple.VoiceOver4/default`에 있습니다(`ready.sh`).
- 한글은 다 만든 글자를 바로 넣습니다. 입력기를 거치지 않으므로 한글을 치는 동안 들리는 말은 실제와 다릅니다.
- 깃허브의 맥은 알림 센터를 꺼 둡니다. 알림을 시험할 때만 켭니다.
