# usage: asr.py out.json audio1 [audio2 ...]  -> word timestamps per file
import sys, json
from faster_whisper import WhisperModel
m = WhisperModel("base.en", device="cpu", compute_type="int8")
res = {}
for f in sys.argv[2:]:
    segs, _ = m.transcribe(f, word_timestamps=True, beam_size=5, language="en", vad_filter=False)
    words = [dict(w=w.word.strip(), s=round(w.start, 3), e=round(w.end, 3), p=round(w.probability, 3)) for s in segs for w in s.words]
    res[f] = words
    print(f, " ".join(w["w"] for w in words))
json.dump(res, open(sys.argv[1], "w"), indent=0)
