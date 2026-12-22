#!/usr/bin/env bash
# Mesh -> rigged GLB (skeleton + skin weights) on CPU, about 2-4 min. Usage: unirig.sh MESH.glb OUT_rigged.glb
set -e; export HF_HOME=/opt/hf PYTHONPATH=/opt/tools3d/shims PYOPENGL_PLATFORM=osmesa
IN="$(realpath "$1")"; OUT="$(realpath -m "$2")"; W=$(mktemp -d); cd /opt/3d/src/unirig; . /opt/venvs/unirig/bin/activate
bash launch/inference/generate_skeleton.sh --input "$IN" --output "$W/skel.fbx" --skeleton_task configs/task/cpu_skeleton.yaml
bash launch/inference/generate_skin.sh --input "$W/skel.fbx" --output "$W/skin.fbx" --skin_task configs/task/cpu_skin.yaml
bash launch/inference/merge.sh --source "$W/skin.fbx" --target "$IN" --output "$OUT"
echo "rigged -> $OUT"
