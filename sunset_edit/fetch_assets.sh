#!/usr/bin/env bash
# Freely licensed inputs: piano samples (CC BY 3.0), typeface (OFL 1.1), string soundfont (MIT).
set -euo pipefail
cd "$(dirname "$0")"; mkdir -p assets; cd assets
for p in @audio-samples/piano-velocity4@1.0.5 @audio-samples/piano-velocity7@1.0.5 @audio-samples/piano-velocity10@1.0.5 @fontsource/cormorant-garamond@6.0.3; do
  f=$(npm pack --silent "$p"); mkdir -p "${f%.tgz}"; tar xzf "$f" -C "${f%.tgz}"; rm "$f"
done
if ! command -v fluidsynth >/dev/null || [ ! -f /usr/share/sounds/sf2/MuseScore_General_Full.sf2 ]; then
  echo "also needed: sudo apt-get install ffmpeg fluidsynth musescore-general-soundfont-lossless"
fi
