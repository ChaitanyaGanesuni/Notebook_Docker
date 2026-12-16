import glob, re
from faster_whisper import WhisperModel
REF = "midnight energy drink by five am about half of it can still be in your blood im your liver but what did it cost you"
m = WhisperModel("base.en", device="cpu", compute_type="int8")
norm = lambda s: re.sub(r"[^a-z ]", "", s.lower().replace("a.m.", "am").replace("5", "five")).split()
ref = norm(REF)
for f in sorted(glob.glob("/tmp/claude-0/s/363911642875/scratchpad/tts/out/*.wav")) + ["/tmp/claude-0/s/363911642875/scratchpad/tts/out/elevenlabs_tom.mp3"]:
    segs, _ = m.transcribe(f, language="en")
    txt = " ".join(s.text for s in segs).strip()
    got = norm(txt)
    missing = [w for w in ref if w not in got]
    print(f.split("/")[-1], "| missing:", missing or "none", "|", txt)
