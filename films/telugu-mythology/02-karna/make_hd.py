"""Sharper pictures: art/canva/NN.png -> art/canva_hd/NN.png with Real-ESRGAN general x4v3 (ONNX, julienkay/Real-ESRGAN-onnx),
then down to 1620 px wide (enough for the 1440-wide design space with overscan and punch-ins).
Usage: python3 make_hd.py MODEL.onnx [NN ...]
"""
import sys, pathlib
import numpy as np
from PIL import Image
import onnxruntime as ort

HERE = pathlib.Path(__file__).resolve().parent
SRC, DST = HERE / "art/canva", HERE / "art/canva_hd"
DST.mkdir(parents=True, exist_ok=True)
sess = ort.InferenceSession(sys.argv[1], providers=["CPUExecutionProvider"])
TILE, PAD, S, OUT_W = 256, 16, 4, 1620


def upscale(a):
    h, w, _ = a.shape
    out = np.zeros((h * S, w * S, 3), np.float32)
    x = a.astype(np.float32).transpose(2, 0, 1) / 255
    for y0 in range(0, h, TILE):
        for x0 in range(0, w, TILE):
            ya, xa = max(0, y0 - PAD), max(0, x0 - PAD)
            yb, xb = min(h, y0 + TILE + PAD), min(w, x0 + TILE + PAD)
            r = sess.run(None, {"input": x[None, :, ya:yb, xa:xb]})[0][0]
            ty, tx = (y0 - ya) * S, (x0 - xa) * S
            hh, ww = (min(h, y0 + TILE) - y0) * S, (min(w, x0 + TILE) - x0) * S
            out[y0 * S:y0 * S + hh, x0 * S:x0 * S + ww] = r[:, ty:ty + hh, tx:tx + ww].transpose(1, 2, 0)
    return (np.clip(out, 0, 1) * 255).round().astype(np.uint8)


names = sys.argv[2:] or sorted(p.stem for p in SRC.glob("[0-9][0-9].png"))
for n in names:
    im = Image.open(SRC / f"{n}.png").convert("RGB")
    if im.width >= OUT_W:                       # already big enough (e.g. scene 6): just resize
        big = im
    else:
        big = Image.fromarray(upscale(np.asarray(im)))
    big = big.resize((OUT_W, round(big.height * OUT_W / big.width)), Image.LANCZOS)
    big.save(DST / f"{n}.png")
    print("hd", n, im.size, "->", big.size, flush=True)
