#!/bin/bash
# 점검을 통과한 build/site 를 홈페이지로 올린다
set -euo pipefail; cd "$(dirname "$0")/.."
R=Paul-heejeoung/mallo; V="$(node -p "require('./package.json').version")"
export MALLO_BASE=https://paul-heejeoung.github.io/mallo/ MALLO_FILES="https://github.com/$R/releases/download/v$V/"
node tools/site.mjs; ! grep -q 'null' build/site/downloads.json; node tests/ui.e2e.mjs; node tests/try.e2e.mjs
T="$(mktemp -d)"; cp -R build/site/. "$T/"; cd "$T"; git init -q -b gh-pages; git config user.name Mallo; git config user.email noreply@mallo.invalid
git add -A; git commit -qm "홈페이지 $V"; git push -qf "git@github.com:$R.git" gh-pages; echo "올림: $MALLO_BASE"
