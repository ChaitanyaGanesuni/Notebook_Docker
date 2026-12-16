"""Real word times for a voiced Short, from faster-whisper, plus a check that every scripted word was said.

    VENV/bin/python words_json.py PROJECT        # writes PROJECT/audio/words.json; exits 1 on a wrong or missing word

toon_short.py reads audio/words.json (when it exists) to time captions, punch-ins, scene actions and sound effects on
the real words instead of estimating from letter counts. Captions still use the script's own text.
"""
import json, pathlib, re, sys
from difflib import SequenceMatcher
from faster_whisper import WhisperModel

p = pathlib.Path(sys.argv[1]).resolve()
s = json.load(open(p / "script.json"))
spoken = " ".join(l["spoken"] for t in s["takes"] for l in t["lines"])
m = WhisperModel("small.en", device="cpu", compute_type="int8")
segs, _ = m.transcribe(str(p / "audio" / "narration.m4a"), language="en", word_timestamps=True,
                       initial_prompt=spoken)
words = [{"text": w.word.strip(), "start": round(w.start, 3), "end": round(w.end, 3), "p": round(w.probability, 2)}
         for sg in segs for w in sg.words]
json.dump({"words": words}, open(p / "audio" / "words.json", "w"), indent=0)

NUM = {"5": "five", "1": "one", "2": "two", "6": "six", "7": "seven", "12": "twelve", "20": "twenty"}
def toks(x):
    x = x.lower().replace("a.m.", "am").replace("a m", "am").replace("’", "'")
    return [NUM.get(w, w) for w in re.findall(r"[a-z0-9']+", x)]
ref, got = toks(spoken), toks(" ".join(w["text"] for w in words))
bad = [op for op in SequenceMatcher(None, ref, got, autojunk=False).get_opcodes() if op[0] != "equal"]
print(f"{len(words)} words timed -> audio/words.json")
low = [w["text"] for w in words if w["p"] < 0.4]
if low:
    print("low confidence (listen to these):", low)
for tag, i1, i2, j1, j2 in bad:
    print(f"  {tag}: script {' '.join(ref[i1:i2])!r} vs heard {' '.join(got[j1:j2])!r}")
sys.exit(1 if any(t in ("replace", "delete") for t, *_ in bad) else 0)
