#!/bin/bash
# 맥에서 다른 프로그램을 읽고 누르는 도우미를 만든다. 애플 칩과 인텔 맥에서 모두 도는 하나로 → build/hands/mallo-hands
set -e; cd "$(dirname "$0")/.."; o=build/hands; mkdir -p $o
for a in arm64 x86_64; do swiftc -O -swift-version 5 -suppress-warnings -target $a-apple-macos13 desktop/hands/mac/Hands.swift -o $o/$a & done; wait
lipo -create $o/arm64 $o/x86_64 -output $o/mallo-hands; rm $o/arm64 $o/x86_64; lipo -info $o/mallo-hands
