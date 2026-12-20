#!/usr/bin/env bash
# يبني نسخة الفحص للمحاكي، ينصبها على آيفون افتراضي، يشغلها، ويجيب نتيجة الفحص الذاتي وصورة الشاشة.
set -euo pipefail
APP=$1; ROOT=$(cd "$(dirname "$0")/.." && pwd); OUT="$ROOT/out"; mkdir -p "$OUT"
BUNDLE=$(node -p "require('$ROOT/apps/$APP/capacitor.config.json').appId")
cd "$ROOT/apps/$APP/ios/App"
xcodebuild -project App.xcodeproj -scheme App -configuration Debug -sdk iphonesimulator -destination 'generic/platform=iOS Simulator' \
  -derivedDataPath "$ROOT/build/sim-$APP" CODE_SIGNING_ALLOWED=NO build | tail -5
APPPATH=$(find "$ROOT/build/sim-$APP/Build/Products/Debug-iphonesimulator" -maxdepth 1 -name '*.app' | head -1)
UDID=$(xcrun simctl list devices available -j | python3 -c "import json,sys; d=json.load(sys.stdin)['devices']; c=[x for k,v in d.items() if 'iOS' in k for x in v if x['name'].startswith('iPhone')]; print(sorted(c,key=lambda x:x['name'])[-1]['udid'])")
xcrun simctl boot "$UDID" 2>/dev/null || true
xcrun simctl bootstatus "$UDID" -b
xcrun simctl install "$UDID" "$APPPATH"
xcrun simctl launch "$UDID" "$BUNDLE"
DATA=$(xcrun simctl get_app_container "$UDID" "$BUNDLE" data)
for i in $(seq 1 120); do
  R=$(find "$DATA" -name selftest-result.json 2>/dev/null | head -1)
  [ -n "$R" ] && break; sleep 5
done
sleep 2
xcrun simctl io "$UDID" screenshot "$OUT/$APP-simulator.png" || true
if [ -z "${R:-}" ]; then echo "no selftest result for $APP"; xcrun simctl spawn "$UDID" log show --last 5m --predicate "process == \"App\"" > "$OUT/$APP-sim.log" 2>/dev/null || true; exit 1; fi
cp "$R" "$OUT/$APP-selftest.json"; cat "$R"
xcrun simctl terminate "$UDID" "$BUNDLE" || true
python3 -c "import json,sys; r=json.load(open('$OUT/$APP-selftest.json')); sys.exit(0 if r['passed']==r['total'] else 1)"
