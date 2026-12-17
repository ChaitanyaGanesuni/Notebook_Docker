import time, numpy as np, soundfile as sf
import llama_cpp
_L = llama_cpp.Llama
class _Small(_L):
    def __init__(self, *a, **k):
        k['n_ctx'] = 4096
        super().__init__(*a, **k)
llama_cpp.Llama = _Small
from orpheus_cpp import OrpheusCpp
LINE = "Midnight energy drink? By five A M, about half of it can still be in your blood. <sigh> I'm your liver. But what did it cost you?"
m = OrpheusCpp(lang="en", n_threads=4, verbose=False)
for v in ["dan", "leo"]:
    t = time.time()
    sr, audio = m.tts(LINE, options={"voice_id": v})
    a = np.asarray(audio).squeeze()
    if a.dtype != np.float32: a = a.astype(np.float32) / 32768.0
    sf.write(f"/tmp/claude-0/s/363911642875/scratchpad/tts/out/orpheus_{v}.wav", a, sr)
    print(v, round(len(a) / sr, 2), "s audio in", round(time.time() - t, 1), "s")
