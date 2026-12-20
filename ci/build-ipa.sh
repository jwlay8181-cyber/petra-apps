#!/usr/bin/env bash
# يبني ملف .ipa غير موقّع للآيفون الحقيقي (Sideloadly يوقعه بحسابك المجاني وقت التنصيب).
set -euo pipefail
APP=$1; ROOT=$(cd "$(dirname "$0")/.." && pwd); OUT="$ROOT/out"; mkdir -p "$OUT"
cd "$ROOT/apps/$APP/ios/App"
xcodebuild -project App.xcodeproj -scheme App -configuration Release -sdk iphoneos -destination 'generic/platform=iOS' \
  -derivedDataPath "$ROOT/build/dev-$APP" CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO CODE_SIGN_IDENTITY="" build | tail -5
APPPATH=$(find "$ROOT/build/dev-$APP/Build/Products/Release-iphoneos" -maxdepth 1 -name '*.app' | head -1)
TMP=$(mktemp -d); mkdir -p "$TMP/Payload"; cp -R "$APPPATH" "$TMP/Payload/"
case "$APP" in daily) NAME=PetraDaily;; docs) NAME=PetraDocs;; tabbal) NAME=Tabbal;; *) NAME=$APP;; esac
(cd "$TMP" && zip -qry "$OUT/$NAME-1.0.0.ipa" Payload)
ls -la "$OUT/$NAME-1.0.0.ipa"
