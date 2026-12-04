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
printf 'disk.dataPartition.size=2048M\nhw.cpu.ncore=2\n' >> "$ANDROID_AVD_HOME/ci.avd/config.ini"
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

# Booted is not idle: Play services and package optimisation keep the guest's 2 vCPUs busy for minutes after
# boot_completed, and taps sent then are dropped (run 46971814179: "System UI isn't responding" at launch, then the
# #use-gps tap never reached the app). Wait until the guest's 1-minute load is below 2.0 on two readings in a row,
# at most 7 min (run 47042225944 settled at 295 s), and log each reading so a slow settle is visible.
calm=0
for i in $(seq 1 84); do
  load="$("$ADB" shell cat /proc/loadavg 2>/dev/null | cut -d' ' -f1 || true)"
  echo "guest load ${load:-?} at $((i * 5))s after boot"
  if awk -v l="${load:-99}" 'BEGIN { exit !(l < 2.0) }'; then calm=$((calm + 1)); else calm=0; fi
  [ "$calm" -ge 2 ] && break
  sleep 5
done
[ "$calm" -ge 2 ] && echo "guest settled" || echo "guest still busy after 420s; continuing"
echo "emulator ready (API $API)"
