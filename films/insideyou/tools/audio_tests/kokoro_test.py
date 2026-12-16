import time, soundfile as sf, numpy as np
from kokoro import KPipeline
LINE = "Midnight energy drink? By five A M, about half of it can still be in your blood. I'm your liver. But what did it cost you?"
p = KPipeline(lang_code="a")
for v in ["am_michael", "am_puck", "am_fenrir"]:
    t = time.time()
    audio = np.concatenate([a for _, _, a in p(LINE, voice=v, speed=1.0)])
    sf.write(f"/tmp/claude-0/s/363911642875/scratchpad/tts/out/kokoro_{v}.wav", audio, 24000)
    print(v, round(len(audio) / 24000, 2), "s audio in", round(time.time() - t, 1), "s")
