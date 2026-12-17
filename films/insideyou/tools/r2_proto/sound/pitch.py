# usage: pitch.py label=audio ... : Praat F0 stats (robust), per 1-s window range, and voiced-time share
import sys, numpy as np, parselmouth
for arg in sys.argv[1:]:
    label, f = arg.split("=", 1)
    snd = parselmouth.Sound(f)
    p = snd.to_pitch_ac(time_step=0.01, pitch_floor=70, pitch_ceiling=280, voicing_threshold=0.5, octave_jump_cost=0.6)
    f0 = p.selected_array["frequency"]; t = p.xs()
    v = f0 > 0
    st = 12 * np.log2(f0[v] / np.median(f0[v]))
    # per-second ranges
    rngs = []
    for s in np.arange(0, t[-1], 1.0):
        m = v & (t >= s) & (t < s + 1)
        if m.sum() > 20:
            x = 12 * np.log2(f0[m] / np.median(f0[v])); rngs.append(np.percentile(x, 90) - np.percentile(x, 10))
    print(f"{label:10s} F0 med {np.median(f0[v]):5.0f} Hz  sd {st.std():4.2f} st  10-90% {np.percentile(st,90)-np.percentile(st,10):4.1f} st  mean 1-s range {np.mean(rngs):4.2f} st (sd {np.std(rngs):.2f})")
