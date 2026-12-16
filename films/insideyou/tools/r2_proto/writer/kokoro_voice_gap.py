"""Voice a Short with Kokoro (free, Apache 2.0), line by line, with natural pacing, then build the engine's timing.

    VENV/bin/python kokoro_voice.py PROJECT VOICE [VOICE2:weight]
    e.g. kokoro_voice.py ../v01-michael am_michael

Per line: its own speed (from the line's "kokoro_speed" or a default by role), a varied pause after it, gentle
studio processing (high-pass, light compression, a touch of room) and a faint room-tone floor so the gaps are not
digital silence. Writes audio/lines/segNN.wav, audio/narration.m4a and audio/timing.json in toon_short's format.
Needs: kokoro, soundfile, numpy (in the audio-test venv) and ffmpeg.
"""
import json, pathlib, subprocess, sys
import numpy as np, soundfile as sf
from kokoro import KPipeline

SR = 24000
p = pathlib.Path(sys.argv[1]).resolve()
voice = sys.argv[2]
s = json.load(open(p / "script.json"))
lines = [l for t in s["takes"] for l in t["lines"]]
# Pacing: the hook is brisk, the fact is slower, the punchline slower still, the loop line trails off.
SPEED = {1: 1.04, 2: 0.98, 3: 1.02, 4: 1.03, 5: 0.96, 6: 0.92, 7: 1.02, 8: 0.97}
GAP = {1: 0.30, 2: 0.42, 3: 0.32, 4: 0.36, 5: 0.28, 6: 0.44, 7: 0.36}
LEAD, TAIL = 0.25, 0.45
pipe = KPipeline(lang_code="a", repo_id="hexgrad/Kokoro-82M")
(p / "audio" / "lines").mkdir(parents=True, exist_ok=True)
FX = ("highpass=f=75,equalizer=f=3200:t=q:w=1.2:g=1.5,equalizer=f=250:t=q:w=1:g=-1.5,"
      "acompressor=threshold=-20dB:ratio=2.5:attack=8:release=120:makeup=2,"
      "aecho=0.9:0.9:18|31:0.06|0.035")
segs, t, chunks = [], LEAD, [np.zeros(int(LEAD * SR), np.float32)]
rng = np.random.default_rng(3)
for l in lines:
    sp = l.get("kokoro_speed", SPEED.get(l["id"], 1.0))
    a = np.concatenate([x for _, _, x in pipe(l.get("kokoro_spoken", l["spoken"]), voice=voice, speed=sp)]).astype(np.float32)
    raw = p / "audio" / "lines" / f"raw{l['id']:02d}.wav"
    out = p / "audio" / "lines" / f"seg{l['id']:02d}.wav"
    sf.write(raw, a, SR)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(raw), "-af",
                    FX + ",silenceremove=start_periods=1:start_threshold=-50dB,areverse,"
                    "silenceremove=start_periods=1:start_threshold=-50dB,areverse,afade=t=in:d=0.01,areverse,afade=t=in:d=0.04,areverse",
                    "-ar", str(SR), "-ac", "1", str(out)], check=True)
    a, _ = sf.read(out, dtype="float32")
    d = len(a) / SR
    segs.append({"id": l["id"], "scene": "T01", "caption": l["text"], "vo": l["spoken"],
                 "start": round(t, 3), "end": round(t + d, 3), "duration": round(d, 3)})
    chunks.append(a)
    gap = l.get("kokoro_gap", GAP.get(l["id"], 0.0)) if l is not lines[-1] else TAIL
    chunks.append(np.zeros(int(gap * SR), np.float32))
    t += d + gap
    print(f"line {l['id']}: speed {sp:.2f}  {d:5.2f}s  {l['spoken'][:60]}")
voice_track = np.concatenate(chunks)
voice_track += rng.normal(0, 10 ** (-62 / 20), voice_track.shape).astype(np.float32)   # faint room tone
wav = p / "audio" / "narration.wav"
sf.write(wav, voice_track, SR)
subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(wav), "-af", "loudnorm=I=-16:TP=-1.5:LRA=11", "-ar", "44100",
                "-c:a", "aac", "-b:a", "192k", str(p / "audio" / "narration.m4a")], check=True)
total = round(len(voice_track) / SR, 3)
json.dump({"total_duration": total, "lead_in": LEAD, "tail_out": TAIL, "tempo": 1.0, "voice": f"kokoro {voice}",
           "segments": segs}, open(p / "audio" / "timing.json", "w"), indent=1)
print(f"narration {total}s -> audio/timing.json")
