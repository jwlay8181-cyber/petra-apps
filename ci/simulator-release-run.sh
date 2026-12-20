#!/usr/bin/env bash
# يشغل نسخة الإصدار (نفس اللي تنصب بالآيفون) على المحاكي، ويطبع سجل البداية حتى نشوف إذا علگت.
set -uo pipefail
APP=$1; ROOT=$(cd "$(dirname "$0")/.." && pwd); OUT="$ROOT/out"; mkdir -p "$OUT"
BUNDLE=$(node -p "require('$ROOT/apps/$APP/capacitor.config.json').appId")
cd "$ROOT/apps/$APP/ios/App"
xcodebuild -project App.xcodeproj -scheme App -configuration Release -sdk iphonesimulator -destination 'generic/platform=iOS Simulator' \
  -derivedDataPath "$ROOT/build/simrel-$APP" CODE_SIGNING_ALLOWED=NO build | tail -3
APPPATH=$(find "$ROOT/build/simrel-$APP/Build/Products/Release-iphonesimulator" -maxdepth 1 -name '*.app' | head -1)
UDID=$(xcrun simctl list devices booted -j | python3 -c "import json,sys; d=json.load(sys.stdin)['devices']; print([x for v in d.values() for x in v][0]['udid'])")
xcrun simctl uninstall "$UDID" "$BUNDLE" || true
xcrun simctl install "$UDID" "$APPPATH"
# مخرجات التطبيق (سجل Capacitor يطبع رسائل الجافاسكربت هنا)
xcrun simctl launch --console-pty --terminate-running-process "$UDID" "$BUNDLE" > "$OUT/$APP-release.log" 2>&1 &
PID=$!
sleep 20
xcrun simctl io "$UDID" screenshot "$OUT/$APP-release-simulator.png" || true
xcrun simctl terminate "$UDID" "$BUNDLE" || true
sleep 1; kill $PID 2>/dev/null || true
echo "---- boot log ($APP) ----"
grep -vE "^\s*$" "$OUT/$APP-release.log" | head -80
# سجل الجافاسكربت ما يطلع بنسخة الإصدار، فنتأكد من الصورة: شاشة فارغة بلون واحد تنضغط لحجم صغير جداً
SIZE=$(stat -f%z "$OUT/$APP-release-simulator.png" 2>/dev/null || echo 0)
echo "screenshot bytes: $SIZE"
[ "$SIZE" -gt 120000 ] && echo "BOOT OK (screen has content)" || { echo "BOOT NOT CONFIRMED (screen looks empty)"; exit 1; }
