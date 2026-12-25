#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-$HOME/Android/Sdk}}"
BT="$(ls -d "$SDK"/build-tools/* | sort -V | tail -1)"
JAR="$(ls "$SDK"/platforms/android-*/android.jar | sort -V | tail -1)"
OUT="${1:-$PWD/MapleAIChat.apk}"
WORK="$(mktemp -d)"; trap 'rm -rf "$WORK"' EXIT
mkdir -p "$WORK/classes" "$WORK/dex"
javac -encoding UTF-8 -source 17 -target 17 -cp "$JAR" -d "$WORK/classes" src/com/maple/aichat/MainActivity.java
"$BT/d8" --lib "$JAR" --output "$WORK/dex" "$WORK/classes/com/maple/aichat/"*.class
"$BT/aapt2" compile --dir res -o "$WORK/res.zip"
"$BT/aapt2" link -o "$WORK/unsigned.apk" -I "$JAR" --manifest AndroidManifest.xml "$WORK/res.zip"
(cd "$WORK/dex" && zip -q "$WORK/unsigned.apk" classes.dex)
KEY="${KEYSTORE:-$PWD/debug.keystore}"
[ -f "$KEY" ] || keytool -genkeypair -keystore "$KEY" -storepass android -keypass android -alias maple -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Maple AI Chat, O=Maple, C=US"
"$BT/zipalign" -f 4 "$WORK/unsigned.apk" "$WORK/aligned.apk"
"$BT/apksigner" sign --ks "$KEY" --ks-pass pass:android --key-pass pass:android --out "$OUT" "$WORK/aligned.apk"
"$BT/apksigner" verify "$OUT" && echo "signature OK"
"$BT/aapt2" dump permissions "$OUT"
ls -lh "$OUT"; sha256sum "$OUT" || shasum -a 256 "$OUT"
