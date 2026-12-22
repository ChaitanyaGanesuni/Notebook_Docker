"""Image -> 3D mesh (GLB) with Hunyuan3D-2mini on the CPU (shape only; texturing needs a CUDA GPU).

    /opt/venvs/hunyuan3d/bin/python hy3d_shape.py INPUT.png OUT.glb [--steps 5] [--res 192] [--model turbo|mini]
Weights: tencent/Hunyuan3D-2mini from Hugging Face (Tencent Hunyuan 3D 2.0 Community License: not licensed in the
EU, UK or South Korea; read LICENSE before any commercial use).
"""
import argparse, time, torch
from PIL import Image
from hy3dgen.rembg import BackgroundRemover
from hy3dgen.shapegen import Hunyuan3DDiTFlowMatchingPipeline
ap = argparse.ArgumentParser(); ap.add_argument("inp"); ap.add_argument("out"); ap.add_argument("--steps", type=int, default=5)
ap.add_argument("--res", type=int, default=192); ap.add_argument("--model", default="turbo"); ap.add_argument("--seed", type=int, default=1234)
a = ap.parse_args(); torch.set_num_threads(max(1, torch.get_num_threads()))
sub = {"turbo": "hunyuan3d-dit-v2-mini-turbo", "mini": "hunyuan3d-dit-v2-mini"}[a.model]
t0 = time.time()
pipe = Hunyuan3DDiTFlowMatchingPipeline.from_pretrained("tencent/Hunyuan3D-2mini", subfolder=sub, use_safetensors=True, device="cpu", dtype=torch.float32)
if a.model == "turbo":
    try: pipe.enable_flashvdm()
    except Exception as e: print("flashvdm off:", e)
pipe.to(device="cpu", dtype=torch.float32)          # flashvdm reloads the VAE in fp16; the CPU needs fp32
t1 = time.time(); img = Image.open(a.inp).convert("RGBA")
if img.getextrema()[3][0] == 255: img = BackgroundRemover()(img.convert("RGB"))
mesh = pipe(image=img, num_inference_steps=a.steps, octree_resolution=a.res, num_chunks=20000, generator=torch.manual_seed(a.seed), output_type="trimesh")[0]
mesh.export(a.out); t2 = time.time()
print(f"HY3D load {t1 - t0:.0f} s, generate {t2 - t1:.0f} s, {len(mesh.vertices)} verts, {len(mesh.faces)} faces -> {a.out}")
