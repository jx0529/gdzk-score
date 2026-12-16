#!/bin/bash
# 生成界面热更新补丁：只含 assets 里的界面文件，不含 APK
# 用法：./patch/build_patch.sh 6602 "这次改了什么" [base版本号，默认当前 versionCode]
set -e
cd "$(dirname "$0")/.."
V="${1:?需要补丁号，例如 6602}"
NOTE="${2:-界面优化}"
CODE="${3:-$(grep -o 'android:versionCode="[0-9]*"' app/AndroidManifest.xml | grep -o '[0-9]*')}"
TMP=$(mktemp -d)
cp app/assets/index.html app/assets/account.js app/assets/license.js app/assets/campus.js app/assets/data.js app/assets/sz.js "$TMP"/
( cd "$TMP" && zip -q -9 "../patch_v$V.zip" index.html account.js license.js campus.js data.js sz.js ) || ( cd "$TMP" && python3 -c "
import zipfile,os
z=zipfile.ZipFile('../patch_v$V.zip','w',zipfile.ZIP_DEFLATED,9)
for f in ['index.html','account.js','license.js','campus.js','data.js','sz.js']: z.write(f,f)
z.close()")
ZIP="../patch_v$V.zip"
HASH=$(sha256sum "$TMP/../patch_v$V.zip" | cut -d' ' -f1)
mv "$TMP/../patch_v$V.zip" "patch/v$V.zip"
cat > "patch/current.json" <<JSON
{"v":$V,"base":$CODE,"zip":"v$V.zip","hash":"$HASH","note":"$NOTE","at":"$(date -u +%FT%TZ)"}
JSON
rm -rf "$TMP"
echo "补丁 v$V（base=$CODE，$(stat -c%s patch/v$V.zip) B）"
cat patch/current.json
