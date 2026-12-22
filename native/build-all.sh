#!/bin/sh
# Native builds of Scaredy Bat, local only (no upload): Android APK, Windows zip, macOS app zip, Linux AppImage.
# Each run stages a fresh copy of the web game (the same files tools/build-zip.sh ships) into native/www, then builds:
#   dist/apk/ScaredyBat-android.apk   dist/win/ScaredyBat-win-x64.zip
#   dist/mac/ScaredyBat-mac-universal.zip   dist/linux/ScaredyBat-linux-x86_64.AppImage
# Usage: sh native/build-all.sh        (first run on a new machine: cd native && npm install)
#        sh native/build-all.sh --swap (desktop only: new app.asar into the existing dist/ packages, no Electron download)
#        sh native/build-all.sh --android (the APK only, gradle offline)
# Before an update: raise "version" in native/package.json, and versionCode + versionName in native/android/app/build.gradle.
set -eu
NATIVE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(dirname "$NATIVE")"
cd "$ROOT"

# --- 1. stage web files (same checks and file set as tools/build-zip.sh) ---
if grep -q 'placeholders.js\|render/art.js\|render/pip.js' index.html; then echo "index.html still loads dev placeholder art"; exit 1; fi
node -e '
global.window = global; for (let i = 1; i <= 8; i++) require("./assets/art" + i + ".js"); require("./src/render/sprites.js");
const miss = Object.keys(SB.ART).filter((k) => !SB.ART_DATA[k]);
if (miss.length) { console.log("missing art:", miss.join(" ")); process.exit(1); }'
W="$NATIVE/www"
rm -rf "$W" && mkdir -p "$W/assets" "$W/src"
cp index.html "$W/"
cp -R lib "$W/lib"
cp -R assets/fonts "$W/assets/fonts"
cp assets/art[1-8].js assets/music.js "$W/assets/"
cp CREDITS.md "$W/"
for f in $(grep -o 'src="src/[^"]*"' index.html | sed 's/src="//;s/"//'); do mkdir -p "$W/$(dirname "$f")"; cp "$f" "$W/$f"; done
echo "staged www: $(du -sh "$W" | cut -f1)"

cd "$NATIVE"
[ -d node_modules ] || npm install --no-audit --no-fund
if [ "${1:-}" = "--swap" ]; then node swap.mjs; exit 0; fi

# --- 2. Android (Capacitor + Gradle, release signed with native/scaredybat.jks) ---
[ -f keystore.properties ] || { echo "native/keystore.properties missing: cannot sign the APK"; exit 1; }
if [ -z "${JAVA_HOME:-}" ]; then export JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home"; fi
export ANDROID_HOME="${ANDROID_HOME:-$HOME/Library/Android/sdk}"
npx cap sync android
(cd android && ./gradlew --console=plain -q --no-daemon ${1:+--offline} assembleRelease)
mkdir -p "$ROOT/dist/apk"
cp android/app/build/outputs/apk/release/app-release.apk "$ROOT/dist/apk/ScaredyBat-android.apk"
if [ "${1:-}" = "--android" ]; then exit 0; fi

# --- 3. Desktop (Electron): macOS universal zip, Windows x64 zip, Linux x64 AppImage ---
rm -rf release
npx electron-builder --mac --win --linux --publish never
rm -rf "$ROOT/dist/mac" "$ROOT/dist/win" "$ROOT/dist/linux"
mkdir -p "$ROOT/dist/mac" "$ROOT/dist/win" "$ROOT/dist/linux"
cp release/ScaredyBat-mac-*.zip "$ROOT/dist/mac/"
cp release/ScaredyBat-win-*.zip "$ROOT/dist/win/"
cp release/ScaredyBat-linux-*.AppImage "$ROOT/dist/linux/"
rm -rf release  # unpacked copies, ~1 GB

echo "--- outputs"
ls -lh "$ROOT/dist/apk/ScaredyBat-android.apk" "$ROOT/dist/mac/"* "$ROOT/dist/win/"* "$ROOT/dist/linux/"* | awk '{print $5, $9}'
