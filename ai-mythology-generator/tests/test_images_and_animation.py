import io
import shutil

import cv2
import numpy as np
import pytest
from PIL import Image

from providers.base import AnimationRequest, ImageRequest
from providers.ffmpeg_provider import CAMERA_MOVES, FFmpegAnimationProvider, camera_filter
from providers.mock_provider import MockImageProvider
from providers.placeholder_figures import PLACEHOLDER_FIGURES
from src.animation_engine import validate_clip
from src.errors import InputError, MediaError, TransientError
from src.image_engine import import_image, validate_image
from src.models import CAMERA_MOVEMENTS
from src.style import StyleGuide


def picture_bytes(size=(600, 800), kind="PNG"):
    noise = np.random.default_rng(1).integers(0, 255, (size[1], size[0], 3), np.uint8)
    buffer = io.BytesIO()
    Image.fromarray(noise).save(buffer, kind)
    return buffer.getvalue()


def request(path, **changes):
    return ImageRequest(**{"output_path": path, "positive_prompt": "", "negative_prompt": "", "seed": 3, "width": 270, "height": 480, **changes})


# --- placeholder art -------------------------------------------------------------------------------------


def test_every_character_has_a_known_figure(characters):
    assert {c.placeholder_figure for c in characters.values()} <= set(PLACEHOLDER_FIGURES)


def test_characters_look_different_and_drawing_is_repeatable(characters, tmp_path):
    provider, seen = MockImageProvider(), {}
    for name in ("shiva", "krishna", "nandi"):
        path = tmp_path / f"{name}.png"
        provider.generate(request(path, characters=[characters[name]], is_character_reference=True))
        assert validate_image(path) == (270, 480)
        seen[name] = path.read_bytes()
    assert len(set(seen.values())) == 3
    again = tmp_path / "again.png"
    provider.generate(request(again, characters=[characters["shiva"]], is_character_reference=True))
    assert again.read_bytes() == seen["shiva"]


@pytest.mark.parametrize("environment", StyleGuide().environments)
def test_every_environment_can_be_drawn(environment, characters, tmp_path):
    path = tmp_path / "scene.png"
    MockImageProvider().generate(request(path, environment=environment, lighting="golden_hour", characters=[characters["shiva"]]))
    assert validate_image(path) == (270, 480)


def test_scene_adapts_to_seed_and_camera(characters, tmp_path):
    images = []
    for index, changes in enumerate(({}, {"seed": 4}, {"camera_angle": "close-up"}, {"characters": []})):
        path = tmp_path / f"{index}.png"
        MockImageProvider().generate(request(path, **{"environment": "forest", "characters": [characters["shiva"]], **changes}))
        images.append(path.read_bytes())
    assert len(set(images)) == 4


# --- validation and uploads ------------------------------------------------------------------------------


def test_blank_truncated_and_tiny_images_are_rejected(tmp_path):
    blank = tmp_path / "blank.png"
    Image.new("RGB", (512, 768)).save(blank)
    with pytest.raises(TransientError, match="force-fp32"):
        validate_image(blank)
    broken = tmp_path / "broken.png"
    broken.write_bytes(picture_bytes()[:5000])
    with pytest.raises(TransientError, match="complete"):
        validate_image(broken)
    tiny = tmp_path / "tiny.png"
    tiny.write_bytes(picture_bytes((100, 100)))
    with pytest.raises(MediaError, match="100x100"):
        validate_image(tiny)


@pytest.mark.parametrize("kind", ["PNG", "JPEG", "WEBP"])
def test_uploads_become_rgb_png(kind, tmp_path):
    import_image(picture_bytes(kind=kind), tmp_path / "out.png")
    with Image.open(tmp_path / "out.png") as image:
        assert (image.format, image.mode, image.size) == ("PNG", "RGB", (600, 800))


def test_phone_photo_rotation_is_applied(tmp_path):
    picture = Image.open(io.BytesIO(picture_bytes((600, 400))))
    exif = Image.Exif()
    exif[0x0112] = 6  # "rotate 90": how phones store portrait photos
    buffer = io.BytesIO()
    picture.save(buffer, "JPEG", exif=exif)
    import_image(buffer.getvalue(), tmp_path / "out.png")
    assert Image.open(tmp_path / "out.png").size == (400, 600)


def test_bad_uploads_are_explained(tmp_path):
    with pytest.raises(InputError, match="not a picture"):
        import_image(b"hello", tmp_path / "out.png")
    with pytest.raises(InputError, match="too small"):
        import_image(picture_bytes((200, 900)), tmp_path / "out.png")
    assert not (tmp_path / "out.png").exists()


# --- character library -----------------------------------------------------------------------------------


def test_character_reference_is_reused_until_the_look_changes(app):
    provider = MockImageProvider()
    shiva = app.characters.get("shiva")
    path, created = app.characters.ensure_reference(shiva, provider)
    assert created and path.exists()
    assert app.characters.ensure_reference(shiva, provider) == (path, False)
    app.characters.save(shiva.model_copy(update={"name": "Mahadev"}))
    assert app.characters.ensure_reference(app.characters.get("shiva"), provider)[1] is False
    app.characters.save(shiva.model_copy(update={"clothing": "white silk dhoti"}))
    assert app.characters.ensure_reference(app.characters.get("shiva"), provider)[1] is True


def test_character_edits_survive_and_can_be_reset(app):
    original = app.characters.get("shiva")
    app.characters.save(original.model_copy(update={"clothing": "white silk dhoti"}))
    assert app.characters.get("shiva").clothing == "white silk dhoti"
    app.characters.reset("shiva")
    assert app.characters.get("shiva") == original
    with pytest.raises(InputError):
        app.characters.get("batman")


def test_uploaded_reference_wins(app):
    profile = app.characters.set_reference("shiva", picture_bytes())
    path, created = app.characters.ensure_reference(profile, MockImageProvider())
    assert (path.name, created) == ("custom.png", False)
    assert app.characters.existing_reference(profile, "comfyui") == path


# --- camera moves ----------------------------------------------------------------------------------------


def test_camera_moves_match_the_model_and_stay_inside_the_picture():
    assert set(CAMERA_MOVES) == set(CAMERA_MOVEMENTS)
    for start, end in CAMERA_MOVES.values():
        for zoom, x, y in (start, end):
            assert zoom >= 1 and 0 <= x <= 1 and 0 <= y <= 1


def _marker_track(clip):
    """Where a white square drawn on the source appears in the first and last frame, and how large it is."""
    capture, frames = cv2.VideoCapture(str(clip)), []
    while (read := capture.read())[0]:
        frames.append(read[1])
    result = []
    for frame in (frames[0], frames[-1]):
        ys, xs = np.nonzero(cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY) > 160)
        result.append((xs.mean(), ys.mean(), len(xs)))
    return len(frames), result


@pytest.mark.render
@pytest.mark.parametrize("movement", CAMERA_MOVEMENTS)
def test_camera_moves_in_the_named_direction(movement, tmp_path):
    canvas = np.full((640, 360, 3), 40, np.uint8)
    canvas[300:340, 160:200] = 255
    Image.fromarray(canvas).save(tmp_path / "in.png")
    out = tmp_path / "out.mp4"
    FFmpegAnimationProvider().animate(AnimationRequest(tmp_path / "in.png", out, frames=150, fps=30, width=360, height=640, movement=movement))
    validate_clip(out, 360, 640, 150, 30)
    count, ((x0, y0, area0), (x1, y1, area1)) = _marker_track(out)
    assert count == 150
    expected = {  # the picture moves opposite to the camera
        "zoom_in": area1 > area0 * 1.1, "zoom_out": area1 < area0 * 0.9, "pan_left": x1 > x0 + 10, "pan_right": x1 < x0 - 10,
        "tilt_up": y1 > y0 + 10, "tilt_down": y1 < y0 - 10, "drift": abs(x1 - x0) + abs(y1 - y0) > 5,
    }
    assert expected[movement]


def test_short_shots_move_the_camera_less():
    zoom_change = [float(camera_filter("zoom_in", frames, frames / 30).split("+(")[1].split(")")[0]) for frames in (45, 150, 300)]
    assert 0 < zoom_change[0] < zoom_change[1] == zoom_change[2]


@pytest.mark.render
def test_landscape_upload_fills_the_portrait_frame(tmp_path):
    (tmp_path / "in.png").write_bytes(picture_bytes((900, 400)))
    out = tmp_path / "out.mp4"
    FFmpegAnimationProvider().animate(AnimationRequest(tmp_path / "in.png", out, frames=5, fps=30, width=180, height=320, movement="zoom_in"))
    ok, frame = cv2.VideoCapture(str(out)).read()
    assert ok and min(frame[:20].mean(), frame[-20:].mean()) > 60  # no letterbox bars


@pytest.mark.render
def test_wrong_size_or_short_clip_is_rejected(finished, tmp_path):
    app, job = finished
    clip = shutil.copy(app.settings.output_dir("clips", job.job_id) / "scene_01.mp4", tmp_path / "clip.mp4")
    with pytest.raises(MediaError, match="instead of 200x480"):
        validate_clip(tmp_path / "clip.mp4", 200, 480, 10, 30)
    with pytest.raises(MediaError, match="frames instead of"):
        validate_clip(clip, 270, 480, 9999, 30)
