"""What this machine can run."""

import platform
import shutil
import subprocess

import psutil
from pydantic import BaseModel


class GPU(BaseModel):
    name: str
    vram_total_mb: int
    vram_free_mb: int
    driver: str


class HardwareReport(BaseModel):
    os: str
    cpu_threads: int
    ram_total_mb: int
    ram_available_mb: int
    gpus: list[GPU]

    @property
    def gpu(self) -> GPU | None:
        return max(self.gpus, key=lambda g: g.vram_total_mb, default=None)


def _nvidia_gpus() -> list[GPU]:
    tool = shutil.which("nvidia-smi")
    if not tool:
        return []
    query = [tool, "--query-gpu=name,memory.total,memory.free,driver_version", "--format=csv,noheader,nounits"]
    try:
        output = subprocess.run(query, capture_output=True, text=True, timeout=15, check=True).stdout
    except (subprocess.SubprocessError, OSError):
        return []
    gpus = []
    for line in output.strip().splitlines():
        name, total, free, driver = (part.strip() for part in line.split(","))
        gpus.append(GPU(name=name, vram_total_mb=int(total), vram_free_mb=int(free), driver=driver))
    return gpus


def detect_hardware() -> HardwareReport:
    memory = psutil.virtual_memory()
    return HardwareReport(
        os=f"{platform.system()} {platform.release()}",
        cpu_threads=psutil.cpu_count() or 1,
        ram_total_mb=memory.total // 2**20,
        ram_available_mb=memory.available // 2**20,
        gpus=_nvidia_gpus(),
    )
