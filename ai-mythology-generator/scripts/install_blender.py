"""Downloads the free, official Blender into tools/ and checks its published checksum. Nothing is installed system-wide."""

import hashlib
import platform
import sys
import tarfile
import urllib.request
import zipfile
from pathlib import Path

VERSION = "4.5.18"
BUILDS = {("Linux", "x86_64"): "linux-x64.tar.xz", ("Windows", "AMD64"): "windows-x64.zip"}
TOOLS = Path(__file__).resolve().parents[1] / "tools"


def main() -> int:
    build = BUILDS.get((platform.system(), platform.machine()))
    if build is None:
        print("Install Blender 4.5 LTS from blender.org, then set BLENDER_PATH in .env.")
        return 1
    folder = f"https://download.blender.org/release/Blender{VERSION.rsplit('.', 1)[0]}"
    name = f"blender-{VERSION}-{build}"
    target = TOOLS / name.removesuffix(".tar.xz").removesuffix(".zip")
    if target.exists():
        print(f"Already installed: {target}")
        return 0
    with urllib.request.urlopen(f"{folder}/blender-{VERSION}.sha256", timeout=60) as response:
        checksums = {file: digest for digest, file in (line.split() for line in response.read().decode().splitlines() if line.strip())}
    TOOLS.mkdir(exist_ok=True)
    archive = TOOLS / name
    print(f"Downloading {name} (about 350 MB)")
    digest = hashlib.sha256()
    with urllib.request.urlopen(f"{folder}/{name}", timeout=60) as response, archive.open("wb") as output:
        while block := response.read(1 << 20):
            digest.update(block)
            output.write(block)
    if digest.hexdigest() != checksums.get(name):
        archive.unlink()
        print("The download is damaged. Please try again.")
        return 1
    print("Unpacking")
    if build.endswith(".zip"):
        with zipfile.ZipFile(archive) as package:
            package.extractall(TOOLS)
    else:
        with tarfile.open(archive) as package:
            package.extractall(TOOLS, filter="data")
    archive.unlink()
    print(f"Ready: {target}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
