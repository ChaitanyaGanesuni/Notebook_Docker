"""Cut a one-take narration into lines at the true word boundaries ElevenLabs returns,
instead of guessing from silences. Writes audio/lines/segNN.wav (overwriting split_takes' guesses).

    python3 split_by_words.py PROJECT   # needs PROJECT/audio/words.json and audio/takes/T01.wav
words.json: [{"text": ..., "start": s, "end": s}, ...] for the whole take, in order.
Line boundaries come from the token counts of each line's "spoken" text.
"""
import json, pathlib, subprocess, sys
p = pathlib.Path(sys.argv[1])
s = json.load(open(p / "script.json"))
words = json.load(open(p / "audio" / "words.json"))
lines = [l for t in s["takes"] for l in t["lines"]]
spans, k = [], 0
for l in lines:
    n = len(l["spoken"].split())
    seg = words[k:k + n]
    assert len(seg) == n, f"line {l['id']}: ran out of words"
    spans.append((seg[0]["start"], seg[-1]["end"]))
    k += n
assert k == len(words), f"{len(words) - k} words left over: the script and the take differ"
cuts = [0.0] + [(a[1] + b[0]) / 2 for a, b in zip(spans, spans[1:])]
for i, (l, (a, b)) in enumerate(zip(lines, spans)):
    t0 = max(cuts[i], a - 0.06)
    t1 = min(b + 0.08, cuts[i + 1] if i + 1 < len(cuts) else b + 0.08)
    out = p / "audio" / "lines" / f"seg{l['id']:02d}.wav"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(p / "audio" / "takes" / "T01.wav"), "-ss", f"{t0:.3f}",
                    "-to", f"{t1:.3f}", "-af", "afade=t=in:d=0.01,areverse,afade=t=in:d=0.02,areverse", str(out)], check=True)
    print(f"line {l['id']}: {a:6.2f}-{b:6.2f}  ({b - a:.2f}s)  {l['spoken'][:50]}")
