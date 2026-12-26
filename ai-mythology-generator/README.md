# AI Mythology Video Generator

Type a topic, approve the story, and get a narrated vertical short: 1080x1920, 30 FPS, H.264 and AAC, with Hindi or English speech,
music, sound effects, subtitles, a YouTube title, description, hashtags and a thumbnail. Everything runs on your own computer with free
tools.

**What to expect.** There are three looks, and a way to use clips made elsewhere:

- **Realistic film.** People, temples and fire look filmed and really move, and every character has an acted voice. Works without a
  graphics card, but needs 16 GB of memory, about 40 GB of model files and about 5 hours for 52 seconds of video.
  See [docs/realistic_look.md](docs/realistic_look.md) and [docs/studio_voices.md](docs/studio_voices.md).
- **3D animation**, rendered by the free program Blender: Markandeya and Yama, and Nandanar and the stone Nandi. About half an hour for 30
  seconds of video on a 4-core computer.
- **Drawn placeholders** for the other stories, labelled as such by the app. You can also upload your own picture for any shot, or use AI
  pictures if you have an NVIDIA graphics card.
- **Your own clips** from Canva, Kling or a phone, cut into a finished short with camera moves, acted voices, music, real sounds and captions.
  See [docs/own_clips.md](docs/own_clips.md).

## Install

You need Python 3.12 and FFmpeg.

**Windows 11** (PowerShell)

```powershell
winget install Python.Python.3.12 Gyan.FFmpeg Git.Git
git clone https://github.com/ChaitanyaGanesuni/Notebook_Docker.git
cd Notebook_Docker\ai-mythology-generator
py -3.12 -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

Open a new PowerShell window after `winget` so that FFmpeg is found.

**Ubuntu 24.04**

```bash
sudo apt install ffmpeg python3-venv
git clone https://github.com/ChaitanyaGanesuni/Notebook_Docker.git
cd Notebook_Docker/ai-mythology-generator
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
```

Then add Blender and a voice, and check the result:

```
python scripts/install_blender.py
python -m src.main voices
python -m src.main voices --install hi_IN-rohan-medium
python -m src.main doctor
```

`install_blender.py` downloads the official Blender 4.5 (about 350 MB) into `tools/`. If you already have Blender 4.2 to 4.5, skip it; the
app finds it, or you can set `BLENDER_PATH` in `.env`. On an Ubuntu server without a desktop, Blender also needs
`sudo apt install libxi6 libxxf86vm1 libxfixes3 libxrender1 libgl1 libegl1 libxkbcommon0 libsm6`.

`voices` shows the licence of each voice. Two of the three Hindi voices are for non-commercial use only, which rules out monetised
YouTube videos.

## Make your first video

```
python -m src.main dashboard
```

1. **Create Video**: enter a topic, choose 30 seconds and 6 scenes, press Generate Story.
2. **Story Editor**: read it, change any line, press Approve Story.
3. Press **Start Production**. You can close the page; production continues.
4. **Video Editor**: watch it, press Export MP4, copy the YouTube text.

To use the dashboard from a phone on the same Wi-Fi, start it with `--lan` and open `http://<computer's address>:8501`. The dashboard
has no password, so do this only on a network you trust.

The same without the dashboard:

```
python -m src.main make "Lord Shiva and the Power of Devotion" --language hi --duration 30 --scenes 6 --approve
```

If something stops, fix the reason it shows and run it again. Finished pictures, clips and audio are kept.

## 3D animation

`blender/` builds everything in code: the characters with their skeletons, faces and clothes, two temples with their lamps, and 43 staged
shots. Blender runs in the background; you never have to open it.

- **Pictures** "3D scenes" shows one frame of every shot, so you can check the video in about three minutes.
- **Animation mode** "3D animation" renders the movement. Mouths follow the recorded voice.
- In the Scene Manager you can choose another 3D scene for any shot.
- On a computer with a graphics card, set `BLENDER_DEVICE=gpu` in `.env`. You can then raise `width`, `height`, `fps` and `samples`
  under `blender:` in `config/settings.yaml`. This has not been tested on a graphics card yet.

A shot always looks the same when it is rendered again, because it is a scene and not a guess by an AI model. That is also why the
characters stay identical in every shot.

Other 3D tools, and why the app does not use them: Hunyuan3D and UniRig create and rig models but need a graphics card with more than
4 GB of memory; MapAnything rebuilds real places from photos; Blender MCP lets Claude operate a Blender window on your own computer, which
is useful if you want to design new characters or temples by hand. [Poly Haven](https://polyhaven.com) has free (CC0) props and textures
for that.

## AI pictures with an NVIDIA graphics card

AI pictures come from [ComfyUI](https://github.com/comfyanonymous/ComfyUI), a separate free program.

1. Install ComfyUI and start it. With 4 GB of video memory, add `--lowvram`.
2. Copy `.env.example` to `.env` and choose a model with `COMFYUI_MODEL`: `sd15` for 4 GB of video memory, `sdxl_lightning` for 8 GB, or
   `z_image` for 16 GB.
3. Put that model's files, named in `config/settings.yaml`, into ComfyUI's `models` folders. The app never downloads models by itself.
4. Run `python -m src.main doctor`. "AI images (ComfyUI)" should say Ready.
5. In the dashboard, choose "AI images".

In tests without a graphics card, SD 1.5 missed the look, and SDXL-Lightning gave beautiful light but ignored details such as the shape of
the Shivling. Z-Image follows descriptions best according to its makers; its workflow is included but has not been run here.

**Animation.** With AI pictures, the camera moves over each picture and people stay still. Wan 2.1 can move the people, but 4 GB of video memory
is at the edge of what it needs. It stays off until you set `ENABLE_WAN_ANIMATION=true`, install its models and pass
`python -m src.main wan-test`. If it fails during a video, FFmpeg takes over and the video says so.

## Limits

- **Stories.** The built-in writer picks the closest of its hand-written stories and fits it to the length. It is not a language model and
  does not invent stories. For free topics, run [Ollama](https://ollama.com) and set `LOCAL_LLM_URL` and `LOCAL_LLM_MODEL` in `.env`.
- **3D.** There are models of Markandeya, Yama, Shiva, Nandanar and a stone Nandi, and two temples. Other characters and places have to be built first.
- **Characters in AI pictures.** Text prompts alone do not keep a face identical. In 3D it is always the same model.
- **Voices.** With Piper, one voice reads everything, and characters sound different because the app changes its pitch and echo. The acted
  voices (VoxCPM2) are different for every character, but need a separate installation.
- **Music.** The built-in film score builds tension, breaks open at the climax of the story and ends calmly. It was composed for this app with
  the ACE-Step 1.5 model (MIT licence) and is free to use, but every video gets the same one. If you add your own track, you state its licence and the app
  puts it in the video description.
- **YouTube.** Videos are not uploaded for you. YouTube asks creators to disclose realistic AI content.

## Free services

Nothing here needs a paid service. GitHub Actions runs the tests, and is free for public repositories. The "Make a mythology video"
workflow can also produce a video on GitHub's computers, from a phone: Actions, Make a mythology video, Run workflow. The button appears
once the workflow file is on the default branch. Videos are kept
for 7 days.

## For developers

```
pip install -r requirements-dev.txt
python -m pytest -q
ruff check .
python scripts/validate_project.py
```

`CLAUDE.md` explains the structure and how to add stories.

## Licences

The body mesh in `blender/human_base_mesh.blend` comes from Blender Studio's Human Base Meshes and is CC0, so videos made with it may be
monetised. Blender itself is GPL; that does not affect the videos. The sounds in `assets/sound_library/` are
mixed from CC0 recordings, listed in its `library.json`, and the voice samples in `assets/voices/` were invented by VoxCPM2 (Apache-2.0).
The bundled Mukta font is under the SIL Open Font License (`assets/fonts/OFL.txt`). Piper is GPL-3.0. Voices and AI models have their own
licences; check them before you monetise a video.
