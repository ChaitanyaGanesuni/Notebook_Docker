"""Inside You voice engine (moved here from r2_proto; adds a per-phrase "voice" for a second character): Kokoro with phrase-level pacing, per-word emphasis and pitch shaping (free, local).

    VENV/bin/python prosody_voice.py PROJECT CONFIG.json

What it adds over tools/kokoro_voice.py:
  * voice blends with weights ("am_michael:0.6,am_puck:0.4") via weighted mean of the voice packs;
  * each line is a list of phrases (split at sentence ends), each with its own speed and its own pause after;
    pauses get +-25 ms jitter, so no two are identical;
  * per-word emphasis: the stressed word's phonemes are slowed (speed vector instead of a scalar) and its
    pitch is lifted a little; a question gets a terminal rise; the pitch contour can be widened (f0_expand);
  * gentle trim (keeps 30 ms before the first sound and the natural decay), voice FX, room tone;
  * writes audio/lines, narration.wav/.m4a and timing.json in toon_short's format.
"""
import json, pathlib, subprocess, sys
import numpy as np, soundfile as sf, torch
from kokoro import KPipeline

SR = 24000
proj = pathlib.Path(sys.argv[1]).resolve()
cfg = json.load(open(sys.argv[2]))
pipe = KPipeline(lang_code="a", repo_id="hexgrad/Kokoro-82M")
model = pipe.model
rng = np.random.default_rng(cfg.get("seed", 5))


def blend(spec):
    parts = [x.split(":") for x in spec.split(",")]
    ws = np.array([float(p[1]) if len(p) > 1 else 1.0 for p in parts]); ws /= ws.sum()
    return sum(w * pipe.load_single_voice(p[0]) for w, (p) in zip(ws, [q[0:1] for q in parts]))


PACK = blend(cfg["voice"])
F0_EXPAND = cfg.get("f0_expand", 1.0)
EMPH_SLOW = cfg.get("emph_slow", 1.15)      # emphasised word 15 % longer
EMPH_ST = cfg.get("emph_st", 1.2)            # and 1.2 semitones higher
Q_RISE = cfg.get("q_rise_st", 3.0)           # question: rise over the last word
EMPH_DB = cfg.get("emph_db", 1.5)            # stressed word a little louder
DECL_DB = cfg.get("decl_db", 2.0)            # each phrase starts ~1 dB up and ends ~1 dB down


def smooth(x, n):
    k = np.hanning(n * 2 + 1); k /= k.sum()
    return np.convolve(np.pad(x, n, mode="edge"), k, mode="valid")


@torch.no_grad()
def synth(text, speed=1.0, emph=(), question=None, rise=None, pack=None):
    """One phrase -> float32 audio. emph: words (lower case) to stress. question: True forces a rise."""
    _, tokens = pipe.g2p(text)
    chars, wid = [], []
    for i, t in enumerate(tokens):
        for c in t.phonemes:
            chars.append(c); wid.append(i)
        if t.whitespace:
            chars.append(" "); wid.append(-1)
    keep = [(c, w) for c, w in zip(chars, wid) if model.vocab.get(c) is not None]
    while keep and keep[-1][0] == " ": keep.pop()
    ids = [model.vocab[c] for c, _ in keep]; wid = [w for _, w in keep]
    words = [t.text.lower().strip(".,?!") for t in tokens]
    emph_ids = {i for i, w in enumerate(words) if w in emph}
    sp = np.full(len(ids) + 2, speed, np.float32)
    for k, w in enumerate(wid):
        if w in emph_ids: sp[k + 1] = speed / EMPH_SLOW
    input_ids = torch.LongTensor([[0, *ids, 0]])
    ref_s = (PACK if pack is None else pack)[len(ids) - 1]
    m = model
    L = torch.full((1,), input_ids.shape[-1], dtype=torch.long)
    text_mask = torch.gt(torch.arange(L.max()).unsqueeze(0) + 1, L.unsqueeze(1))
    bert_dur = m.bert(input_ids, attention_mask=(~text_mask).int())
    d_en = m.bert_encoder(bert_dur).transpose(-1, -2)
    s = ref_s[:, 128:]
    d = m.predictor.text_encoder(d_en, s, L, text_mask)
    x, _ = m.predictor.lstm(d)
    dur = torch.sigmoid(m.predictor.duration_proj(x)).sum(axis=-1) / torch.from_numpy(sp)
    pred = torch.round(dur).clamp(min=1).long().squeeze()
    idx = torch.repeat_interleave(torch.arange(input_ids.shape[1]), pred)
    aln = torch.zeros((input_ids.shape[1], idx.shape[0])); aln[idx, torch.arange(idx.shape[0])] = 1
    aln = aln.unsqueeze(0)
    en = d.transpose(-1, -2) @ aln
    F0, N = m.predictor.F0Ntrain(en, s)
    # ---- pitch shaping, in semitones, on voiced frames -------------------------------------------
    f = F0.squeeze().numpy().copy()
    ratio = len(f) / len(idx)
    tok_of_frame = idx.numpy()[np.minimum((np.arange(len(f)) / ratio).astype(int), len(idx) - 1)]
    w_of_frame = np.array([-1] + wid + [-1])[tok_of_frame]
    v = f > 50
    if v.sum() > 5:
        lf = np.where(v, np.log2(np.maximum(f, 1)) * 12, 0)
        mu = np.median(lf[v])
        shift = np.zeros_like(f)
        if F0_EXPAND != 1.0:
            shift += np.where(v, (lf - mu) * (F0_EXPAND - 1), 0)
        for e in emph_ids:
            shift += np.where(w_of_frame == e, EMPH_ST, 0)
        is_q = question if question is not None else text.strip().endswith("?")
        R = rise if rise is not None else (Q_RISE if is_q else 0)
        if R:
            last = max(i for i, t in enumerate(tokens) if t.text.strip("?.,!"))
            fr = np.where((w_of_frame == last) & v)[0]
            if len(fr) > 3:
                # replace the model's own (falling) contour on the last word by a level line + a rise of R st
                a, b = fr[0], fr[-1]
                start = np.median(lf[fr[:4]])
                ramp = np.zeros_like(f)
                ramp[a:b + 1] = (start - lf[a:b + 1]) + np.linspace(0, 1, b - a + 1) ** 1.3 * R
                ramp[b + 1:] = ramp[b]
                shift += np.where(v, ramp, 0)
        shift = smooth(shift, 3)
        f = np.where(v, f * 2 ** (shift / 12), f)
    F0 = torch.from_numpy(f.astype(np.float32)).unsqueeze(0)
    t_en = m.text_encoder(input_ids, L, text_mask)
    audio = m.decoder(t_en @ aln, F0, N, ref_s[:, :128]).squeeze().numpy()
    # ---- loudness shaping: +EMPH_DB on stressed words, a gentle declination across the phrase -------------
    spf = len(audio) / len(idx)                                   # samples per duration frame
    w_of_tok = np.array([-1] + wid + [-1])[idx.numpy()]
    g = np.where(np.isin(w_of_tok, list(emph_ids)), EMPH_DB, 0.0) if emph_ids else np.zeros(len(idx))
    g = g + np.linspace(DECL_DB / 2, -DECL_DB / 2, len(idx))
    g = smooth(g, 4)
    gs = np.interp(np.arange(len(audio)) / spf, np.arange(len(idx)), g)
    audio = audio * 10 ** (gs / 20)
    return audio.astype(np.float32)


FX = cfg.get("fx", "highpass=f=75,equalizer=f=3200:t=q:w=1.2:g=1.5,equalizer=f=250:t=q:w=1:g=-1.5,"
                   "acompressor=threshold=-20dB:ratio=2.5:attack=8:release=120:makeup=2,aecho=0.9:0.9:18|31:0.06|0.035")


def trim(a):
    """Cut leading/trailing silence but keep 30 ms of pre-roll and 60 ms of decay, with short fades."""
    env = np.abs(a); thr = env.max() * 10 ** (-45 / 20)
    nz = np.where(env > thr)[0]
    a = a[max(0, nz[0] - int(0.03 * SR)): min(len(a), nz[-1] + int(0.06 * SR))]
    fi, fo = int(0.008 * SR), int(0.05 * SR)
    a[:fi] *= np.linspace(0, 1, fi); a[-fo:] *= np.linspace(1, 0, fo) ** 2
    return a


s = json.load(open(proj / "script.json"))
lines = [l for t in s["takes"] for l in t["lines"]]
out_dir = proj / "audio" / "lines"; out_dir.mkdir(parents=True, exist_ok=True)
LEAD, TAIL = cfg.get("lead", 0.12), cfg.get("tail", 0.45)
segs, t, chunks = [], LEAD, [np.zeros(int(LEAD * SR), np.float32)]
phr_log = []
for l in lines:
    spec = cfg["lines"][str(l["id"])]
    parts = []
    for ph in spec["phrases"]:
        a = trim(synth(ph["text"], ph.get("speed", 1.0), set(ph.get("emph", [])), ph.get("question"), ph.get("rise"),
                       pack=blend(ph["voice"]) if ph.get("voice") else None))
        parts.append(a)
        pause = ph.get("pause", 0.0)
        if pause: parts.append(np.zeros(int((pause + rng.uniform(-0.025, 0.025)) * SR), np.float32))
        phr_log.append(dict(line=l["id"], text=ph["text"], speed=ph.get("speed", 1.0), sec=round(len(a) / SR, 2)))
    raw = np.concatenate(parts)
    rp, op = out_dir / f"raw{l['id']:02d}.wav", out_dir / f"seg{l['id']:02d}.wav"
    sf.write(rp, raw, SR)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(rp), "-af", FX, "-ar", str(SR), "-ac", "1", str(op)], check=True)
    a, _ = sf.read(op, dtype="float32")
    a = a[:len(raw)]
    d = len(a) / SR
    segs.append({"id": l["id"], "scene": "T01", "caption": l["text"], "vo": l["spoken"],
                 "start": round(t, 3), "end": round(t + d, 3), "duration": round(d, 3)})
    chunks.append(a)
    gap = spec.get("gap", 0.3) + rng.uniform(-0.02, 0.02) if l is not lines[-1] else TAIL
    chunks.append(np.zeros(int(gap * SR), np.float32))
    t += d + gap
    print(f"line {l['id']}: {d:5.2f}s gap {gap:.2f}  " + " | ".join(p["text"] for p in spec["phrases"]))
track = np.concatenate(chunks)
track += rng.normal(0, 10 ** (-62 / 20), track.shape).astype(np.float32)
wav = proj / "audio" / "narration.wav"; sf.write(wav, track, SR)
# linear (two-pass) loudness normalisation: one gain for the whole read, so phrase dynamics survive
import re
r = subprocess.run(["ffmpeg", "-hide_banner", "-i", str(wav), "-af", "loudnorm=I=-16:TP=-1.5:LRA=11:print_format=json", "-f", "null", "-"],
                   capture_output=True, text=True)
mm = json.loads(re.search(r"\{[^{}]*\"input_i\"[^{}]*\}", r.stderr, re.S).group(0))
ln = (f"loudnorm=I=-16:TP=-1.5:LRA=11:measured_I={mm['input_i']}:measured_TP={mm['input_tp']}:measured_LRA={mm['input_lra']}:"
      f"measured_thresh={mm['input_thresh']}:offset={mm['target_offset']}:linear=true")
subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(wav), "-af", ln, "-ar", "44100",
                "-c:a", "aac", "-b:a", "192k", str(proj / "audio" / "narration.m4a")], check=True)
total = round(len(track) / SR, 3)
json.dump({"total_duration": total, "lead_in": LEAD, "tail_out": TAIL, "tempo": 1.0, "voice": f"kokoro {cfg['voice']}",
           "segments": segs}, open(proj / "audio" / "timing.json", "w"), indent=1)
json.dump(phr_log, open(proj / "audio" / "phrases.json", "w"), indent=1)
print(f"narration {total}s")
