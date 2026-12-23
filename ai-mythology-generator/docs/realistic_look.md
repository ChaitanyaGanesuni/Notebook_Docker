# Realistic film look

People, temples and fire that look filmed instead of drawn. For every shot the app makes a photo-like picture with **Z-Image Turbo** and
then brings it to life with **Wan 2.2 TI2V 5B Turbo**. Both are free (Apache-2.0) and run on your own computer. Nothing is uploaded.

## What you need

- 16 GB of memory and about 40 GB of free disk space. On Windows, 32 GB of memory is safer.
- A graphics card is optional. Without one, a 42-second video with 17 shots took this long on a 4-core server:

  | Step | Time |
  | --- | --- |
  | Pictures | about 4 minutes each |
  | Motion | about 7 to 12 minutes per shot, and 6 more to turn it into a picture sequence |

  So plan about 5 hours, for example overnight. Computers without AVX-512 or AMX instructions (most laptops) take several times
  longer. `FILM_DEVICE=gpu` uses a graphics card; this has not been tested.

## Install

The app never downloads these files by itself.

1. Install [ComfyUI](https://github.com/comfyanonymous/ComfyUI). Tested with version 0.50. It does not have to be running.
2. Put these files into its `models` folder:

   | Folder | File | Size |
   | --- | --- | --- |
   | `diffusion_models` | [z_image_turbo_bf16](https://huggingface.co/Comfy-Org/z_image_turbo/resolve/main/split_files/diffusion_models/z_image_turbo_bf16.safetensors) | 12.3 GB |
   | `text_encoders` | [qwen_3_4b_fp8_mixed](https://huggingface.co/Comfy-Org/z_image_turbo/resolve/main/split_files/text_encoders/qwen_3_4b_fp8_mixed.safetensors) | 5.6 GB |
   | `vae` | [ae](https://huggingface.co/Comfy-Org/z_image_turbo/resolve/main/split_files/vae/ae.safetensors) | 0.3 GB |
   | `diffusion_models` | [Wan2_2-TI2V-5B-Turbo_fp16](https://huggingface.co/Kijai/WanVideo_comfy/resolve/main/Wan22-Turbo/Wan2_2-TI2V-5B-Turbo_fp16.safetensors) | 10.2 GB |
   | `text_encoders` | [umt5_xxl_fp8_e4m3fn_scaled](https://huggingface.co/Comfy-Org/Wan_2.2_ComfyUI_Repackaged/resolve/main/split_files/text_encoders/umt5_xxl_fp8_e4m3fn_scaled.safetensors) | 6.7 GB |
   | `vae` | [wan2.2_vae](https://huggingface.co/Comfy-Org/Wan_2.2_ComfyUI_Repackaged/resolve/main/split_files/vae/wan2.2_vae.safetensors) | 1.4 GB |

3. In `.env`, set `FILM_COMFYUI_DIR` to the ComfyUI folder. If its Python is somewhere unusual, set `FILM_PYTHON` too.
4. `python -m src.main doctor` should say "Realistic film: Ready".

## Make a video

```
python -m src.main make "Lord Shiva and Markandeya" --images film --voice studio --duration 52 --scenes 11
```

In the dashboard, choose "Realistic film" under Pictures. Make the pictures first and look at each one; "Regenerate" draws another version.
Then make the clips, because they take the longest. Every finished picture and clip is kept, also when you stop in the middle.

## Limits

- **Faces.** Each picture is drawn from words, so a character looks similar from shot to shot, not identical. Clear marks such as clothes,
  hair, beads and crown do most of the work. Only the 3D look keeps a face exactly the same.
- **Mouths** do not follow the voice. Lines are best spoken over shots where the mouth is not the centre of the picture.
- **Clips** are drawn at 480x832 and enlarged to 1080x1920.
- **Stories.** Markandeya has a script written for this look (`config/story_templates/shiva_film.yaml`). Other stories work, but their picture
  descriptions were written for the drawn look.
- **Disclosure.** YouTube asks creators to mark realistic AI video as altered or synthetic when they upload it.
