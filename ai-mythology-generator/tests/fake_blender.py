#!/usr/bin/env python3
"""Stands in for Blender: writes simple frames for the job it is given. FAKE_BLENDER picks how it misbehaves."""

import json
import os
import shutil
import sys
import time
from pathlib import Path

from PIL import Image

if "--version" in sys.argv:
    print(f"Blender {os.environ.get('FAKE_BLENDER_VERSION', '4.5.18')}")
    sys.exit()
mode = os.environ.get("FAKE_BLENDER", "")
if mode == "hang":
    time.sleep(60)
job_file = Path(sys.argv[-1])
job = json.loads(job_file.read_text(encoding="utf-8"))
if os.environ.get("FAKE_BLENDER_LOG"):
    log = Path(os.environ["FAKE_BLENDER_LOG"])
    log.mkdir(exist_ok=True)
    shutil.copy(job_file, log / f"{len(list(log.iterdir())):04d}.json")
if mode == "fail":
    print("KeyError: 'no such stage'")
    sys.exit(1)
shade = Image.linear_gradient("L").resize((job["width"], job["height"]))
for number in job.get("only") or range(job["frames"]):
    tone = shade.point(lambda v, n=number: (v + n * 3) % 256)
    Image.merge("RGB", (tone, shade, shade)).save(Path(job["folder"]) / f"{number:05d}.png")
    print(f"FRAME {number} 0.01", flush=True)
    if mode == "slow":
        time.sleep(0.05)
