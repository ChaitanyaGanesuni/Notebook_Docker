"""A small client for ComfyUI's HTTP API."""

import json
import logging
import time
import uuid
from collections.abc import Callable
from pathlib import Path

import requests

from src.errors import ProviderUnavailableError, TransientError
from src.hardware import GPU

logger = logging.getLogger(__name__)


class ComfyUIError(ProviderUnavailableError):
    """ComfyUI rejected or failed a workflow for a reason a retry will not fix."""


class ComfyUIOutOfMemoryError(TransientError):
    """The GPU ran out of memory. Worth another try once ComfyUI has unloaded its models."""


class ComfyUIClient:
    def __init__(self, url: str, poll_seconds: float = 1.5):
        self.url = url.rstrip("/")
        self.poll_seconds = poll_seconds
        self.client_id = uuid.uuid4().hex
        self.session = requests.Session()

    def _request(self, method: str, path: str, timeout: float = 30, **kwargs) -> requests.Response:
        try:
            response = self.session.request(method, f"{self.url}/api{path}", timeout=timeout, **kwargs)
        except requests.RequestException as exc:
            raise TransientError(f"ComfyUI at {self.url} did not answer.") from exc
        if response.status_code >= 500:
            raise TransientError(f"ComfyUI returned an error ({response.status_code}).")
        return response

    def system_stats(self) -> dict:
        try:
            response = self._request("GET", "/system_stats", timeout=5)
            response.raise_for_status()
            return response.json()
        except (TransientError, requests.RequestException, ValueError) as exc:
            raise ProviderUnavailableError(
                f"ComfyUI is not running at {self.url}. Start it, or set COMFYUI_URL in .env.") from exc

    def gpu(self) -> GPU | None:
        """The graphics card ComfyUI itself is using, or None when it runs on the CPU."""
        devices = [d for d in self.system_stats().get("devices", []) if d.get("type") == "cuda"]
        if not devices:
            return None
        d = max(devices, key=lambda d: d["vram_total"])
        return GPU(name=d["name"], vram_total_mb=d["vram_total"] // 2**20, vram_free_mb=d["vram_free"] // 2**20, driver="ComfyUI")

    def node_info(self, name: str) -> dict | None:
        """Input definitions of a node type, or None when it is not installed."""
        return self._request("GET", f"/object_info/{name}").json().get(name)

    def choices(self, node: str, field: str) -> list[str]:
        """The files or options ComfyUI offers for a node input, such as its checkpoints."""
        info = self.node_info(node)
        if info is None:
            return []
        inputs = {**info["input"].get("required", {}), **info["input"].get("optional", {})}
        spec = inputs.get(field, [[]])
        if isinstance(spec[0], list):
            return spec[0]
        return spec[1].get("options", []) if len(spec) > 1 else []  # newer nodes: ["COMBO", {"options": [...]}]

    def upload_image(self, path: Path, name: str) -> str:
        with path.open("rb") as handle:
            response = self._request("POST", "/upload/image", files={"image": (name, handle, "image/png")},
                                     data={"overwrite": "true"})
        if response.status_code != 200:
            raise ComfyUIError(f"ComfyUI refused the image {name}: {response.text[:200]}")
        data = response.json()
        return f"{data['subfolder']}/{data['name']}" if data.get("subfolder") else data["name"]

    def submit(self, workflow: dict) -> str:
        response = self._request("POST", "/prompt", json={"prompt": workflow, "client_id": self.client_id})
        if response.status_code != 200:
            raise ComfyUIError(f"ComfyUI rejected the workflow: {self._explain(response)}")
        return response.json()["prompt_id"]

    @staticmethod
    def _explain(response: requests.Response) -> str:
        try:
            data = response.json()
        except ValueError:
            return response.text[:300]
        problems = [f"{node.get('class_type')}: {e.get('message')} ({e.get('details')})"
                    for node in (data.get("node_errors") or {}).values() for e in node.get("errors", [])]
        error = data.get("error")
        summary = error.get("message", "") if isinstance(error, dict) else str(error or "")
        return "; ".join(problems[:4]) or summary or json.dumps(data)[:300]

    def wait(self, prompt_id: str, timeout: float, on_poll: Callable[[], None] = lambda: None) -> dict:
        """Poll until the workflow finishes; returns its outputs. Interrupts ComfyUI on timeout or cancel."""
        deadline = time.monotonic() + timeout
        failures = 0
        try:
            while True:
                on_poll()
                try:
                    entry = self._request("GET", f"/history/{prompt_id}").json().get(prompt_id)
                    failures = 0
                except TransientError:
                    failures += 1  # a busy server can miss a poll; a dead one misses several
                    if failures >= 5:
                        raise
                    entry = None
                if entry:
                    status = entry.get("status", {})
                    if status.get("status_str") == "error":
                        self._raise_execution_error(status)
                    if status.get("completed", True):
                        return entry["outputs"]
                if time.monotonic() > deadline:
                    raise ComfyUIError(f"ComfyUI did not finish within {timeout:.0f} s.")
                time.sleep(self.poll_seconds)
        except BaseException:
            self.stop(prompt_id)
            raise

    @staticmethod
    def _raise_execution_error(status: dict) -> None:
        details = next((data for kind, data in status.get("messages", []) if kind == "execution_error"), {})
        message = f"{details.get('node_type', 'ComfyUI')}: {str(details.get('exception_message', 'unknown error')).strip()[:300]}"
        if "OutOfMemory" in str(details.get("exception_type", "")) or "out of memory" in message.lower():
            raise ComfyUIOutOfMemoryError(
                f"The graphics card ran out of memory. Start ComfyUI with --lowvram or lower the resolution. ({message})")
        raise ComfyUIError(f"ComfyUI failed. {message}")

    def stop(self, prompt_id: str) -> None:
        """Remove a workflow from the queue, or interrupt it when it is the one running."""
        try:
            self._request("POST", "/queue", json={"delete": [prompt_id]}, timeout=5)
            running = self._request("GET", "/queue", timeout=5).json().get("queue_running", [])
            if any(prompt_id in item for item in running):
                self._request("POST", "/interrupt", json={"prompt_id": prompt_id}, timeout=5)
        except (TransientError, ValueError):
            logger.warning("Could not stop ComfyUI job %s", prompt_id)

    def download(self, image: dict, path: Path) -> None:
        params = {"filename": image["filename"], "subfolder": image.get("subfolder", ""), "type": image.get("type", "output")}
        response = self._request("GET", "/view", params=params, timeout=120)
        if response.status_code != 200 or not response.content:
            raise TransientError(f"ComfyUI did not return {image['filename']}.")
        path.write_bytes(response.content)

    def free_memory(self) -> None:
        self._request("POST", "/free", json={"unload_models": True, "free_memory": True})


def load_workflow(path: Path, values: dict) -> dict:
    """Read an API-format workflow and replace every "%name%" string with its value (keeping the value's type)."""
    def fill(node):
        if isinstance(node, dict):
            return {k: fill(v) for k, v in node.items()}
        if isinstance(node, list):
            return [fill(v) for v in node]
        if isinstance(node, str) and node.startswith("%") and node.endswith("%"):
            return values[node.strip("%")]
        return node

    workflow = json.loads(path.read_text(encoding="utf-8"))
    return fill({key: node for key, node in workflow.items() if not key.startswith("_")})


def output_images(outputs: dict, node_id: str) -> list[dict]:
    images = outputs.get(node_id, {}).get("images", [])
    if not images:
        raise TransientError("ComfyUI finished without producing an image.")
    return images
