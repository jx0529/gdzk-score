#!/usr/bin/env bash
# 广东 3+证书 分数线定位 —— APK 构建脚本（无 Gradle，手写 aapt2 / d8 / apksigner 流水线）
# 用法：./build.sh           构建并签名，输出到项目根目录
#      ./build.sh --unsigned 只构建不签名
set -e

ROOT="$(cd "$(dirname "$0")" && pwd)"
APP="$ROOT/app"

# ==== 按你本机环境修改这三行 ====
JDK_BIN="${JDK_BIN:-/home/user/jdk/jdk-17.0.13+11/bin}"
BUILD_TOOLS="${BUILD_TOOLS:-/home/user/android/android-14}"
ANDROID_JAR="${ANDROID_JAR:-/home/user/android/android-35/android.jar}"
# ================================

export PATH="$JDK_BIN:$PATH"
BT="$BUILD_TOOLS"
AJ="$ANDROID_JAR"
KS="$APP/build/release.jks"          # 你的签名密钥（不入库，自行放置）
KS_PASS="${KS_PASS:-gdzk2026}"
KS_ALIAS="${KS_ALIAS:-gdzk}"

OUT="$ROOT/gdzk-score-latest.apk"

cd "$APP"
rm -rf build/res.zip build/unsigned.apk gen build/classes build/dex build/withdex.apk build/aligned.apk
mkdir -p build/dex

echo "[1/6] aapt2 compile"
"$BT/aapt2" compile --dir res -o build/res.zip

echo "[2/6] aapt2 link"
"$BT/aapt2" link -o build/unsigned.apk -I "$AJ" \
  --manifest AndroidManifest.xml -R build/res.zip \
  --java gen --auto-add-overlay -A assets \
  --min-sdk-version 21 --target-sdk-version 34

echo "[3/6] javac"
javac -source 8 -target 8 -nowarn -classpath "$AJ" -d build/classes \
  java/com/gdzk/score/MainActivity.java gen/com/gdzk/score/R.java

echo "[4/6] d8"
java -cp "$BT/lib/d8.jar" com.android.tools.r8.D8 \
  --lib "$AJ" --min-api 21 --output build/dex build/classes/com/gdzk/score/*.class

echo "[5/6] 打包 dex + zipalign"
python3 - <<'PY'
import zipfile, shutil
shutil.copy('build/unsigned.apk', 'build/withdex.apk')
z = zipfile.ZipFile('build/withdex.apk', 'a')
z.write('build/dex/classes.dex', 'classes.dex')
z.close()
PY
"$BT/zipalign" -f -p 4 build/withdex.apk build/aligned.apk

if [ "$1" = "--unsigned" ]; then
  cp build/aligned.apk "$OUT"
  echo "未签名输出：$OUT"
  exit 0
fi

echo "[6/6] apksigner"
java -jar "$BT/lib/apksigner.jar" sign \
  --ks "$KS" --ks-pass "pass:$KS_PASS" --key-pass "pass:$KS_PASS" --ks-key-alias "$KS_ALIAS" \
  --out "$OUT" build/aligned.apk

ls -l "$OUT"
echo "完成：$OUT"
