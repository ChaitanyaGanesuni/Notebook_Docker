import time, torch, torchaudio
from chatterbox.tts import ChatterboxTTS
LINE = "Midnight energy drink? By five A M, about half of it can still be in your blood. I'm your liver. But what did it cost you?"
torch.manual_seed(7)
m = ChatterboxTTS.from_pretrained(device="cpu")
for name, ex, cfg in [("normal", 0.5, 0.5), ("dramatic", 0.8, 0.3)]:
    t = time.time()
    wav = m.generate(LINE, exaggeration=ex, cfg_weight=cfg)
    torchaudio.save(f"/tmp/claude-0/s/363911642875/scratchpad/tts/out/chatterbox_{name}.wav", wav, m.sr)
    print(name, round(wav.shape[-1] / m.sr, 2), "s audio in", round(time.time() - t, 1), "s")
