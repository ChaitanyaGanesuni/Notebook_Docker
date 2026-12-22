# 3D toolkit (set up 22 Dec 2026)

Five free tools, installed for a **CPU-only** cloud container. Everything was tested here end to end. Install with:

```
bash films/fitness/tools3d/setup_3d_tools.sh          # all five (about 8 GB, 5-10 min)
bash films/fitness/tools3d/setup_3d_tools.sh --light  # Blender + Blender MCP + Poly Haven only
```

Model weights download from Hugging Face on first use into `/opt/hf`: MapAnything about 4.6 GB, Hunyuan3D-2mini about 8 GB, UniRig about 5.5 GB. Later runs reuse them.

| Tool | What it does for us | Command | CPU time here | Licence |
|---|---|---|---|---|
| **Blender 4.5 LTS** | Proper modelling, Cycles path-traced renders, glTF/FBX import/export | `blender -b --python script.py` | 8.6 s for a 540×960 Cycles frame at 32 samples | GPL (the tool); your renders are yours |
| **Blender MCP** (`ahujasid/mcp-for-blender`) | Lets Claude drive a live Blender: read the scene, run Python, import assets | `bin/blender_mcp_start.sh`, then the `blender` server in `/.mcp.json` | instant | GPL-3 |
| **Poly Haven** | CC0 HDRIs, PBR textures, 3D models (food, furniture, props) | `python3 polyhaven.py search models --q apple` / `get models food_apple_01 --res 1k` | seconds | CC0 (no attribution needed) |
| **Hunyuan3D-2** (Tencent) | One image → a 3D mesh | `bin/hy3d.sh IN.png OUT.glb` | about 2.5 min (2mini-turbo, 5 steps) | Tencent Hunyuan 3D 2.0 Community License (see below) |
| **UniRig** (VAST) | Any mesh → skeleton + skin weights (rigged GLB) | `bin/unirig.sh MESH.glb OUT.glb` | 2-5 min | MIT |
| **MapAnything** (Meta) | A few photos/frames → a metric 3D scene (point cloud GLB) | `bin/mapanything.sh FOLDER OUT.glb` | 25 s for 3 views | Apache-2.0 (the `-apache` weights) |

All outputs are GLB, so they drop straight into the three.js pipeline (`three3d/`). Blender can also render them directly.

## What the CPU limits (and what I changed to make it run)
- **Hunyuan3D:** shape only. Texture painting needs CUDA-compiled rasterisers, so meshes come out untextured and get materials in Blender or three.js.
  - The pipeline runs in float32 (the fast decoder reloads in fp16, so `hy3d_shape.py` casts back).
  - `transformers` is pinned to 4.46.3, because newer versions renamed DINOv2's weights.
- **UniRig:** the official build needs CUDA, spconv-CUDA and flash-attention. Here it runs on:
  - CPU configs (`patches/unirig_configs`: `accelerator: cpu`, fp32, SDPA attention, `enable_flash: False`);
  - a CPU stand-in for flash-attn's `MHA` that keeps the checkpoint's weight names (`patches/shims/flash_attn`);
  - a `sitecustomize` patch that applies spconv's bias/activation in PyTorch when on the CPU.
  - The results load and deform correctly in Blender (tested on a Hunyuan3D mesh: 14 bones).
- **MapAnything:** `torch.hub` checks github.com's website, which is blocked here. `offline_hub.py` skips that check, and the DINOv2 code is pre-cloned into `/opt/torchhub`.
- **Blender MCP:** the add-on refuses `blender -b`, so `blender_mcp_start.sh` runs Blender's UI on a virtual display (Xvfb).
  - Telemetry (usage events and screenshots sent to the developer's server) is **turned off** in `/.mcp.json`.
  - Its `generate_3d`, `generate_image`, `generate_video`, `generate_gaussian_world` and `render_cloud` tools are **paid** cloud services. Per the channel rules: don't use them without asking.

## Licence notes
- **Hunyuan3D-2:** the Tencent Hunyuan 3D 2.0 Community License **does not apply in the EU, the UK or South Korea**, so it can't be used there. Elsewhere, commercial use is allowed up to a monthly-active-user limit set in the licence, under its acceptable-use rules. Read `/opt/3d/src/hunyuan3d-2/LICENSE` before monetised use.
- **Others:** MapAnything (Apache-2.0 weights), UniRig (MIT), Poly Haven (CC0) and Blender's output are free for commercial use.

## Next time, the pipeline these enable
1. **Props and organs:** Hunyuan3D from a reference image (a liver, a can, a dumbbell), then clean-up and materials in Blender, then GLB into three.js.
2. **Characters:** any Hunyuan3D or Blender character, rigged with UniRig, then posed with the existing `athlete.js` aim/IK code.
3. **Sets:** Poly Haven HDRIs, textures and furniture instead of the box-built kitchen.
4. **Hero shots:** final frames rendered with Blender Cycles where quality matters more than speed (about 9 s a frame at preview quality).
