"""Depth maps for 2.5D parallax: art/canva/NN.png -> art/depth/NN.png (8-bit, white = near).

Model: Depth-Anything-V2-Small (ONNX, onnx-community/depth-anything-v2-small).
Usage: python3 make_depth.py MODEL.onnx [NN ...]
"""
import sys, pathlib
import numpy as np
from PIL import Image, ImageFilter
import onnxruntime as ort

HERE = pathlib.Path(__file__).resolve().parent
SRC, DST = HERE / "art/canva", HERE / "art/depth"
DST.mkdir(parents=True, exist_ok=True)
sess = ort.InferenceSession(sys.argv[1], providers=["CPUExecutionProvider"])
inp = sess.get_inputs()[0].name
mean, std = np.array([0.485, 0.456, 0.406]), np.array([0.229, 0.224, 0.225])
names = sys.argv[2:] or sorted(p.stem for p in SRC.glob("[0-9][0-9].png"))
for n in names:
    im = Image.open(SRC / f"{n}.png").convert("RGB")
    W, H = 518, 924  # multiples of 14, ~9:16
    x = (np.asarray(im.resize((W, H), Image.BICUBIC), np.float32) / 255 - mean) / std
    d = sess.run(None, {inp: x.transpose(2, 0, 1)[None].astype(np.float32)})[0][0]
    d = (d - d.min()) / (np.ptp(d) + 1e-6)
    out = Image.fromarray((d * 255).astype(np.uint8)).resize(im.size, Image.BICUBIC)
    out = out.filter(ImageFilter.GaussianBlur(max(im.size) / 400))
    out.save(DST / f"{n}.png")
    print("depth", n, im.size)
