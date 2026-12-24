#!/usr/bin/env bash
# Runs a command on a private virtual desktop with a window manager and a virtual microphone.
# Used for end-to-end tests on Linux, where no screen or sound card is available.
#
#   scripts/virtual-desktop.sh cargo test -p vf-platform --test desktop -- --ignored --test-threads=1
#
# Play a WAV file into the microphone with: paplay --device=vf_mic speech.wav
# Needs: xvfb openbox xdotool pulseaudio pulseaudio-utils libasound2-plugins mousepad
set -euo pipefail

export DISPLAY="${VF_DISPLAY:-:97}"
export XDG_RUNTIME_DIR="${XDG_RUNTIME_DIR:-$(mktemp -d)}"
pids=()
cleanup() { for p in "${pids[@]}"; do kill "$p" 2>/dev/null || true; done; }
trap cleanup EXIT

Xvfb "$DISPLAY" -screen 0 1440x900x24 >/dev/null 2>&1 & pids+=($!)
for _ in $(seq 50); do xdotool getdisplaygeometry >/dev/null 2>&1 && break; sleep 0.1; done
openbox >/dev/null 2>&1 & pids+=($!)

if command -v pulseaudio >/dev/null; then
  export PULSE_SERVER="unix:$XDG_RUNTIME_DIR/vf-pulse"
  pulseaudio -n --daemonize=no --exit-idle-time=-1 --disallow-exit \
    -L "module-native-protocol-unix socket=$XDG_RUNTIME_DIR/vf-pulse auth-anonymous=1" \
    -L "module-null-sink sink_name=vf_mic" -L "module-always-sink" >/dev/null 2>&1 & pids+=($!)
  for _ in $(seq 50); do pactl info >/dev/null 2>&1 && break; sleep 0.1; done
  pactl set-default-source vf_mic.monitor || echo "warning: no virtual microphone" >&2
fi

sleep 0.5
dbus-run-session -- "$@"
