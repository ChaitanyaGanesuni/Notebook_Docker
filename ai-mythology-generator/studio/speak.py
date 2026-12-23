"""Speaks lines with VoxCPM2: python speak.py job.json. Runs in its own Python environment (see scripts/install_studio_voices.py).

job.json: {"model": folder, "threads": 0, "lines": [{"text", "style", "reference", "seed", "output"}, ...]}
Loading the model takes longer than speaking a line, so one run speaks a whole video.
"""

import json
import os
import sys
import time
from pathlib import Path

import numpy as np
import soundfile
import torch
from voxcpm import VoxCPM
from voxcpm.model import voxcpm2


def fast_number_format() -> bool:
    """Processors with AMX or AVX512-BF16 are several times faster in bfloat16; VoxCPM would pick float32."""
    has = getattr(torch.backends.cpu, "get_cpu_capability", lambda: "")()
    flags = Path("/proc/cpuinfo").read_text(encoding="utf-8", errors="ignore") if os.path.exists("/proc/cpuinfo") else ""
    return "AVX512" in has and ("amx_bf16" in flags or "avx512_bf16" in flags)


def main() -> None:
    job = json.loads(Path(sys.argv[-1]).read_text(encoding="utf-8"))
    if job.get("threads"):
        torch.set_num_threads(job["threads"])
    if not torch.cuda.is_available() and fast_number_format():
        voxcpm2.pick_runtime_dtype = lambda device, dtype: "bfloat16"
    model = VoxCPM(job["model"], enable_denoiser=False, optimize=False)
    print("READY", flush=True)
    for number, line in enumerate(job["lines"]):
        started = time.monotonic()
        torch.manual_seed(line["seed"])
        np.random.seed(line["seed"] % 2**32)
        text = f"({line['style']}){line['text']}" if line.get("style") else line["text"]
        samples = model.generate(text=text, reference_wav_path=line.get("reference"), cfg_value=line.get("cfg", 2.0),
                                 inference_timesteps=line.get("steps", 10))
        soundfile.write(line["output"], samples, model.tts_model.sample_rate, subtype="PCM_16")
        print(f"LINE {number} {time.monotonic() - started:.1f}", flush=True)


main()
