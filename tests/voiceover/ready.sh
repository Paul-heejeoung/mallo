#!/bin/bash
# 깃허브의 맥을 보이스오버 시험 자리로 차린다: 권한(가이드펍), 보이스오버를 글로 물어볼 수 있게 하는 설정, 소리가 지나갈 길(블랙홀), 우리말, 손과 귀(hand.swift), 써 볼 앱.
# 사용: bash tests/voiceover/ready.sh [공개된 판 이름, 예: v0.6.1]
# 사람이 쓰는 맥에서는 돌지 않는다. 보이스오버와 소리와 권한을 바꾸기 때문이다.
set -uo pipefail
[ "${GITHUB_ACTIONS:-}" = true ] || { echo '깃허브의 맥에서만 돌립니다. 쓰시는 맥의 보이스오버, 소리, 권한을 바꾸지 않으려고 막았습니다.' >&2; exit 1; }
cd "$(dirname "$0")/../.." || exit 1
out=${OUT:-vo-out} tag=${1:-v0.6.1} t0=$(date +%s); mkdir -p "$out" build/guidepup; out=$(cd "$out" && pwd); log="$out/ready.txt"
note() { echo "[$(($(date +%s) - t0))초] $*" | tee -a "$log"; }
limit() { perl -e 'alarm shift; exec @ARGV' "$@"; } # 오래 걸리면 그만둔다
export HOMEBREW_NO_AUTO_UPDATE=1 HOMEBREW_NO_INSTALL_CLEANUP=1 HOMEBREW_NO_ENV_HINTS=1
note "$(sw_vers | tr '\n' ' ')· $(uname -mr) · $(csrutil status) · node $(node -v) · sox $(which sox || echo 없음)"

( swiftc -O -swift-version 5 tests/voiceover/hand.swift -o build/vo-hand >"$out/swift.log" 2>&1; note "손과 귀 만들기: $?" ) &
( [ -f desktop/hands/mac/Hands.swift ] && { mkdir -p build/hands; swiftc -O -swift-version 5 -suppress-warnings desktop/hands/mac/Hands.swift -o build/hands/mallo-hands >"$out/swift-mallo.log" 2>&1; note "말로의 손(0.7부터): $?"; } ) & # 소스로 켤 때만 쓴다
( limit 150 brew install --cask blackhole-2ch >"$out/brew.log" 2>&1; note "블랙홀: $?" ) &
( { npm ci --ignore-scripts && npx install-electron && npm run bundle; } >"$out/npm.log" 2>&1; note "소스 준비: $?" ) &
( mkdir -p build/dmg; curl -sfL -o build/mallo.dmg "https://github.com/Paul-heejeoung/mallo/releases/download/$tag/mallo-${tag#v}-mac-arm64.dmg" && hdiutil attach -nobrowse -quiet -mountpoint build/dmg build/mallo.dmg && cp -R build/dmg/Mallo.app /Applications/; r=$?; hdiutil detach -quiet build/dmg; note "공개된 앱 $tag: $r" ) &
( cd build/guidepup && { npm init -y && limit 90 npm i @guidepup/guidepup@0.41.1 @guidepup/setup@0.30.0 && limit 150 npx @guidepup/setup setup; echo "권한 $?"; limit 60 npx @guidepup/setup install voiceover; } >"$out/guidepup.log" 2>&1; note "가이드펍: $?" ) &
wait
ln -sfn /Applications/Mallo.app/Contents/Resources/models models # 소스로 켤 때도 공개된 앱처럼 소리 알아듣기 모델이 있게
pkill -x VoiceOver && note '가이드펍이 켜 둔 보이스오버를 끔'

# 보이스오버 유틸리티의 "VoiceOver를 AppleScript로 제어하도록 허용". 맥 15부터 보이스오버의 설정은 그룹 컨테이너에 있다. 여기에 켜 두지 않으면 묻는 말에 대답하지 않는다(-1712)
vo="$HOME/Library/Group Containers/group.com.apple.VoiceOver/Library/Preferences"; mkdir -p "$vo/com.apple.VoiceOver4"
note "보이스오버 설정(고치기 전): $(cd "$vo" && find . -type f | tr '\n' ' ')"
for d in "$vo/com.apple.VoiceOver4/default" "$vo/com.apple.VoiceOver4.local" com.apple.VoiceOver4/default; do defaults write "$d" SCREnableAppleScript -bool true >>"$log" 2>&1; done
printf a | sudo tee /private/var/db/Accessibility/.VoiceOverAppleScriptEnabled >/dev/null; sleep 1; killall cfprefsd; sleep 0.5
{ ls -la /private/var/db/Accessibility/ "$vo" "$vo/com.apple.VoiceOver4"; for f in "$vo"/*.plist "$vo"/com.apple.VoiceOver4/*.plist "$HOME"/Library/Preferences/com.apple.VoiceOver4/*.plist; do echo "== $f"; plutil -p "$f" | cut -c1-200 | head -60; done; } >"$out/voiceover-settings.txt" 2>&1

# 소리를 블랙홀로 돌려 스피커로 나갈 소리를 그대로 녹음한다. 마이크는 조용한 것으로 둔다(이어폰을 낀 것처럼)
sudo killall coreaudiod; for _ in $(seq 20); do sleep 0.5; build/vo-hand --sounds 2>/dev/null | grep -q BlackHole && break; done
build/vo-hand --route BlackHole >>"$log" 2>&1; note "소리 길: $(build/vo-hand --mic '' 2>&1)"; osascript -e 'set volume output volume 100 without output muted' >>"$log" 2>&1
# 우리말로. 다시 로그인하지 않고도 이제부터 켜는 프로그램은 우리말로 뜬다
defaults write -g AppleLanguages -array ko-KR en-US; defaults write -g AppleLocale ko_KR
killall Finder Dock SystemUIServer ControlCenter >>"$log" 2>&1; sleep 2
note "우리말 목소리: $(/usr/bin/say -v '?' | grep ko_KR | tr '\n' ',' | cut -c1-600)"
for f in "$out"/{swift,brew,npm,guidepup}.log; do echo "== $f"; tail -8 "$f" | cut -c1-300; done; cat "$out/voiceover-settings.txt" | head -150
[ -x build/vo-hand ]
