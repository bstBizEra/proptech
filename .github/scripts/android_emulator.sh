#!/usr/bin/env bash
# Boot a headless Android emulator on a GitHub-hosted Ubuntu runner (WP-0027).
# Uses only the Android SDK preinstalled on the image (sdkmanager, avdmanager, emulator).
set -euo pipefail
API="${ANDROID_EMULATOR_API:-34}"
IMAGE="system-images;android-${API};google_apis;x86_64"
SDK="${ANDROID_HOME:?ANDROID_HOME not set}"
TOOLS="$SDK/cmdline-tools/latest/bin"

# KVM for hardware acceleration (the emulator is unusably slow without it).
echo 'KERNEL=="kvm", GROUP="kvm", MODE="0666", OPTIONS+="static_node=kvm"' | sudo tee /etc/udev/rules.d/99-kvm4all.rules >/dev/null
sudo udevadm control --reload-rules
sudo udevadm trigger --name-match=kvm

yes | "$TOOLS/sdkmanager" --licenses >/dev/null || true
"$TOOLS/sdkmanager" --install "platform-tools" "emulator" "$IMAGE" >/dev/null
echo no | "$TOOLS/avdmanager" create avd --force -n ci -k "$IMAGE" -d pixel_6 >/dev/null

nohup "$SDK/emulator/emulator" -avd ci -no-window -no-audio -no-boot-anim -no-snapshot \
  -gpu swiftshader_indirect -camera-back none -camera-front none -memory 4096 > /tmp/emulator.log 2>&1 &

"$SDK/platform-tools/adb" wait-for-device
for i in $(seq 1 180); do
  [ "$("$SDK/platform-tools/adb" shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = "1" ] && break
  sleep 2
done
[ "$("$SDK/platform-tools/adb" shell getprop sys.boot_completed | tr -d '\r')" = "1" ] || { tail -50 /tmp/emulator.log; exit 1; }
for s in window_animation_scale transition_animation_scale animator_duration_scale; do
  "$SDK/platform-tools/adb" shell settings put global "$s" 0
done
"$SDK/platform-tools/adb" shell input keyevent 82    # dismiss the lock screen
echo "emulator ready (API $API)"
