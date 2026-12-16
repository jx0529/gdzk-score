#!/usr/bin/env bash
set -e
ROOT="$(cd "$(dirname "$0")" && pwd)"
JDK_BIN="${JDK_BIN:-/home/user/jdk/jdk-17.0.13+11/bin}"
BT="${BUILD_TOOLS:-/home/user/android/android-14}"
AJ="${ANDROID_JAR:-/home/user/android/android-35/android.jar}"
KS="${KS:-/home/user/Doubao/chats/38460535210621698/app/build/release.jks}"
KS_PASS="${KS_PASS:-gdzk2026}"
KS_ALIAS="${KS_ALIAS:-gdzk}"
OUT="$ROOT/客服工作台.apk"
export PATH="$JDK_BIN:$PATH"
cd "$ROOT"
rm -rf build gen
mkdir -p build/dex
echo "[1/5] aapt2 compile"
"$BT/aapt2" compile --dir res -o build/res.zip
echo "[2/5] aapt2 link"
"$BT/aapt2" link -o build/unsigned.apk -I "$AJ" --manifest AndroidManifest.xml \
  -R build/res.zip --java gen --auto-add-overlay -A assets \
  --min-sdk-version 21 --target-sdk-version 34
echo "[3/5] javac"
javac -source 8 -target 8 -nowarn -classpath "$AJ" -d build/classes \
  java/com/gdzk/support/MainActivity.java gen/com/gdzk/support/R.java
echo "[4/5] d8 + 打包"
java -cp "$BT/lib/d8.jar" com.android.tools.r8.D8 --lib "$AJ" --min-api 21 \
  --output build/dex build/classes/com/gdzk/support/*.class
python3 - <<'PY'
import zipfile, shutil
shutil.copy('build/unsigned.apk','build/withdex.apk')
z=zipfile.ZipFile('build/withdex.apk','a'); z.write('build/dex/classes.dex','classes.dex'); z.close()
PY
"$BT/zipalign" -f -p 4 build/withdex.apk build/aligned.apk
echo "[5/5] 签名"
"$BT/apksigner" sign --ks "$KS" --ks-pass "pass:$KS_PASS" --ks-key-alias "$KS_ALIAS" \
  --key-pass "pass:$KS_PASS" --out "$OUT" build/aligned.apk
echo "完成：$OUT"
