#!/usr/bin/env bash
# Mix a toon-short project with an ACE-Step music bed instead of the engine's synthesised score.
#   mix_with_bed.sh PROJECT BED.wav    -> PROJECT/audio/mix_final.m4a (about -14 LUFS, peaks under -1.5 dBTP)
set -euo pipefail
P=$1; BED=$2
SK=/home/user/Notebook_Docker/.claude/skills
python3 $SK/toon-short/scripts/toon_short.py audio --project "$P" > /dev/null   # builds sfx.wav from the cues
T=$(python3 -c "import json;print(json.load(open('$P/audio/timing.json'))['total_duration'])")
# the bed: trimmed to the Short, a soft start, and a fade into the loop point
ffmpeg -v error -y -i "$BED" -af "atrim=0:$T,afade=t=in:d=0.25,afade=t=out:st=$(python3 -c "print(max(0,$T-0.9))"):d=0.9" -ar 44100 "$P/audio/bed.wav"
python3 $SK/cinematic-film/scripts/mix_soundtrack.py --project "$P" --voice audio/narration.m4a --sfx audio/sfx.wav \
  --music audio/bed.wav --out audio/mix.m4a --music-db -9 --sfx-db -4 --duck-ratio 4 --duck-threshold 0.03 \
  --music-level 0.09 --music-eq-dip 4 --fade-in 0.02 --fade-out 0.05 --lufs -14 > /dev/null
ffmpeg -v error -y -i "$P/audio/mix.m4a" -af "alimiter=limit=0.84:attack=3:release=60:level=disabled:asc=1" -c:a aac -b:a 256k "$P/audio/mix_final.m4a"
ffmpeg -v info -i "$P/audio/mix_final.m4a" -af ebur128=peak=true -f null - 2>&1 | grep -E "^\s+(I|Peak):" | tail -2
