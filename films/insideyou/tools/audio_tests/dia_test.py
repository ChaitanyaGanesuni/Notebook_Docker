import time, torch, soundfile as sf
from dia.model import Dia
torch.manual_seed(7)
LINE = "[S1] Midnight energy drink? By five A M, about half of it can still be in your blood. (sighs) I'm your liver. But what did it cost you?"
m = Dia.from_pretrained("nari-labs/Dia-1.6B-0626", compute_dtype="float32", device="cpu")
t = time.time()
out = m.generate(LINE, use_torch_compile=False, verbose=False, cfg_scale=3.0, temperature=1.8, top_p=0.90, cfg_filter_top_k=50)
sf.write("/tmp/claude-0/s/363911642875/scratchpad/tts/out/dia.wav", out, 44100)
print("dia", round(len(out) / 44100, 2), "s audio in", round(time.time() - t, 1), "s")
