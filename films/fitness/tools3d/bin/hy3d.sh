#!/usr/bin/env bash
# One image -> 3D mesh GLB (shape only on CPU, about 2.5 min). Usage: hy3d.sh IMAGE.png OUT.glb [--steps 5 --res 192 --model turbo|mini]
set -e; export HF_HOME=/opt/hf; IN="$(realpath "$1")"; OUT="$(realpath -m "$2")"; shift 2
cd /opt/3d/src/hunyuan3d-2 && /opt/venvs/hunyuan3d/bin/python /opt/tools3d/hy3d_shape.py "$IN" "$OUT" "$@"
