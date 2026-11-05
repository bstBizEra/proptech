#!/usr/bin/env bash
# Boot a headless Android emulator on a GitHub-hosted Ubuntu runner (WP-0027).
# Uses only the Android SDK preinstalled on the image (sdkmanager, avdmanager, emulator).
set -euo pipefail
trap 'echo "emulator exited (boot script failed at line $LINENO)"' ERR
API="${ANDROID_EMULATOR_API:-34}"
IMAGE="system-images;android-${API};google_apis;x86_64"
SDK="${ANDROID_HOME:?ANDROID_HOME not set}"
TOOLS="$SDK/cmdline-tools/latest/bin"
ADB="$SDK/platform-tools/adb"
# avdmanager and the emulator resolve the AVD directory differently (ANDROID_USER_HOME, ANDROID_SDK_HOME,
# $HOME/.android); pin one directory for both, or the emulator reports "Unknown AVD name".
export ANDROID_AVD_HOME="${ANDROID_AVD_HOME:-$HOME/.android/avd}"
mkdir -p "$ANDROID_AVD_HOME"

# KVM for hardware acceleration (the emulator is unusably slow without it).
echo 'KERNEL=="kvm", GROUP="kvm", MODE="0666", OPTIONS+="static_node=kvm"' | sudo tee /etc/udev/rules.d/99-kvm4all.rules >/dev/null
sudo udevadm control --reload-rules
sudo udevadm trigger --name-match=kvm

yes | "$TOOLS/sdkmanager" --licenses >/dev/null || true
"$TOOLS/sdkmanager" --install "platform-tools" "emulator" "$IMAGE" >/dev/null
echo no | "$TOOLS/avdmanager" create avd --force -n ci -k "$IMAGE" -d pixel_6 -p "$ANDROID_AVD_HOME/ci.avd" >/dev/null
# The default 6 GB data partition plus overhead does not fit beside a Gradle build on a hosted runner;
# the smoke installs one ~50 MB APK, so 2 GB is ample.
printf 'disk.dataPartition.size=2048M\nhw.cpu.ncore=4\n' >> "$ANDROID_AVD_HOME/ci.avd/config.ini"
"$SDK/emulator/emulator" -list-avds | grep -qx ci || { echo "AVD ci not visible to the emulator in $ANDROID_AVD_HOME"; ls -la "$ANDROID_AVD_HOME"; exit 1; }

nohup "$SDK/emulator/emulator" -avd ci -no-metrics -partition-size 2048 -no-window -no-audio -no-boot-anim -no-snapshot \
  -gpu swiftshader_indirect -camera-back none -camera-front none -memory 4096 > /tmp/emulator.log 2>&1 &
EMU=$!

# Fail fast: a dead emulator process must not leave adb waiting until the job times out.
booted=""
for i in $(seq 1 240); do
  kill -0 "$EMU" 2>/dev/null || { echo "emulator exited"; tail -50 /tmp/emulator.log; exit 1; }
  [ "$("$ADB" shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = "1" ] && { booted=1; break; }
  sleep 2
done
[ -n "$booted" ] || { echo "emulator did not boot in 8 min"; tail -50 /tmp/emulator.log; exit 1; }
for s in window_animation_scale transition_animation_scale animator_duration_scale; do
  "$ADB" shell settings put global "$s" 0
done
"$ADB" shell input keyevent 82    # dismiss the lock screen
echo "emulator ready (API $API)"
