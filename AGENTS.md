# AGENTS.md — 말로(Mallo) 작업 규칙

말로는 50대 시각장애인이 말로 시키고 소리와 진동으로 결과를 받는 비서입니다. 기획 정본은 [docs/기획서.md](docs/기획서.md)입니다.

## 구조
- `core/` 모든 기기가 같이 쓰는 두뇌(순수 ES 모듈, 외부 의존 없음). 기기 기능은 `platform` 객체로만 부른다.
- `ui/` 앱 화면. 데스크톱(Electron)과 안드로이드(WebView)가 같은 파일을 쓴다.
- `desktop/` Electron 껍데기. `android/` 안드로이드 껍데기(Java).
- `site/` 홈페이지(빌드 도구 없는 정적 파일). `tools/` 빌드·모델 학습 스크립트. `tests/` 시험.

## 어기면 안 되는 것
1. **개인정보는 관문을 지나야 소리가 난다.** 결과를 말하는 길은 `Speaker.present()` 하나다. 확인 전 원문을 화면 요소·aria-live·알림·로그에 넣지 않는다(톡백이 읽어 버린다).
2. **AI로 보내기 전에 가린다.** 주민번호·카드·계좌·인증번호 등은 `Vault.redact()`를 거친다.
3. **결제·송금은 하지 않고 넘긴다. 보내기·삭제·예약 확정은 사용자의 "네" 뒤에만.** 이 판단은 AI의 말이 아니라 `core/guard.js`가 한다.
4. **비밀번호 칸은 읽지도 쓰지도 않는다.** 로봇 방지 문제는 풀지 않고 넘긴다.
5. **사용자에게 들리는 말에 전문 용어를 쓰지 않는다.** 금지어 목록은 `core/words.js`, `tests/words.test.mjs`가 검사한다.
6. 모든 상태는 소리·진동·말 세 가지 가운데 둘 이상으로 알린다. 화면으로만 알리는 상태는 없다.
7. 비밀값·개인 이메일·회사 정보를 저장소에 넣지 않는다.

## 확인 명령
- `npm test` 두뇌 시험 · `npm run test:ui` 화면과 홈페이지 접근성 · `npm run test:desktop` 실제 앱 구동
- 안드로이드: `ANDROID_SERIAL=… node tests/android.e2e.mjs`(가상 폰을 먼저 켠다) · 포장된 앱: `node tests/installed.e2e.mjs`
- `npm run build:mac` · `npm run build:win` · `npm run build:apk`

## 커밋
작은 단위로 커밋한다. 공개 저장소이므로 커밋 정보에 개인 이메일을 쓰지 않는다. 작성자는 `Mallo <noreply@mallo.invalid>`(남의 깃허브 계정과 이어지지 않는 주소).
