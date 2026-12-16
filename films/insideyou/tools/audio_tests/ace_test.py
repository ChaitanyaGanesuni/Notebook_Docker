import os, sys, time
SRC = "/tmp/claude-0/s/363911642875/scratchpad/acestep_src"
sys.path.insert(0, SRC)
from acestep.handler import AceStepHandler
from acestep.llm_inference import LLMHandler
from acestep.inference import GenerationParams, GenerationConfig, generate_music
OUT = "/tmp/claude-0/s/363911642875/scratchpad/tts/out/ace"
os.makedirs(OUT, exist_ok=True)
dit = AceStepHandler()
msg, ok = dit.initialize_service(project_root=SRC, config_path="acestep-v15-turbo", device="cpu", offload_to_cpu=False, quantization="int8_weight_only")
print("init", ok, msg[:200]); assert ok
caption = ("A short instrumental underscore for a late-night comedy explainer. Mysterious, playful lo-fi: soft muted plucked "
           "synth, warm electric piano chords, gentle brushed drums and a round sub bass, ticking clock-like percussion, "
           "slightly tense but cheeky, minor key, steady groove, no vocals, sits quietly under a narrator.")
t = time.time()
r = generate_music(dit, LLMHandler(), GenerationParams(task_type="text2music", thinking=False, caption=caption,
                   lyrics="[Instrumental]", instrumental=True, bpm=92, keyscale="D minor", timesignature="4",
                   duration=32, inference_steps=8, guidance_scale=1.0, seed=7),
                   GenerationConfig(batch_size=1, audio_format="wav"), save_dir=OUT)
print("ok", r.success, round(time.time() - t, 1), "s", [a.get("path") for a in (r.audios or [])], getattr(r, "error", ""))
