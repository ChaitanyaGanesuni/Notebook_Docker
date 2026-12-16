# usage: qcheck.py asr.json label=audio ... : pitch move (st) across target words: question ends and the loop tag
import sys, json, numpy as np, parselmouth
asr = json.load(open(sys.argv[1]))
TARGETS = ["drink", "you?", "notice?", "another"]
for arg in sys.argv[2:]:
    label, f = arg.split("=", 1)
    import librosa; y,_ = librosa.load(f, sr=24000); snd = parselmouth.Sound(y, 24000); p = snd.to_pitch_ac(time_step=0.005, pitch_floor=70, pitch_ceiling=300, voicing_threshold=0.45)
    f0 = p.selected_array["frequency"]; t = p.xs()
    words = asr[f]; out = []
    for i, w in enumerate(words):
        lw = w["w"].lower().strip(".,")
        hit = (lw == "drink" and i < 4) or (lw.startswith("you") and i > 0 and words[i-1]["w"].lower().startswith("cost")) \
              or (lw.startswith("notice") and i > 60) or lw.startswith("another")
        if not hit: continue
        m = (t >= w["s"]) & (t <= w["e"] + 0.05) & (f0 > 0)
        if m.sum() < 4: out.append(f"{lw}: unvoiced"); continue
        x = 12 * np.log2(f0[m]); n = max(2, m.sum() // 3)
        out.append(f"{lw}: {np.mean(x[-n:]) - np.mean(x[:n]):+.1f} st")
    print(f"{label:10s}", "  ".join(out))
