"""Whisper word times (unprompted: a prompt made Whisper drop words), mapped onto the script's own words.
Each word keeps the spoken text ('thirty') and a display form for captions ('30')."""
import json, pathlib, re, difflib, sys
from faster_whisper import WhisperModel
P = pathlib.Path(__file__).resolve().parent
S = json.load(open(P / "script.json"))["takes"][0]["lines"]
m = WhisperModel("small.en", device="cpu", compute_type="int8")
segs, _ = m.transcribe(str(P / "audio" / "narration.wav"), word_timestamps=True, language="en", beam_size=5)
hw = [w for s in segs for w in s.words]
norm = lambda x: re.sub(r"[^a-z]", "", x.lower())
NUM = {"30": ["thirty"], "41": ["forty", "one"], "9": ["nine"], "1": ["one"]}
spoken, disp = [], []
for l in S:
    for tok in l["spoken"].replace("-", " ").split(): spoken.append(tok)
    # display tokens aligned 1:1 with spoken tokens: a number like 41 spans 'forty one' (shown on the first, blank on the rest)
    for tok in l["text"].split():
        core = re.sub(r"[^0-9]", "", tok)
        if core in NUM: n = len(NUM[core]); disp += [tok] + [""] * (n - 1)
        else: disp.append(tok)
assert len(spoken) == len(disp), (len(spoken), len(disp))
# whisper may write numbers as digits: expand them
H = []
for w in hw:
    t = w.word.strip(); c = re.sub(r"[^0-9]", "", t)
    if c and c in NUM:
        parts = NUM[c]; d = (w.end - w.start) / len(parts)
        for i, p in enumerate(parts): H.append((p, w.start + i * d, w.start + (i + 1) * d))
    else:
        for i, p in enumerate(t.replace("-", " ").split()): H.append((p, w.start, w.end))
a = [norm(x) for x in spoken]; b = [norm(x[0]) for x in H]
sm = difflib.SequenceMatcher(a=a, b=b, autojunk=False)
T = [None] * len(a)
for tag, i1, i2, j1, j2 in sm.get_opcodes():
    if tag == "equal" or (i2 - i1 == j2 - j1):
        for k in range(i2 - i1): T[i1 + k] = (H[j1 + k][1], H[j1 + k][2])
miss = [spoken[i] for i, x in enumerate(T) if x is None]
for i in range(len(T)):   # fill gaps by interpolation
    if T[i] is None:
        p = next((T[j][1] for j in range(i - 1, -1, -1) if T[j]), 0.0); q = next((T[j][0] for j in range(i + 1, len(T)) if T[j]), p + 0.3)
        T[i] = (p, max(p + 0.05, q))
print("heard:", " ".join(x[0] for x in H)); print("unmatched (interpolated):", miss)
json.dump({"words": [{"text": s, "disp": d, "start": round(t[0], 3), "end": round(t[1], 3)} for s, d, t in zip(spoken, disp, T)]},
          open(P / "audio" / "words.json", "w"), indent=1, ensure_ascii=False)
