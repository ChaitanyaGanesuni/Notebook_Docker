"""Photorealistic pictures (Z-Image Turbo) and moving clips (Wan 2.2 5B Turbo) without a graphics card.

    python realistic.py PHASE job.json        PHASE: picture-text, picture-draw, picture-decode,
                                                     motion-text, motion-draw, motion-decode

Runs in ComfyUI's Python environment and uses ComfyUI as a library. Every phase is a program of its own because the
text model, the drawing model and the decoder do not fit in 16 GB of memory together.

job.json: {"comfyui": folder, "cpu": true, "width", "height", "steps", "shift", "frames",
           "text_encoder", "model", "vae": file names in ComfyUI/models,
           "items": [{"text": prompt, "text_file", "latent_file", "output", "seed", "image"}, ...]}
Finished files are skipped, so a stopped run continues where it was.
"""

import json
import os
import subprocess
import sys
import time
from pathlib import Path

phase, job = sys.argv[1], json.loads(Path(sys.argv[2]).read_text(encoding="utf-8"))
sys.argv = [sys.argv[0], *(["--cpu", "--bf16-unet", "--bf16-vae", "--bf16-text-enc"] if job["cpu"] else [])]
sys.path.insert(0, job["comfyui"])
os.chdir(job["comfyui"])

import comfy.options  # noqa: E402

comfy.options.enable_args_parsing()

import comfy.model_management  # noqa: E402
import comfy.sample  # noqa: E402
import comfy.sd  # noqa: E402
import comfy.utils  # noqa: E402
import numpy as np  # noqa: E402
import torch  # noqa: E402
from PIL import Image, ImageOps  # noqa: E402

torch.set_grad_enabled(False)
WIDTH, HEIGHT, STEPS = job["width"], job["height"], job["steps"]
TEXT_TOKENS = 512  # the length Wan expects


def say(kind: str, item: dict, started: float) -> None:
    print(f"{kind} {item['output']} {time.monotonic() - started:.1f}", flush=True)


def model_file(folder: str, name: str) -> str:
    return str(Path(job["comfyui"]) / "models" / folder / name)


def use_bfloat16() -> None:
    """ComfyUI computes in float32 on a processor, which is about ten times slower where bfloat16 is built in."""
    comfy.model_management.should_use_bf16 = lambda *args, **kwargs: True
    functional = torch.nn.functional
    plain = functional.linear

    def linear(x, weight, bias=None):
        if x.dtype != torch.float32 or weight.numel() < 1_000_000:
            return plain(x, weight, bias)
        if type(weight).__name__ == "QuantizedTensor":
            weight = weight.dequantize()
        return plain(x.bfloat16(), weight.bfloat16(), None if bias is None else bias.bfloat16()).float()

    functional.linear = linear


def has_bfloat16() -> bool:
    info = Path("/proc/cpuinfo")
    flags = info.read_text(encoding="utf-8", errors="ignore") if info.exists() else ""
    return "amx_bf16" in flags or "avx512_bf16" in flags


def picture(path: str) -> torch.Tensor:
    image = ImageOps.fit(Image.open(path).convert("RGB"), (WIDTH, HEIGHT), Image.LANCZOS)
    return torch.from_numpy(np.asarray(image).copy()).float()[None] / 255


def load_vae():
    return comfy.sd.VAE(sd=comfy.utils.load_torch_file(model_file("vae", job["vae"])))


def text(items: list[dict], motion: bool) -> None:
    kind = comfy.sd.CLIPType.WAN if motion else comfy.sd.CLIPType.LUMINA2
    clip = comfy.sd.load_clip([model_file("text_encoders", job["text_encoder"])], clip_type=kind)
    for item in items:
        started, tokens = time.monotonic(), clip.tokenize(item["text"])
        if motion:  # filler tokens come out as zeros: skip the work and add the zeros afterwards
            tokens = {name: [[t for t in row if t[0] != 0] for row in rows] for name, rows in tokens.items()}
        encoded = clip.encode_from_tokens_scheduled(tokens)
        if motion:
            encoded = [[torch.nn.functional.pad(c, (0, 0, 0, TEXT_TOKENS - c.shape[1])), {k: v for k, v in extra.items() if k != "attention_mask"}]
                       for c, extra in encoded]
        torch.save(encoded, item["text_file"])
        say("TEXT", item, started)


def sample(model, item: dict, latent: torch.Tensor, mask=None) -> None:
    started = time.monotonic()
    positive = torch.load(item["text_file"], weights_only=False)
    negative = [[c * 0, dict(extra)] for c, extra in positive]
    noise = comfy.sample.prepare_noise(latent, item["seed"])

    def report(step: int, *_) -> None:
        print(f"STEP {step + 1} {STEPS} {item['output']} {time.monotonic() - started:.1f}", flush=True)

    drawn = comfy.sample.sample(model, noise, STEPS, 1.0, "euler", "simple", positive, negative, latent, noise_mask=mask,
                                seed=item["seed"], disable_pbar=True, callback=report)
    torch.save(drawn, item["latent_file"])
    say("DRAWN", item, started)


def draw_pictures(items: list[dict]) -> None:
    from comfy_extras.nodes_model_advanced import ModelSamplingAuraFlow
    model = comfy.sd.load_diffusion_model(model_file("diffusion_models", job["model"]))
    model = ModelSamplingAuraFlow().patch_aura(model, job["shift"])[0]
    for item in items:
        sample(model, item, torch.zeros(1, 16, HEIGHT // 8, WIDTH // 8))


def draw_clips(items: list[dict]) -> None:
    from comfy_extras.nodes_model_advanced import ModelSamplingSD3
    from comfy_extras.nodes_wan import Wan22ImageToVideoLatent
    vae = load_vae()
    starts = [Wan22ImageToVideoLatent.execute(vae, WIDTH, HEIGHT, item.get("frames", job["frames"]), 1, picture(item["image"])).result[0]
              for item in items]
    del vae
    options = {"dtype": torch.bfloat16} if job["cpu"] else {}
    model = comfy.sd.load_diffusion_model(model_file("diffusion_models", job["model"]), model_options=options)
    model = ModelSamplingSD3().patch(model, job["shift"])[0]
    for item, start in zip(items, starts, strict=True):
        sample(model, item, start["samples"], start["noise_mask"])


def decode(items: list[dict], motion: bool) -> None:
    vae = load_vae()
    for item in items:
        started = time.monotonic()
        frames = vae.decode(torch.load(item["latent_file"]))
        frames = (frames.reshape(-1, *frames.shape[-3:]).clamp(0, 1) * 255).round().byte().cpu().numpy()
        target = Path(item["output"])
        partial = target.with_name(f"part_{target.name}")
        if motion:
            height, width = frames.shape[1:3]
            subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{width}x{height}", "-r", "24", "-i", "-",
                            "-c:v", "libx264", "-crf", "8", "-pix_fmt", "yuv420p", str(partial)], input=frames.tobytes(), check=True)
        else:
            Image.fromarray(frames[0]).save(partial)
        partial.replace(target)
        Path(item["latent_file"]).unlink()
        say("DONE", item, started)


def main() -> None:
    if job["cpu"] and has_bfloat16():
        use_bfloat16()
    kind, step = phase.split("-")
    motion, items = kind == "motion", [i for i in job["items"] if not Path(i["output"]).exists()]
    if step == "text":
        items = [i for i in items if not Path(i["text_file"]).exists()]
    elif step == "draw":
        items = [i for i in items if not Path(i["latent_file"]).exists()]
    if not items:
        return
    if step == "text":
        text(items, motion)
    elif step == "decode":
        decode(items, motion)
    elif motion:
        draw_clips(items)
    else:
        draw_pictures(items)


main()
