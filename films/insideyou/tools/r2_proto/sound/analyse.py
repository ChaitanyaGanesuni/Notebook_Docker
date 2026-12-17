# usage: analyse.py asr.json label=audio ...   prose stats of each narration
import sys, json, numpy as np, librosa
asr = json.load(open(sys.argv[1]))
SENT_END = (".", "?", "!", ",")
for arg in sys.argv[2:]:
    label, f = arg.split("=", 1)
    y, sr = librosa.load(f, sr=24000, mono=True)
    words = asr[f]
    dur_speech = words[-1]["e"] - words[0]["s"]
    wpm = len(words) / dur_speech * 60
    # silences: frames below -40 dB rel peak, min 80 ms
    hop = 240
    rms = librosa.feature.rms(y=y, frame_length=960, hop_length=hop)[0]
    db = 20 * np.log10(rms / rms.max() + 1e-9)
    sil = db < -40
    runs, start = [], None
    for i, v in enumerate(sil):
        if v and start is None: start = i
        if not v and start is not None:
            d = (i - start) * hop / sr
            if d >= 0.08: runs.append((start * hop / sr, d))
            start = None
    inner = [d for t, d in runs if t > words[0]["s"] - 0.05 and t < words[-1]["e"]]
    # pitch
    f0, vf, _ = librosa.pyin(y, fmin=60, fmax=300, sr=sr, frame_length=1024, hop_length=hop)
    tt = librosa.times_like(f0, sr=sr, hop_length=hop)
    st = 12 * np.log2(f0 / np.nanmedian(f0))
    # sentence ends: last voiced 250 ms before each word ending with punctuation
    ends = []
    q_ends = []
    for w in words:
        if w["w"].endswith(SENT_END):
            m = (tt > w["e"] - 0.35) & (tt <= w["e"]) & ~np.isnan(st)
            if m.sum() > 4:
                sl = np.polyfit(tt[m], st[m], 1)[0] * 0.35  # semitone change over last 350 ms
                ends.append(round(float(sl), 1))
    # per-phrase pitch range (between silences)
    print(f"\n== {label}: {len(words)} words, speech span {dur_speech:.2f}s, {wpm:.0f} wpm, file {len(y)/sr:.2f}s")
    print(f"  F0 median {np.nanmedian(f0):.0f} Hz, sd {np.nanstd(st):.2f} st, 5-95% range {np.nanpercentile(st,95)-np.nanpercentile(st,5):.1f} st")
    print(f"  pauses >=80ms inside speech: n={len(inner)} mean {np.mean(inner):.2f} sd {np.std(inner):.3f} min {min(inner):.2f} max {max(inner):.2f}")
    print("  pause list:", " ".join(f"{d:.2f}" for d in inner))
    print("  sentence/clause-end pitch moves (st over last 350ms):", ends)
    # word durations / rate variability per word
    wd = np.array([w["e"] - w["s"] for w in words])
    print(f"  word dur mean {wd.mean():.3f} cv {wd.std()/wd.mean():.2f}; low-confidence words:", [(w['w'], w['p']) for w in words if w['p'] < 0.6])
    # onsets: rise time from -40 dB to -12 dB at each phrase start
    rises = []
    for t, d in runs:
        i = int((t + d) * sr / hop)
        j = i
        while j < len(db) and db[j] < -12 and j - i < 40: j += 1
        rises.append(round((j - i) * hop / sr * 1000))
    print("  phrase-onset rise ms (-40 to -12 dB):", rises)
