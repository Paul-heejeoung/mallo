#!/bin/bash
# 서명된 배포용 APK 를 dist/ 에 만든다. 열쇠는 저장소 밖 ~/.mallo-keys 에 있고, 없으면 새로 만든다.
# 이 폴더를 잃어버리면 같은 앱으로 업데이트할 수 없으니 따로 보관해야 한다.
set -euo pipefail
cd "$(dirname "$0")/.."
export JAVA_HOME="${JAVA_HOME:-/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home}" ANDROID_HOME="${ANDROID_HOME:-$HOME/Library/Android/sdk}"
K="$HOME/.mallo-keys"; umask 077; mkdir -p "$K"
if [ ! -e "$K/mallo-release.jks" ]; then
  [ -e "$K/signing.properties" ] || printf 'storePassword=%s\n' "$(openssl rand -hex 24)" > "$K/signing.properties"
  MALLO_PW="$(sed -n 's/^storePassword=//p' "$K/signing.properties")" "$JAVA_HOME/bin/keytool" -genkeypair -keystore "$K/mallo-release.jks" -storetype PKCS12 -alias mallo \
    -keyalg RSA -keysize 4096 -validity 10950 -dname "CN=Mallo" -storepass:env MALLO_PW 2>/dev/null
  chmod 600 "$K"/*; echo "새 서명 열쇠를 만들었습니다: $K"
fi
umask 022
node tools/bundle.mjs
(cd android && ./gradlew -q :app:assembleFullRelease :app:assembleBasicRelease "$@")
V="$(node -p "require('./package.json').version")"; mkdir -p dist
for E in full basic; do
  O="dist/mallo-$V.apk"; [ $E = basic ] && O="dist/mallo-basic-$V.apk"
  cp "android/app/build/outputs/apk/$E/release/app-$E-release.apk" "$O"
  "$ANDROID_HOME/build-tools/36.0.0/apksigner" verify --min-sdk-version 26 "$O"
  echo "$O $(stat -f %z "$O") bytes"; shasum -a 256 "$O"
done
# 기본판에 막히는 허락이 섞이지 않았는지 확인한다
if "$ANDROID_HOME/build-tools/36.0.0/aapt2" dump xmltree --file AndroidManifest.xml "dist/mallo-basic-$V.apk" | grep -E "BIND_ACCESSIBILITY|BIND_NOTIFICATION|_SMS|CALL_PHONE|_CONTACTS|CALL_LOG|SYSTEM_ALERT_WINDOW|PACKAGE_USAGE_STATS"; then echo "기본판에 있으면 안 되는 허락"; exit 1; fi
