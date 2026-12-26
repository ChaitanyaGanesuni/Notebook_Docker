"""Camera moves that are baked into ready-made clips."""

import cv2
import numpy as np
import pytest

from src.errors import InputError
from src.ffmpeg_utils import probe
from src.main import main
from src.moving_camera import Move, bake, expose, glide, load_moves, view

W, H = 180, 320


def write_clip(path, seconds=2.0, fps=24):
    """Every picture is a little brighter than the one before; a white square marks the upper right corner."""
    writer = cv2.VideoWriter(str(path), cv2.VideoWriter_fourcc(*"mp4v"), fps, (W, H))
    for number in range(round(seconds * fps)):
        picture = np.full((H, W, 3), 40 + number * 3, np.uint8)
        picture[20:60, 130:170] = 255
        writer.write(picture)
    writer.release()


def brightness(path):
    video, found = cv2.VideoCapture(str(path)), []
    while (read := video.read())[0]:
        found.append(float(read[1][200:300, 20:100].mean()))
    return found


@pytest.fixture
def clips(tmp_path):
    write_clip(tmp_path / "part1.mp4")
    return tmp_path


def test_camera_passes_every_point_and_rests_at_the_ends():
    points = [(0, 0.5, 0.5, 1, 0), (1, 0.6, 0.4, 0.5, 3), (2, 0.5, 0.3, 0.8, 0)]
    for second, *values in points:
        assert glide(points, second) == pytest.approx(values)
    assert abs(glide(points, 0.01)[2] - 1) < 0.001 and abs(glide(points, 1.01)[0] - 0.6) < 0.01
    assert glide(points[:1], 5) == pytest.approx(points[0][1:])


def test_view_stays_inside_the_picture_even_while_it_shakes():
    move = Move(name="hit", clip="a.mp4", time=[(0, 0), (2, 2)], camera=[(0, 0.95, 0.05, 0.6, 0), (2, 0.5, 0.5, 1, 5)], shake=[(0.2, 30, 0.8)])
    for second in np.linspace(0, 2, 81):
        x, y, width, _ = view(move, second, W, H)
        assert width / 2 <= x <= 1 - width / 2 and width / 2 <= y <= 1 - width / 2
    assert view(move, 0.3, W, H) != view(move.model_copy(update={"shake": []}), 0.3, W, H)


def test_zoom_shows_the_wanted_part_and_a_flash_is_bright_only_for_a_moment():
    picture = np.full((H, W, 3), 60, np.uint8)
    picture[:H // 2, W // 2:] = 200
    corner = Move(name="corner", clip="a.mp4", time=[(0, 0), (1, 1)], camera=[(0, 0.75, 0.25, 0.4, 0)])
    assert expose(corner, picture, 0).min() > 190
    lit = corner.model_copy(update={"camera": [(0, 0.25, 0.75, 0.4, 0)], "flash": [(0.2, 1.0, (255, 230, 180))]})
    levels = [expose(lit, picture, second).mean() for second in (0.1, 0.2, 0.9)]
    assert levels[1] > levels[0] + 60 and levels[2] < levels[0] + 5


def test_a_short_shutter_keeps_a_shaken_picture_sharp():
    picture = np.full((H, W, 3), 30, np.uint8)
    picture[:, ::12] = picture[:, 1::12] = 230
    film = Move(name="hit", clip="a.mp4", time=[(0, 0), (1, 1)], camera=[(0, 0.5, 0.5, 0.6, 0)], shake=[(0, 40, 0.8)])
    sharp = film.model_copy(update={"shutter": 0.05})

    def detail(move):
        return cv2.Laplacian(expose(move, picture, 0.02), cv2.CV_64F).var()

    assert detail(sharp) > 1.5 * detail(film)
    with pytest.raises(ValueError, match="shutter"):
        Move(name="hit", clip="a.mp4", time=[(0, 0), (1, 1)], shutter=2)


def test_clip_can_run_backwards_and_faster(clips):
    bake(Move(name="back", clip="part1.mp4", time=[(0, 1.8), (1, 0.2)], drawings=30), clips, clips / "back.mp4")
    info, levels = probe(clips / "back.mp4"), brightness(clips / "back.mp4")
    assert (info.width, info.height, info.fps) == (W, H, 30) and info.duration == pytest.approx(1, abs=0.05)
    assert all(a >= b - 1 for a, b in zip(levels, levels[1:], strict=False)) and levels[0] > levels[-1] + 60


def test_held_drawings_change_only_twelve_times_a_second(clips):
    bake(Move(name="held", clip="part1.mp4", time=[(0, 0), (1, 1)]), clips, clips / "held.mp4")
    levels = brightness(clips / "held.mp4")
    assert len(levels) == 30 and sum(abs(a - b) > 2 for a, b in zip(levels, levels[1:], strict=False)) == 11


def test_slow_motion_draws_the_pictures_in_between(tmp_path):
    writer = cv2.VideoWriter(str(tmp_path / "part1.mp4"), cv2.VideoWriter_fourcc(*"mp4v"), 24, (W, H))
    for number in range(24):  # a white square travels three pixels to the right with every picture
        picture = np.full((H, W, 3), 40, np.uint8)
        picture[120:180, 20 + 3 * number:80 + 3 * number] = 255
        writer.write(picture)
    writer.release()

    def places(**options):
        move = Move(name="slow", clip="part1.mp4", time=[(0, 0.2), (1, 0.45)], drawings=30, **options)
        video, found = cv2.VideoCapture(str(bake(move, tmp_path, tmp_path / "slow.mp4"))), []
        while (read := video.read())[0]:
            found.append(float(np.average(np.arange(W), weights=np.maximum(read[1][150, :, 0].astype(float) - 60, 0))))
        return np.diff(found)

    repeated, drawn = places(), places(between=True)
    assert len(repeated) == len(drawn) == 29 and sum(repeated < 0.2) > 18 and repeated.max() > 2.5
    assert drawn.min() > 0.2 and drawn.max() < 1.2


def test_command_bakes_the_chosen_moves(clips, capsys):
    (clips / "moves.yaml").write_text("moves:\n  - {name: k_one, clip: part1.mp4, time: [[0, 0], [0.2, 0.2]]}\n"
                                      "  - {name: k_two, clip: part1.mp4, time: [[0, 1], [0.2, 0.5]], shake: [[0, 5, 0.2]]}\n", encoding="utf-8")
    assert main(["move", str(clips / "moves.yaml"), "--clips", str(clips), "--only", "k_two"]) == 0
    assert (clips / "k_two.mp4").is_file() and not (clips / "k_one.mp4").exists() and "k_two.mp4 (0.20 s)" in capsys.readouterr().out
    assert main(["move", str(clips / "moves.yaml"), "--clips", str(clips), "--only", "k_three"]) != 0


@pytest.mark.parametrize(("change", "words"), [
    ({"time": [[0, 0], [1, 9]]}, "only 2.00 s long"), ({"clip": "other.mp4"}, "no clip"), ({"time": [[0, 0], [0, 1]]}, "must grow"),
    ({"time": [[0.5, 0], [1, 1]]}, "begin at second 0"), ({"camera": [[0, 0.5, 0.5, 0.01, 0]]}, "between 0.1 and 1")])
def test_mistakes_are_explained(clips, change, words):
    import yaml

    (clips / "moves.yaml").write_text(yaml.safe_dump({"moves": [{"name": "x", "clip": "part1.mp4", "time": [[0, 0], [1, 1]], **change}]}), encoding="utf-8")
    with pytest.raises(InputError, match=words):
        bake(load_moves(clips / "moves.yaml")[0], clips, clips / "x.mp4")
