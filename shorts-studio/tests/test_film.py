"""Real renders, kept short."""
import json
import subprocess

import cv2
import numpy as np
from conftest import make_story

from studio import animatic, assemble, audio, paths, qc, reference, voice


def short(home, scale=.2):
    s, p = make_story(scale), paths.project("mini")
    p.mkdir(parents=True)
    s["shots"][4]["line"]["at"] = 0
    (p / "story.json").write_text(json.dumps(s, ensure_ascii=False), encoding="utf-8")
    return s, p


def test_captions_join_letters_and_stay_clear_of_buttons():
    im, (x0, y0, x1, y1) = assemble.caption("मैं कुछ नहीं ला पाया, पर हर बूँद उस तक पहुँच गई", "A long English line that has to wrap on to a second row to fit")
    assert x0 >= .08 * 1080 and x1 <= .92 * 1080 and y1 <= .74 * 1920
    f = assemble.font(78)
    assert f.getlength("क्ष") < f.getlength("क") + f.getlength("ष")                  # a joined conjunct is narrower than two loose letters


def test_reference_finds_cuts_and_camera_moves(tmp_path):
    rng, f = np.random.default_rng(1), tmp_path / "x.mp4"
    w = cv2.VideoWriter(str(f), cv2.VideoWriter_fourcc(*"mp4v"), 30, (320, 320))
    for k in range(3):
        base = cv2.resize(rng.integers(0, 255, (40, 40, 3), np.uint8), (960, 960), interpolation=cv2.INTER_CUBIC)
        base = np.clip(base * [.4, .7, 1.0][k], 0, 255).astype(np.uint8)
        for i in range(30):
            z = 1 + (.25 * i / 30 if k == 1 else 0)
            c = int(480 / z / 1.5)
            w.write(cv2.resize(base[480 - c:480 + c, 480 - c:480 + c], (320, 320)))
    w.release()
    s = reference.shots(f)
    assert [round(x["start"]) for x in s] == [0, 1, 2]
    assert [x["camera"] for x in s] == ["locked", "zoom in", "locked"]


def test_storyboard_renders_to_spec(home):
    s, p = short(home)
    animatic.build("mini")
    r = {x["check"]: x for x in qc.check(p / "animatic.mp4", s, animatic=True)["rows"]}
    for name in ("9:16 at 1080x1920", "Length matches the story", "Has sound", "Loudness near -14 LUFS", "No clipping", "No black gaps", "Opening frame is visible"):
        assert r[name]["ok"], r[name]
    assert "दीया बुझ गया" in (p / "captions.hi.srt").read_text(encoding="utf-8") and "The lamp went out" in (p / "captions.en.srt").read_text(encoding="utf-8")


def test_generated_clip_is_trimmed_conformed_and_captioned(home):
    """A 24 fps 480p clip that opens on its reference sheet, as the generator sometimes returns."""
    s, p = short(home)
    rng = np.random.default_rng(2)
    sheet = cv2.resize(rng.integers(0, 255, (16, 9, 3), np.uint8), (480, 854), interpolation=cv2.INTER_NEAREST)
    cv2.imwrite(str(p / "sheet.jpg"), sheet)
    clip = p / "clip.mp4"
    w = cv2.VideoWriter(str(clip), cv2.VideoWriter_fourcc(*"mp4v"), 24, (480, 854))
    for _ in range(5):
        w.write(sheet)
    for i in range(24 * 5):
        w.write(np.full((854, 480, 3), (40, 60 + i, 200 - i), np.uint8))
    w.release()
    skip = assemble.sheet_frames(clip, p / "sheet.jpg")
    assert abs(skip - 5 / 24) < .01
    assemble.build("mini", clip=clip, skip=skip)
    info = reference.probe(p / "film.mp4")
    assert (info["width"], info["height"], round(info["fps"])) == (1080, 1920, 30) and abs(info["video_duration"] - 4.4) < .1
    first = reference.frame_at(p / "film.mp4", 0)
    assert first.std(axis=(0, 1)).max() < 6                                          # the busy sheet is gone


def test_music_steps_back_under_speech(home):
    s, p = short(home, .5)
    (p / "voice").mkdir()
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "sine=f=300:d=1.2", str(p / "voice" / "05.wav")], check=True)
    _, used = audio.compose(s, p)
    assert used[0]["source"] == "recorded" and abs(used[0]["spoken"] - 1.2) < .02


def test_a_silent_or_square_file_fails_qc(home, tmp_path):
    f = tmp_path / "bad.mp4"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "color=black:s=400x400:d=4", str(f)], check=True)
    r = qc.check(f, make_story())
    bad = {x["check"] for x in r["rows"] if not x["ok"]}
    assert not r["ok"] and {"9:16 at 1080x1920", "Has sound", "No black gaps", "Length matches the story"} <= bad


def test_soft_syllables_are_lifted_but_pauses_stay_quiet():
    t = np.arange(voice.SR) / voice.SR
    tone = np.sin(2 * np.pi * 220 * t).astype(np.float32)
    got = voice.even_out(np.concatenate([tone * .5, tone * .005, tone * .1]))
    rms = lambda x: float(np.sqrt((x[9600:-9600] ** 2).mean()))
    loud, pause, soft = (rms(got[i * voice.SR:(i + 1) * voice.SR]) for i in range(3))
    assert soft / loud > .4 and pause / loud < .02 and len(got) == 3 * voice.SR
