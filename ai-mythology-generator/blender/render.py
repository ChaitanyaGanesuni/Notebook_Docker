"""Renders one shot: blender -b --python render.py -- job.json. Runs inside Blender."""

import json
import sys
import time
from pathlib import Path

import bpy

sys.path.insert(0, str(Path(__file__).resolve().parent))
import stages_nandi  # noqa: F401  (adds its stages)
from stages import PLACES, STAGES, Set


def prepare(job):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    render, cycles = scene.render, scene.cycles
    render.engine = "CYCLES"
    render.resolution_x, render.resolution_y = job["width"], job["height"]
    render.image_settings.file_format = job.get("format", "PNG")
    render.image_settings.compression = 15
    render.use_persistent_data = True
    if job.get("threads"):
        render.threads_mode, render.threads = "FIXED", job["threads"]
    cycles.device = "CPU"
    if job.get("gpu"):
        use_gpu(cycles)
    cycles.samples = job.get("samples", 6)
    cycles.use_adaptive_sampling = False
    cycles.use_denoising = True
    cycles.denoiser = "OPENIMAGEDENOISE"
    cycles.denoising_prefilter, cycles.denoising_quality = "NONE", "FAST"
    cycles.max_bounces, cycles.diffuse_bounces, cycles.glossy_bounces = 1, 1, 1
    cycles.transmission_bounces = cycles.volume_bounces = 0
    cycles.transparent_max_bounces = 12  # clouds of dust overlap; too few would turn them black
    cycles.caustics_reflective = cycles.caustics_refractive = False
    cycles.sample_clamp_indirect = 3.0
    cycles.use_light_tree = False  # few lamps: sampling them evenly is faster
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.look = "None"
    scene.view_settings.exposure = job.get("exposure", 0.0)
    return scene


def use_gpu(cycles):
    preferences = bpy.context.preferences.addons["cycles"].preferences
    for kind in ("OPTIX", "CUDA", "HIP", "METAL", "ONEAPI"):
        try:
            preferences.compute_device_type = kind
            preferences.get_devices()
        except TypeError:
            continue
        devices = [d for d in preferences.devices if d.type == kind]
        if devices:
            for device in preferences.devices:
                device.use = device.type == kind
            cycles.device = "GPU"
            return


def main():
    job = json.loads(Path(sys.argv[-1]).read_text(encoding="utf-8"))
    scene = prepare(job)
    started = time.monotonic()
    place = {"build": PLACES[job["stage"]]} if job["stage"] in PLACES else {}
    play = STAGES[job["stage"]](Set(job["base_mesh"], job.get("mouth"), job.get("mouth_fps", 30), job.get("who"), **place))
    print(f"READY {time.monotonic() - started:.1f}", flush=True)
    frames, fps = job["frames"], job["fps"]
    todo = job.get("only") or range(job.get("part", 0), frames, job.get("parts", 1))  # several copies can share one shot
    for number in todo:
        started = time.monotonic()
        play(number / fps, number / max(1, frames - 1))
        scene.render.filepath = str(Path(job["folder"]) / f"{number:05d}")
        bpy.ops.render.render(write_still=True)
        print(f"FRAME {number} {time.monotonic() - started:.2f}", flush=True)


main()
