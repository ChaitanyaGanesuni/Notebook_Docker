#!/usr/bin/env bash
# Installs the 3D toolkit on a CPU-only Linux box (tested on this cloud container, 22 Dec 2026). Idempotent: re-running skips
# what is already there. Model weights are NOT downloaded here; each tool fetches them from Hugging Face on first use (/opt/hf).
#   bash films/fitness/tools3d/setup_3d_tools.sh            # everything (about 8 GB of venvs, 5-10 min)
#   bash films/fitness/tools3d/setup_3d_tools.sh --light    # Blender + Blender MCP + Poly Haven only (about 1 GB)
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"; LIGHT=0; [ "${1:-}" = "--light" ] && LIGHT=1
SRC=/opt/3d/src; VENV=/opt/venvs; mkdir -p "$SRC" "$VENV" /opt/tools3d /opt/hf /opt/torchhub/hub
export PATH="$HOME/.local/bin:$PATH"
command -v uv >/dev/null || curl -LsSf https://astral.sh/uv/install.sh | sh
log() { echo "[3d-setup] $*"; }

# ---- system libraries: a virtual display for Blender's UI (the MCP add-on refuses background mode) + software OpenGL ----
apt-get update -qq && apt-get install -y -qq xvfb xauth libxi6 libxkbcommon0 libxrender1 libsm6 libgl1 libegl1 libgles2 \
  libosmesa6 libopengl0 libglu1-mesa >/dev/null

# ---- Blender 4.5 LTS (checksum-verified) ----
BV=4.5.18
if [ ! -x /opt/blender-$BV-linux-x64/blender ]; then
  log "Blender $BV"; T=$(mktemp -d); curl -sSfL -o "$T/b.tar.xz" https://download.blender.org/release/Blender4.5/blender-$BV-linux-x64.tar.xz
  curl -sSfL https://download.blender.org/release/Blender4.5/blender-$BV.sha256 | grep linux-x64.tar.xz | awk -v f="$T/b.tar.xz" '{print $1"  "f}' | sha256sum -c -
  tar -xf "$T/b.tar.xz" -C /opt && rm -rf "$T"
fi
ln -sf /opt/blender-$BV-linux-x64/blender /usr/local/bin/blender

# ---- source checkouts at the commits that were tested ----
clone() { # repo dir commit
  [ -d "$SRC/$2/.git" ] && return 0; log "clone $1"
  GIT_LFS_SKIP_SMUDGE=1 git clone -q https://github.com/$1 "$SRC/$2" && git -C "$SRC/$2" checkout -q "$3"
}
clone ahujasid/mcp-for-blender mcp-for-blender ed60f22a78d1a30e57178622092dcb6bda0fa9e6

# ---- Blender MCP: the add-on (auto-starts its socket server on port 9876) + the MCP server (uvx) ----
mkdir -p "$HOME/.config/blender/4.5/scripts/addons"
cp "$SRC/mcp-for-blender/addon.py" "$HOME/.config/blender/4.5/scripts/addons/mcp_for_blender.py"
blender -b --python "$HERE/bin/enable_mcp_addon.py" >/dev/null 2>&1 || true
uvx mcp-for-blender --help >/dev/null 2>&1 || true          # caches the server package
cp "$HERE"/bin/*.py /opt/tools3d/
[ $LIGHT = 1 ] && { log "light install done"; exit 0; }

clone facebookresearch/map-anything map-anything b9e220cd778b8559e8a868a553bc6890e684ae94
clone Tencent-Hunyuan/Hunyuan3D-2 hunyuan3d-2 f8db63096c8282cb27354314d896feba5ba6ff8a
clone VAST-AI-Research/UniRig unirig 6793c6640ff01c8fb389f3993434124bb43d2933
[ -d /opt/torchhub/hub/facebookresearch_dinov2_main/.git ] || \
  GIT_LFS_SKIP_SMUDGE=1 git clone -q https://github.com/facebookresearch/dinov2 /opt/torchhub/hub/facebookresearch_dinov2_main

# ---- MapAnything (images -> metric 3D scene), CPU torch ----
if [ ! -x $VENV/mapanything/bin/python ]; then
  log "venv mapanything"; uv venv -q -p 3.11 $VENV/mapanything
  uv pip install -q -p $VENV/mapanything torch torchvision --index-url https://download.pytorch.org/whl/cpu
  uv pip install -q -p $VENV/mapanything -e "$SRC/map-anything"
fi

# ---- Hunyuan3D-2 (image -> 3D mesh; shape only on CPU: texturing needs CUDA) ----
if [ ! -x $VENV/hunyuan3d/bin/python ]; then
  log "venv hunyuan3d"; uv venv -q -p 3.11 $VENV/hunyuan3d
  uv pip install -q -p $VENV/hunyuan3d torch torchvision --index-url https://download.pytorch.org/whl/cpu
  uv pip install -q -p $VENV/hunyuan3d "transformers==4.46.3" "diffusers==0.31.0" einops opencv-python-headless numpy omegaconf \
    tqdm trimesh pymeshlab pygltflib xatlas accelerate rembg onnxruntime safetensors huggingface_hub scikit-image
  uv pip install -q -p $VENV/hunyuan3d --no-deps -e "$SRC/hunyuan3d-2"
fi

# ---- UniRig (mesh -> skeleton + skin weights), CPU build: spconv CPU, torch_scatter/cluster CPU wheels, no flash-attn ----
if [ ! -x $VENV/unirig/bin/python ]; then
  log "venv unirig"; uv venv -q -p 3.11 $VENV/unirig
  uv pip install -q -p $VENV/unirig "torch==2.5.1" "torchvision==0.20.1" --index-url https://download.pytorch.org/whl/cpu
  uv pip install -q -p $VENV/unirig torch_scatter torch_cluster -f https://data.pyg.org/whl/torch-2.5.1+cpu.html
  uv pip install -q -p $VENV/unirig "spconv==2.3.8" "transformers==4.51.3" python-box einops omegaconf pytorch_lightning \
    "lightning==2.6.6" addict timm fast-simplification "bpy==4.2.0" trimesh huggingface_hub scipy pyrender "open3d==0.20.0"
fi
cp "$HERE"/patches/unirig_configs/task/*.yaml "$SRC/unirig/configs/task/"
cp "$HERE"/patches/unirig_configs/model/*.yaml "$SRC/unirig/configs/model/"
rm -rf /opt/tools3d/shims && cp -r "$HERE/patches/shims" /opt/tools3d/shims
log "done. See films/fitness/tools3d/README.md"
