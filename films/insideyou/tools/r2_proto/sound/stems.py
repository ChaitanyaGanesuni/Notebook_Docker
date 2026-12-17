# usage: stems.py voice music sfx [music_db_offset sfx_db]  -> windowed levels (400 ms RMS, dBFS) of each bus as mixed
import sys, numpy as np, librosa
v, _ = librosa.load(sys.argv[1], sr=24000); m, _ = librosa.load(sys.argv[2], sr=24000); s, _ = librosa.load(sys.argv[3], sr=24000)
sfx_db = float(sys.argv[4]) if len(sys.argv) > 4 else -4
s = s * 10 ** (sfx_db / 20)
n = min(len(v), len(m), len(s)); v, m, s = v[:n], m[:n], s[:n]
W = 9600
def lev(x): 
    r = np.sqrt(np.array([np.mean(x[i:i+W]**2) for i in range(0, n - W, W // 4)]) + 1e-12); return 20*np.log10(r)
lv, lm, ls = lev(v), lev(m), lev(s)
speech = lv > lv.max() - 20
print(f"voice while speaking: median {np.median(lv[speech]):.1f} dB")
print(f"music while voice speaks: median {np.median(lm[speech]):.1f} dB -> voice-over-music {np.median(lv[speech]-lm[speech]):.1f} dB (10th pct {np.percentile(lv[speech]-lm[speech],10):.1f})")
print(f"music in voice gaps: median {np.median(lm[~speech]):.1f} dB  (n windows {np.sum(~speech)})")
print(f"sfx peaks (400 ms windows): top5 {np.sort(ls)[-5:].round(1)}, vs voice max {lv.max():.1f}")
pk = lambda x: 20*np.log10(np.abs(x).max())
print(f"sample peaks: voice {pk(v):.1f}, music {pk(m):.1f}, sfx {pk(s):.1f}")
