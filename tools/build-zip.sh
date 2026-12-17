#!/bin/sh
# itch.io zip (local only, no upload): index.html + lib + src + assets, without dev-only scripts.
# Refuses to build while placeholder art is still wired in, or while any art key is missing.
cd "$(dirname "$0")/.." || exit 1
if grep -q 'placeholders.js\|render/art.js\|render/pip.js' index.html; then echo "index.html still loads dev placeholder art"; exit 1; fi
node -e '
global.window = global; for (let i = 1; i <= 8; i++) require("./assets/art" + i + ".js"); require("./src/render/sprites.js");
const miss = Object.keys(SB.ART).filter((k) => !SB.ART_DATA[k]);
if (miss.length) { console.log("missing art:", miss.join(" ")); process.exit(1); }' || exit 1
OUT=dist/scaredy-bat-itch.zip
rm -rf dist/zip && mkdir -p dist/zip
cp index.html dist/zip/
cp -R lib dist/zip/lib
mkdir -p dist/zip/assets dist/zip/src
cp -R assets/fonts dist/zip/assets/fonts
cp assets/art[1-8].js assets/music.js dist/zip/assets/
cp CREDITS.md dist/zip/
for f in $(grep -o 'src="src/[^"]*"' index.html | sed 's/src="//;s/"//'); do mkdir -p "dist/zip/$(dirname "$f")"; cp "$f" "dist/zip/$f"; done
rm -f $OUT
(cd dist/zip && zip -qr ../scaredy-bat-itch.zip .)
ls -lh $OUT | awk '{print $5, $9}'
