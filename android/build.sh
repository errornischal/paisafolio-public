#!/usr/bin/env bash
# Builds paisafolio.apk with Gradle. Needs ANDROID_HOME (default /opt/android-sdk), a JDK,
# and the signing keystore: KEYSTORE=path KS_PASS=password ./build.sh
set -euo pipefail
cd "$(dirname "$0")"
: "${KEYSTORE:?set KEYSTORE to the signing keystore}"
: "${KS_PASS:?set KS_PASS to its password}"
export ANDROID_HOME=${ANDROID_HOME:-/opt/android-sdk}
export KEYSTORE=$(realpath "$KEYSTORE")
gradle -q --console=plain assembleRelease
cp build/outputs/apk/release/*-release.apk paisafolio.apk
# The website serves this copy to Android phones (Settings > Download the Android app).
cp paisafolio.apk ../Paisafolio.apk
"$ANDROID_HOME/build-tools/35.0.0/apksigner" verify paisafolio.apk && echo "built $(pwd)/paisafolio.apk"
