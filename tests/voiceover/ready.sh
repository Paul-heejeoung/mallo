#!/bin/bash
# 깃허브의 맥을 보이스오버 시험 자리로 차린다: 권한(가이드펍), 소리가 지나갈 길(블랙홀), 우리말, 알림 센터, 손과 귀(hand.swift), 써 볼 앱.
# 사용: bash tests/voiceover/ready.sh [공개된 판 이름, 예: v0.6.1]
# 사람이 쓰는 맥에서는 돌지 않는다. 보이스오버와 소리와 권한을 바꾸기 때문이다.
set -uo pipefail
[ "${GITHUB_ACTIONS:-}" = true ] || { echo '깃허브의 맥에서만 돌립니다. 쓰시는 맥의 보이스오버, 소리, 권한을 바꾸지 않으려고 막았습니다.' >&2; exit 1; }
cd "$(dirname "$0")/../.." || exit 1
out=${OUT:-vo-out} tag=${1:-v0.6.1} t0=$(date +%s); mkdir -p "$out" build; log="$out/ready.txt"
say() { echo "[$(($(date +%s) - t0))초] $*" | tee -a "$log"; }
limit() { perl -e 'alarm shift; exec @ARGV' "$@"; } # 오래 걸리면 그만둔다
say "$(sw_vers | tr '\n' ' ')· $(uname -mr) · $(csrutil status) · node $(node -v)"
say "소리 장치: $(SwitchAudioSource -a 2>&1 | tr '\n' ',')"

( swiftc -O -swift-version 5 tests/voiceover/hand.swift -o build/vo-hand >"$out/swift.log" 2>&1; say "손과 귀 만들기: $?" ) &
( HOMEBREW_NO_AUTO_UPDATE=1 HOMEBREW_NO_INSTALL_CLEANUP=1 HOMEBREW_NO_ENV_HINTS=1 limit 150 brew install --cask blackhole-2ch >"$out/brew.log" 2>&1; say "블랙홀: $?" ) &
( { npm ci --ignore-scripts && npx install-electron && npm run bundle; } >"$out/npm.log" 2>&1; say "소스 준비: $?" ) &
( mkdir -p build/dmg; curl -sfL -o build/mallo.dmg "https://github.com/Paul-heejeoung/mallo/releases/download/$tag/mallo-${tag#v}-mac-arm64.dmg" && hdiutil attach -nobrowse -quiet -mountpoint build/dmg build/mallo.dmg && cp -R build/dmg/Mallo.app /Applications/; r=$?; hdiutil detach -quiet build/dmg; say "공개된 앱 $tag: $r" ) &
( limit 150 npx -y @guidepup/setup@0.30.0 setup >"$out/guidepup.log" 2>&1; say "가이드펍: $?" ) &
wait
ln -sfn /Applications/Mallo.app/Contents/Resources/models models # 소스로 켤 때도 공개된 앱처럼 소리 알아듣기 모델이 있게
pkill -x VoiceOver && say '가이드펍이 켜 둔 보이스오버를 끔'

# 소리를 블랙홀로 돌린다. 스피커로 나갈 소리를 그대로 녹음하고, 마이크 자리에도 같은 소리가 들어간다
sudo killall coreaudiod; for _ in $(seq 20); do sleep 0.5; SwitchAudioSource -a 2>/dev/null | grep -q BlackHole && break; done
for t in output system input; do SwitchAudioSource -t $t -s 'BlackHole 2ch' >>"$log" 2>&1; done; osascript -e 'set volume output volume 100 without output muted' >>"$log" 2>&1
# 우리말로. 다시 로그인하지 않고도 이제부터 켜는 프로그램은 우리말로 뜬다
defaults write -g AppleLanguages -array ko-KR en-US; defaults write -g AppleLocale ko_KR
# 깃허브가 꺼 둔 알림 센터를 다시 켠다. 없으면 알림이 뜨지 않는다
launchctl load -w /System/Library/LaunchAgents/com.apple.notificationcenterui.plist >>"$log" 2>&1
killall Finder Dock SystemUIServer ControlCenter NotificationCenter >>"$log" 2>&1; sleep 2
say "소리 장치: $(SwitchAudioSource -a 2>&1 | sort -u | tr '\n' ',') 지금: $(SwitchAudioSource -c 2>&1)"
say "우리말 목소리: $(say -v '?' | grep ko_KR | tr '\n' ',' | cut -c1-600)"
tail -5 "$out"/{swift,brew,npm,guidepup}.log | cut -c1-300
[ -x build/vo-hand ]
