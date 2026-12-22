#!/usr/bin/env bash
# Images -> 3D scene (point cloud GLB, metric scale). Usage: mapanything.sh IMAGE_FOLDER OUT.glb   (Apache-2.0 weights)
set -e; export HF_HOME=/opt/hf TORCH_HOME=/opt/torchhub
/opt/venvs/mapanything/bin/python /opt/tools3d/offline_hub.py /opt/3d/src/map-anything/scripts/demo_images_only_inference.py \
  --image_folder "$(realpath "$1")" --apache --save_glb --output_path "$(realpath -m "$2")"
