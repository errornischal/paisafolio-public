#!/usr/bin/env bash
# Builds paisafolio.apk with the Android SDK tools directly (no Gradle).
# Needs ANDROID_HOME, a JDK, and a keystore: KEYSTORE=path KS_PASS=password ./build.sh
set -euo pipefail
cd "$(dirname "$0")"
SDK=${ANDROID_HOME:-/opt/android-sdk}
BT=$SDK/build-tools/35.0.0
JAR=$SDK/platforms/android-35/android.jar
OUT=build
: "${KEYSTORE:?set KEYSTORE to the signing keystore}"
: "${KS_PASS:?set KS_PASS to its password}"
rm -rf $OUT && mkdir -p $OUT/res $OUT/gen $OUT/classes
$BT/aapt2 compile --dir res -o $OUT/res.zip
$BT/aapt2 link -o $OUT/base.apk -I $JAR --manifest AndroidManifest.xml \
  --java $OUT/gen $OUT/res.zip --auto-add-overlay
javac --release 11 -classpath $JAR -d $OUT/classes $(find src $OUT/gen -name '*.java')
$BT/d8 --min-api 26 --release --lib $JAR --output $OUT $(find $OUT/classes -name '*.class')
cp $OUT/base.apk $OUT/unaligned.apk
(cd $OUT && zip -q -u unaligned.apk classes.dex)
$BT/zipalign -f -p 4 $OUT/unaligned.apk $OUT/aligned.apk
$BT/apksigner sign --ks "$KEYSTORE" --ks-pass "pass:$KS_PASS" --out paisafolio.apk $OUT/aligned.apk
$BT/apksigner verify paisafolio.apk && echo "built $(pwd)/paisafolio.apk"
