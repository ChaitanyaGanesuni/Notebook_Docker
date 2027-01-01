import json

import cv2
import numpy as np
import pytest
from conftest import make_story

from studio import assemble, canva, paths
from studio import story as st


def sheet(w=1680, h=944, gap=10):
    """Three bright scenes with black gaps, like the pictures Canva returns."""
    im, t = np.zeros((h, w, 3), np.uint8), w // 3
    for k, c in enumerate([(200, 40, 40), (40, 200, 40), (40, 40, 200)]):
        im[:, k * t + gap // 2 * (k > 0):(k + 1) * t - gap // 2 * (k < 2)] = c
    im[:, t // 2 - 30:t // 2 + 30] = 0                       # a dark column inside a scene must not be taken for a gap
    return im


def test_every_scene_is_drawn_once_and_keeps_its_references():
    s = make_story()
    pics = canva.scene_pictures(s)
    assert [i for p in pics for i in p["shots"]] == [x["id"] for x in s["shots"]]
    assert all(x["action"] in p["prompt"] for p in pics for x in s["shots"] if x["id"] in p["shots"])
    assert pics[0]["references"] == ["cast.png"] and pics[1]["references"] == ["cast.png", "sheet-01.png"]      # the place looks the same as when first seen


def test_wide_picture_is_cut_at_its_gaps():
    got = canva.panels(sheet())
    assert [int(p[:, :5].mean((0, 1)).argmax()) for p in got] == [0, 1, 2]
    assert all(abs(p.shape[1] / p.shape[0] - 9 / 16) < .01 and p[:, [0, -1]].max(2).min() > 100 for p in got)


def test_picture_without_gaps_is_refused():
    with pytest.raises(ValueError, match="No black gap"):
        canva.panels(np.full((944, 1680, 3), 120, np.uint8))


def test_split_saves_full_size_scenes(story):
    f = paths.project("lamp") / "sheet-01.png"
    cv2.imwrite(str(f), sheet())
    assert [cv2.imread(str(p)).shape for p in canva.split("lamp", f, ["01", "02", "03"])] == [(1920, 1080, 3)] * 3


def test_clip_requests_fit_canvas_limits():
    s = make_story()
    specs = canva.clip_specs(s, {"cast": "MAcast", **{x["id"]: f"MA{x['id']}" for x in s["shots"]}})
    assert [x["shots"] for x in specs] == [["01", "02", "03", "04", "05"], ["06", "07", "08", "09"]]
    for x in (y["spec"] for y in specs):
        board = x["storyboard"]
        assert board[0]["start_ms"] == 0 and board[-1]["end_ms"] == x["output"]["duration_seconds"] * 1000
        assert all(a["end_ms"] == b["start_ms"] for a, b in zip(board, board[1:]))
        assert len(x["reference_images"]) <= 8 and {r for b in board for r in b["reference_ids"]} == {r["id"] for r in x["reference_images"]}
        assert len(json.dumps(x, ensure_ascii=False).encode()) < 64 * 1024 and all(len(b["action"]) <= 600 for b in board)


def clip(path, colours, seconds=3, fps=24):
    w = cv2.VideoWriter(str(path), cv2.VideoWriter_fourcc(*"mp4v"), fps, (270, 480))
    for c in colours:
        for _ in range(seconds * fps):
            w.write(np.full((480, 270, 3), c, np.uint8))
    w.release()
    return path


def test_film_takes_each_scene_from_its_own_slot(tmp_path):
    s = make_story()
    colours = [(250, 20, 20), (20, 250, 20), (20, 20, 250), (230, 230, 20), (240, 240, 240)]
    clips = [clip(tmp_path / "a.mp4", colours), clip(tmp_path / "b.mp4", colours[:4])]
    frames = [f[960, 540] for f in canva.film_frames(s, clips)]
    assert len(frames) == sum(round(x["dur"] * assemble.FPS) for x in s["shots"])
    at = 0
    for x, want in zip(s["shots"], colours + colours[:4]):
        n = round(x["dur"] * assemble.FPS)
        assert np.abs(np.array(frames[at:at + n], int) - want).max() < 40, x["id"]
        at += n


def test_missing_scene_in_a_clip_is_reported(tmp_path):
    s = make_story()
    with pytest.raises(ValueError, match="expected 5 scenes but found 1"):
        list(canva.film_frames(s, [clip(tmp_path / "a.mp4", [(9, 9, 200)]), tmp_path / "b.mp4"]))


def test_preview_moves_without_showing_edges(story):
    d = paths.project("lamp") / "scenes"
    d.mkdir()
    for x in story["shots"]:
        cv2.imwrite(str(d / f"{x['id']}.png"), np.full((1920, 1080, 3), 180, np.uint8))
    story["shots"] = story["shots"][:4]
    for x, cam in zip(story["shots"], ("locked", "slow push-in", "slow pull-back", "slow tilt up")):
        x.update(camera=cam, dur=.3)
    got = list(canva.still_frames(story, "lamp"))
    assert len(got) == 36 and min(f.min() for f in got) > 170


def test_new_story_starts_with_the_house_look(home):
    s = json.loads(st.new("fresh").read_text(encoding="utf-8"))
    assert s["style"] == canva.STYLE and {"baba", "shiva"} <= set(s["cast"])
