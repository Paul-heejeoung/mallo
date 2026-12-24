# 말로

말로 시키고 소리와 진동으로 받는 비서. 시각장애인을 위한 한국어 AI 에이전트입니다.

**쓰기만 하실 분은 [홈페이지](https://paul-heejeoung.github.io/mallo/)에서 바로 내려받으세요.** 이곳은 고쳐 쓰고 싶은 분을 위한 소스 코드입니다.

## 구조
- `core/` 두뇌: 말 알아듣기, 개인정보 관문, 결제·전송 막기, AI와 서비스 잇기
- `ui/` 앱 화면, `desktop/` 맥·윈도우(Electron), `android/` 안드로이드(Java), `site/` 홈페이지
- [기획서](docs/기획서.md), [작업 규칙](AGENTS.md), [함께 쓰는 결과물과 사용 허락](NOTICE.md)

`android/fakechat/`은 가상 휴대폰 시험에만 쓰는 메신저 흉내 앱이며 배포하지 않습니다.

## 만들기
Node 22 이상. 안드로이드는 JDK 17과 안드로이드 SDK 36이 필요합니다.

```bash
npm install
npm test
npm start
npm run build:mac   # build:win, build:apk, build:site
```

컴퓨터용 음성 인식은 `models/listen/`에 세 파일이 있어야 합니다: [sherpa-onnx의 SenseVoice int8](https://github.com/k2-fsa/sherpa-onnx/releases/tag/asr-models)에서 `model.int8.onnx`와 `tokens.txt`, 같은 곳의 `silero_vad.onnx`.

## 지금 상태
0.3 시험판입니다. 시각장애인 사용자와 함께 써 보는 시험은 아직 하지 않았습니다. 의견과 고침을 환영합니다.
