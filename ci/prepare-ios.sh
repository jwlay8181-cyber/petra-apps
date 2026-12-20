#!/usr/bin/env bash
# يجهز مشروع آيفون لتطبيق واحد: يبني الواجهة، يولد مشروع Xcode، ويضبط الاسم والأيقونة والصلاحيات.
# الاستعمال: ci/prepare-ios.sh daily|docs [selftest]
set -euo pipefail
APP=$1; MODE=${2:-release}
ROOT=$(cd "$(dirname "$0")/.." && pwd)
cd "$ROOT/web/$APP"
[ -d node_modules ] || npm ci
if [ "$MODE" = selftest ]; then NATIVE=1 SELFTEST=1 node build.mjs; else NATIVE=1 node build.mjs; fi
rm -rf "$ROOT/apps/$APP/www" && cp -R dist "$ROOT/apps/$APP/www" && rm -f "$ROOT/apps/$APP/www/sw.js"
cd "$ROOT/apps/$APP"
[ -d node_modules ] || npm install --no-audit --no-fund
[ -d ios ] || npx cap add ios --packagemanager SPM
npx cap sync ios
PL=ios/App/App/Info.plist
NAME=$(node -p "require('./capacitor.config.json').appName")
pb() { /usr/libexec/PlistBuddy -c "$1" "$PL" 2>/dev/null || true; }
pb "Set :CFBundleDisplayName $NAME"
pb "Set :CFBundleDevelopmentRegion ar"
pb "Delete :NSCameraUsageDescription"; pb "Add :NSCameraUsageDescription string حتى تصور الجواز أو المستند"
pb "Delete :NSPhotoLibraryUsageDescription"; pb "Add :NSPhotoLibraryUsageDescription string حتى تختار صور الجوازات والمستندات"
pb "Delete :NSFaceIDUsageDescription"; pb "Add :NSFaceIDUsageDescription string حتى تفتح التطبيق بالبصمة بدل الرمز"
pb "Delete :ITSAppUsesNonExemptEncryption"; pb "Add :ITSAppUsesNonExemptEncryption bool false"
pb "Delete :UISupportedInterfaceOrientations"; pb "Add :UISupportedInterfaceOrientations array"; pb "Add :UISupportedInterfaceOrientations:0 string UIInterfaceOrientationPortrait"
pb "Delete :UIRequiredDeviceCapabilities"; pb "Add :UIRequiredDeviceCapabilities array"; pb "Add :UIRequiredDeviceCapabilities:0 string arm64"
# تشغيل UIKit بدل SwiftUI (انظر ci/native/App.swift)
for f in App.swift AppDelegate.swift SceneDelegate.swift CapacitorView.swift; do cp "$ROOT/ci/native/$f" "ios/App/App/$f"; done
pb "Delete :UIApplicationSceneManifest:UISceneConfigurations"
pb "Set :UIApplicationSceneManifest:UIApplicationSupportsMultipleScenes false"
# ملف التشخيص يبين بتطبيق «الملفات» ← على الآيفون
pb "Delete :UIFileSharingEnabled"; pb "Add :UIFileSharingEnabled bool true"
pb "Delete :LSSupportsOpeningDocumentsInPlace"; pb "Add :LSSupportsOpeningDocumentsInPlace bool true"
cp "$ROOT/ci/assets/$APP-icon-1024.png" ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png
for f in ios/App/App/Assets.xcassets/Splash.imageset/*.png; do cp "$ROOT/ci/assets/$APP-splash.png" "$f"; done
# النسخة للآيفون الحقيقي تبدأ من 1.0.0 ورقم البناء من رقم التشغيل
sed -i '' -e "s/MARKETING_VERSION = [^;]*;/MARKETING_VERSION = 1.0.0;/g" -e "s/CURRENT_PROJECT_VERSION = [^;]*;/CURRENT_PROJECT_VERSION = ${GITHUB_RUN_NUMBER:-1};/g" ios/App/App.xcodeproj/project.pbxproj
echo "prepared $APP ($MODE)"
