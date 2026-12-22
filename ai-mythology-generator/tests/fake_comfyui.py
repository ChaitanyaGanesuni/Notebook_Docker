"""A stand-in for ComfyUI that speaks the same HTTP API, so the client can be tested without a GPU."""

import io
import json
import threading
import uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

import numpy as np
from PIL import Image

CHECKPOINT = "v1-5-pruned-emaonly-fp16.safetensors"
WAN_FILES = {
    "UNETLoader": ("unet_name", ["wan2.1_fun_inp_1.3B_bf16.safetensors"]),
    "CLIPLoader": ("clip_name", ["umt5_xxl_fp8_e4m3fn_scaled.safetensors"]),
    "VAELoader": ("vae_name", ["wan_2.1_vae.safetensors"]),
    "CLIPVisionLoader": ("clip_name", ["clip_vision_h.safetensors"]),
}
IPADAPTER = {
    "IPAdapterUnifiedLoader": ("preset", ["STANDARD (medium strength)"]),
    "IPAdapterAdvanced": ("weight_type", ["linear"]),
    "IPAdapterModelLoader": ("ipadapter_file", ["ip-adapter_sd15.safetensors"]),
}


def png(width: int, height: int, seed: int, blank: bool = False) -> bytes:
    pixels = np.zeros((height, width, 3), np.uint8)
    if not blank:
        noise = np.random.default_rng(seed).integers(30, 255, (8, 6, 3), np.uint8)
        pixels = np.asarray(Image.fromarray(noise).resize((width, height), Image.Resampling.BICUBIC))
    buffer = io.BytesIO()
    Image.fromarray(pixels).save(buffer, "PNG")
    return buffer.getvalue()


class FakeComfyUI:
    def __init__(self):
        self.nodes = {"CheckpointLoaderSimple": ("ckpt_name", [CHECKPOINT])}
        self.vram_mb: int | None = 4096
        self.prompts: list[dict] = []
        self.uploads: list[str] = []
        self.calls: list[str] = []
        self.failures: list[str] = []  # consumed one per prompt: "oom", "error", "blank", "reject", "drop", "hang"
        self.history: dict[str, dict] = {}
        self.running: list[str] = []

    def __enter__(self):
        outer = self

        class Handler(BaseHTTPRequestHandler):
            def log_message(self, *args):
                return None

            def reply(self, data, status=200, kind="application/json"):
                body = data if isinstance(data, bytes) else json.dumps(data).encode()
                self.send_response(status)
                self.send_header("Content-Type", kind)
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)

            def do_GET(self):
                url = urlparse(self.path.removeprefix("/api"))
                query = {k: v[0] for k, v in parse_qs(url.query).items()}
                outer.calls.append(f"GET {url.path}")
                if url.path == "/system_stats":
                    self.reply({"system": {}, "devices": outer.devices()})
                elif url.path.startswith("/object_info/"):
                    name = url.path.rsplit("/", 1)[1]
                    self.reply(outer.object_info(name))
                elif url.path.startswith("/history/"):
                    prompt_id = url.path.rsplit("/", 1)[1]
                    entry = outer.history.get(prompt_id)
                    self.reply({prompt_id: entry} if entry else {})
                elif url.path == "/queue":
                    self.reply({"queue_running": [[0, p] for p in outer.running], "queue_pending": []})
                elif url.path == "/view":
                    width, height, seed, blank = (int(v) for v in query["filename"].split(".")[0].split("_"))
                    self.reply(png(width, height, seed, bool(blank)), kind="image/png")
                else:
                    self.reply({}, 404)

            def do_POST(self):
                body = self.rfile.read(int(self.headers.get("Content-Length", 0)))
                path = self.path.removeprefix("/api")
                outer.calls.append(f"POST {path}")
                if path == "/prompt":
                    status, data = outer.accept(json.loads(body)["prompt"])
                    self.reply(data, status)
                elif path == "/upload/image":
                    name = body.split(b'filename="')[1].split(b'"')[0].decode()
                    outer.uploads.append(name)
                    self.reply({"name": name, "subfolder": "", "type": "input"})
                elif path == "/interrupt":
                    outer.running.clear()
                    self.reply({})
                else:
                    self.reply({})

        self.server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self.url = f"http://127.0.0.1:{self.server.server_port}"
        threading.Thread(target=self.server.serve_forever, kwargs={"poll_interval": 0.02}, daemon=True).start()
        return self

    def __exit__(self, *exc):
        self.server.shutdown()
        self.server.server_close()

    def devices(self) -> list[dict]:
        if self.vram_mb is None:
            return [{"name": "cpu", "type": "cpu", "vram_total": 0, "vram_free": 0}]
        return [{"name": "cuda:0 NVIDIA GeForce GTX 1650", "type": "cuda", "vram_total": self.vram_mb * 2**20,
                 "vram_free": self.vram_mb * 2**20}]

    def object_info(self, name: str) -> dict:
        if name not in self.nodes:
            return {}
        field, options = self.nodes[name]
        return {name: {"input": {"required": {field: [options]}}}}

    def accept(self, workflow: dict) -> tuple[int, dict]:
        failure = self.failures.pop(0) if self.failures else ""
        if failure == "drop":
            return 503, {}
        if failure == "reject":
            return 400, {"error": {"message": "Prompt outputs failed validation"}, "node_errors": {
                "sampler": {"class_type": "KSampler", "errors": [{"message": "Value not in list", "details": "sampler_name"}]}}}
        self.prompts.append(workflow)
        prompt_id = uuid.uuid4().hex
        if failure == "hang":
            self.running.append(prompt_id)
        elif failure in ("oom", "error"):
            kind, text = (("torch.OutOfMemoryError", "Allocation on device") if failure == "oom" else ("RuntimeError", "bad tensor"))
            self.history[prompt_id] = {"outputs": {}, "status": {"status_str": "error", "completed": False, "messages": [
                ["execution_error", {"node_type": "KSampler", "exception_type": kind, "exception_message": text}]]}}
        else:
            size = next(n["inputs"] for n in workflow.values() if "width" in n["inputs"])
            seed = workflow["sampler"]["inputs"]["seed"]
            count = size.get("length", 1)
            images = [{"filename": f"{size['width']}_{size['height']}_{seed + i}_{int(failure == 'blank')}.png",
                       "subfolder": "", "type": "output"} for i in range(count)]
            self.history[prompt_id] = {"outputs": {"save": {"images": images}},
                                       "status": {"status_str": "success", "completed": True, "messages": []}}
        return 200, {"prompt_id": prompt_id, "number": 1, "node_errors": {}}
