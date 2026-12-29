"""Stands in for studio/realistic.py and studio/speak.py: writes simple files in their place. FAKE_STUDIO=fail breaks it."""

import json
import os
import subprocess
import sys
import wave
from pathlib import Path

import numpy as np
from PIL import Image

job_file = Path(sys.argv[-1])
job = json.loads(job_file.read_text(encoding="utf-8"))
phase = sys.argv[1] if len(sys.argv) > 2 else "speak"
with Path(os.environ["FAKE_STUDIO_LOG"]).open("a", encoding="utf-8") as log:
    log.write(json.dumps({"phase": phase, **job}) + "\n")
if os.environ.get("FAKE_STUDIO") == "fail":
    print("RuntimeError: out of paint")
    sys.exit(1)
if phase == "speak":
    print("READY", flush=True)
    for number, line in enumerate(job["lines"]):
        time = np.arange(int(48000 * (0.4 + 0.06 * len(line["text"])))) / 48000
        with wave.open(line["output"], "wb") as sound:
            sound.setparams((1, 2, 48000, 0, "NONE", ""))
            sound.writeframes((np.sin(2 * np.pi * 180 * time) * 9000).astype(np.int16).tobytes())
        print(f"LINE {number} 0.1", flush=True)
for item in job.get("items", []):
    if phase.endswith("text"):
        Path(item["text_file"]).write_text("words", encoding="utf-8")
        print(f"TEXT {item['output']} 0.1", flush=True)
    elif phase.endswith("draw"):
        for step in range(job["steps"]):
            print(f"STEP {step + 1} {job['steps']} {item['output']} 0.1", flush=True)
        Path(item["latent_file"]).write_text("picture", encoding="utf-8")
        print(f"DRAWN {item['output']} 0.1", flush=True)
    elif phase == "picture-decode":
        shade = Image.linear_gradient("L").resize((job["width"], job["height"]))
        Image.merge("RGB", (shade, shade.transpose(Image.Transpose.FLIP_LEFT_RIGHT), shade)).save(item["output"])
    else:
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", f"testsrc2=s={job['width']}x{job['height']}:r=24", "-frames:v", str(item["frames"]),
                        "-preset", "ultrafast", item["output"]], check=True)
    if phase.endswith("decode"):
        Path(item["latent_file"]).unlink()
        print(f"DONE {item['output']} 0.1", flush=True)
