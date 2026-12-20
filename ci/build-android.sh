#!/usr/bin/env bash
# يبني ملف APK للأندرويد لتطبيق واحد. التوقيع بمفتاح ثابت (ci/android) حتى التحديثات تنصب فوق القديم.
set -euo pipefail
APP=$1; ROOT=$(cd "$(dirname "$0")/.." && pwd); OUT="$ROOT/out"; mkdir -p "$OUT"
cd "$ROOT/web/$APP"; [ -d node_modules ] || npm ci
NATIVE=1 node build.mjs
rm -rf "$ROOT/apps/$APP/www" && cp -R dist "$ROOT/apps/$APP/www" && rm -f "$ROOT/apps/$APP/www/sw.js"
cd "$ROOT/apps/$APP"; [ -d node_modules ] || npm install --no-audit --no-fund
[ -d android ] || npx cap add android
npx cap sync android
RES=android/app/src/main/res
rm -rf "$RES/mipmap-anydpi-v26"
cp -R "$ROOT/ci/android/res/." "$RES/"
for f in $(find "$RES" -name 'splash.png'); do python3 - "$f" "$ROOT/ci/assets/$APP-splash.png" <<'PY'
import sys
from PIL import Image
dst, src = sys.argv[1], sys.argv[2]
w, h = Image.open(dst).size; s = Image.open(src).convert('RGB'); S = max(w, h)
s = s.resize((S, S)); s.crop(((S - w) // 2, (S - h) // 2, (S - w) // 2 + w, (S - h) // 2 + h)).save(dst)
PY
done
# الاسم بالعربي
sed -i "s|<string name=\"app_name\">.*</string>|<string name=\"app_name\">$(node -p "require('./capacitor.config.json').appName")</string>|; s|<string name=\"title_activity_main\">.*</string>|<string name=\"title_activity_main\">$(node -p "require('./capacitor.config.json').appName")</string>|" "$RES/values/strings.xml"
mkdir -p ~/.android && cp "$ROOT/ci/android/$APP-debug.keystore" ~/.android/debug.keystore
cd android && chmod +x gradlew && ./gradlew --no-daemon -q assembleDebug
cp app/build/outputs/apk/debug/app-debug.apk "$OUT/${APP^}-android.apk"
ls -la "$OUT"
