"""Default animation: smooth camera moves over a still image, on the CPU."""

from PIL import Image

from providers.base import AnimationProvider, AnimationRequest, AnimationResult
from src.ffmpeg_utils import require_tool, run_ffmpeg
from src.models import Scene

# (zoom, centre x, centre y) at the start and end; the centre is 0..1 within the room the zoom leaves.
CAMERA_MOVES: dict[str, tuple[tuple[float, float, float], tuple[float, float, float]]] = {
    "zoom_in": ((1.00, 0.5, 0.5), (1.15, 0.5, 0.40)),
    "zoom_out": ((1.17, 0.5, 0.42), (1.02, 0.5, 0.5)),
    "pan_left": ((1.14, 1.0, 0.45), (1.14, 0.0, 0.45)),
    "pan_right": ((1.14, 0.0, 0.45), (1.14, 1.0, 0.45)),
    "tilt_up": ((1.14, 0.5, 1.0), (1.14, 0.5, 0.0)),
    "tilt_down": ((1.14, 0.5, 0.0), (1.14, 0.5, 1.0)),
    "drift": ((1.07, 0.2, 0.7), (1.11, 0.8, 0.3)),
}


FULL_MOVE_SECONDS = 5.0


def camera_filter(movement: str, frames: int, seconds: float = FULL_MOVE_SECONDS) -> str:
    """A sub-pixel camera move. Short shots cover less of the path, so quick cuts do not rush the camera.

    `perspective` samples the source at fractional positions. The usual `zoompan` rounds to whole pixels,
    which makes slow moves visibly shake.
    """
    start, end = CAMERA_MOVES[movement]
    share = min(1.0, max(0.35, seconds / FULL_MOVE_SECONDS))
    middle = [(a + b) / 2 for a, b in zip(start, end, strict=True)]
    start, end = (tuple(m + (v - m) * share for m, v in zip(middle, point, strict=True)) for point in (start, end))
    progress = f"(on/{max(1, frames - 1)})"
    eased = f"(0.5*{progress}+0.25*(1-cos(PI*{progress})))"
    zoom, cx, cy = (f"({a}+({b - a:.5f})*{eased})" for a, b in zip(start, end, strict=True))
    left, top = f"(W-W/{zoom})*{cx}", f"(H-H/{zoom})*{cy}"
    right, bottom = f"({left}+W/{zoom})", f"({top}+H/{zoom})"
    corners = {"x0": left, "y0": top, "x1": right, "y1": top, "x2": left, "y2": bottom, "x3": right, "y3": bottom}
    options = ":".join(f"{name}='{value}'" for name, value in corners.items())
    return f"perspective={options}:interpolation=cubic:sense=source:eval=frame"


class FFmpegAnimationProvider(AnimationProvider):
    name = "ffmpeg"

    def check_available(self) -> None:
        require_tool("ffmpeg")

    def settings_key(self) -> dict:
        return {"moves_version": 2}

    def shot_key(self, shot: Scene, picture: tuple, mouth: list[float]) -> tuple:
        return (*picture, shot.camera_movement)

    def animate(self, request: AnimationRequest) -> AnimationResult:
        with Image.open(request.image_path) as image:
            upscale = max(request.width / image.width, request.height / image.height)
        size = f"{request.width}:{request.height}"
        filters = [f"scale={size}:force_original_aspect_ratio=increase:flags=lanczos", f"crop={size}"]
        if upscale > 1.3:  # small AI renders: restore some edge contrast after enlarging
            filters.append("unsharp=5:5:0.7:3:3:0")
        filters += [f"loop={request.frames - 1}:1:0", f"setpts=N/{request.fps}/TB", "format=yuv444p",
                    camera_filter(request.movement, request.frames, request.frames / request.fps), "format=yuv420p"]
        run_ffmpeg(["-i", request.image_path, "-vf", ",".join(filters), "-frames:v", request.frames,
                    "-r", request.fps, "-c:v", "libx264", "-crf", request.crf, "-preset", "veryfast", request.output_path])
        if request.on_progress:
            request.on_progress(1.0)
        return AnimationResult(request.output_path, {"movement": request.movement})
