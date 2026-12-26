"""Cutting ready-made clips into a finished video."""

import json

import cv2
import numpy as np
import pytest
import yaml

from src.config import PROJECT_ROOT
from src.errors import InputError, MissingVoiceModelError
from src.ffmpeg_utils import decode_errors, probe, read_audio, run_ffmpeg, write_wav
from src.film_cutter import CARDS, PLAIN_BOTTOM, Film, FilmShot, load_film
from src.flat_look import HeldDrawings, clean, clear, flatten, glow, lighten, view
from src.main import main

RATE = 48000
LONGEST_SHORT = 180  # seconds; YouTube counts vertical videos up to three minutes as Shorts (support.google.com/youtube/answer/15424877)


def small_film(**changes) -> dict:
    film = {"title": "Test film", "language": "hi", "source_type": "original_fiction", "source_note": "A test.",
            "shots": [{"name": "one", "clip": "a.mp4", "start": 0.5, "end": 1.5, "seconds": 1.25}, {"name": "two", "clip": "a.mp4", "end": 1.0}],
            "lines": [{"shot": "two", "at": 0.1, "text": "प्रभु... बस एक बार।", "recording": "line.wav"}],
            "sounds": [{"sound": "boom", "shot": "two"},
                       {"sound": "rain", "shot": "one", "seconds": 2.2, "loop": True, "levels": [["one", 0, -30], ["two", 0.5, -6]]}],
            "music": [{"file": "music.wav", "shot": "one", "seconds": 2.0, "fade_in": 0.2, "fade_out": 0.3}]}
    return {**film, **changes}


@pytest.fixture
def clips(tmp_path):
    """A clip in Canva's size and speed, two spoken "words" with a pause, and a piece of music."""
    folder = tmp_path / "clips"
    folder.mkdir()
    run_ffmpeg(["-f", "lavfi", "-i", "testsrc2=size=192x336:rate=24:duration=2", "-f", "lavfi", "-i", "sine=1000:duration=2", "-pix_fmt", "yuv420p", folder / "a.mp4"])
    time = np.arange(RATE) / RATE
    voice = np.sin(2 * np.pi * 180 * time) * (((time > 0.1) & (time < 0.3)) | ((time > 0.6) & (time < 0.9))) * 0.4
    write_wav(folder / "line.wav", voice, RATE)
    write_wav(folder / "music.wav", np.sin(2 * np.pi * 330 * np.arange(3 * RATE) / RATE) * 0.3, RATE)
    return folder


def test_every_film_file_is_valid_and_its_sounds_and_music_exist(app, tmp_path):
    files = sorted((PROJECT_ROOT / "config" / "films").glob("*.yaml"))
    assert files
    for path in files:
        film = load_film(path)
        app.cutter._subtitles(film).check_text("".join(line.text for line in film.lines))
        assert {line.voice for line in film.lines} <= {"narrator", *app.characters.all()}
        assert all(app.music._recording(sound.sound)[0] for sound in film.sounds)
        assert all(app.cutter._card(card.file, tmp_path).is_file() for card in film.cards)
        length = app.cutter.cuts(film)[-1]
        for piece in film.music:
            assert len(app.cutter._music(piece, tmp_path)) == round(piece.seconds * RATE)
        assert (length.start_frame + length.frames) / 30 <= LONGEST_SHORT, "longer than a short"


def test_shots_are_counted_in_whole_frames(app):
    film = Film.model_validate(small_film(shots=[{"name": n, "clip": "a.mp4", "end": 0.35} for n in ("one", "two", "three")]))
    assert [c.start_frame for c in app.cutter.cuts(film)] == [0, 10, 21]  # 10.5, 21, 31.5 frames: the error never adds up
    assert app.cutter.timeline(Film.model_validate({**small_film(), "lines": []}), []).total_frames == round(2.25 * 30)


@pytest.mark.parametrize(("change", "message"), [
    ({"lines": [{"shot": "three", "text": "नंदी"}]}, "no shot called three"),
    ({"shots": [{"name": "one", "clip": "a.mp4", "end": 1}, {"name": "one", "clip": "a.mp4", "end": 1}]}, "same name"),
    ({"shots": [{"name": "one", "clip": "a.mp4", "end": 1, "seconds": 3}, {"name": "two", "clip": "a.mp4", "end": 1}]}, "0.33x speed"),
    ({"shots": [{"name": "one", "clip": "a.mp4", "start": 2, "end": 1}, {"name": "two", "clip": "a.mp4", "end": 1}]}, "ends before it starts"),
    ({"sounds": [{"sound": "rain", "shot": "one", "loop": True}]}, "needs `seconds`"),
    ({"shotz": []}, "shotz"),
    ({"shots": [{"name": "one", "clip": "a.mp4", "end": 1, "camera": [[0, 0.5, 0, 0.6]]}, {"name": "two", "clip": "a.mp4", "end": 1}]}, "leaves the picture"),
    ({"shots": [{"name": "one", "clip": "a.mp4", "end": 1, "camera": [[1, 0, 0, 1], [1, 0, 0, 1]]}, {"name": "two", "clip": "a.mp4", "end": 1}]}, "must go up"),
    ({"shots": [{"name": "one", "clip": "a.mp4", "end": 1, "look": "oil"}, {"name": "two", "clip": "a.mp4", "end": 1}]}, "flat_close"),
])
def test_mistakes_in_a_film_file_are_explained(tmp_path, change, message):
    path = tmp_path / "film.yaml"
    path.write_text(yaml.safe_dump({**small_film(), **change}, allow_unicode=True), encoding="utf-8")
    with pytest.raises(InputError, match=message):
        load_film(path)


def test_lines_that_do_not_fit_are_reported(app, clips):
    lines = [{"shot": "one", "at": 1.0, "text": "प्रभु... बस एक बार।", "recording": "line.wav"}, {"shot": "two", "at": 0.6, "text": "महादेव", "recording": "line.wav"}]
    film = Film.model_validate(small_film(lines=lines))
    problems = app.cutter.timing_problems(app.cutter.timeline(film, app.cutter.speak(film, clips, lambda share: None)))
    assert len(problems) == 2
    assert "still being spoken" in problems[0]
    assert "cut off at the end" in problems[1]


def test_missing_clips_and_clips_that_are_too_short_are_reported(app, clips):
    with pytest.raises(InputError, match="b.mp4"):
        app.cutter.check_clips(Film.model_validate(small_film(shots=[{"name": "one", "clip": "b.mp4", "end": 1}, {"name": "two", "clip": "a.mp4", "end": 1}])), clips)
    with pytest.raises(InputError, match="only 2.0 s long"):
        app.cutter.check_clips(Film.model_validate(small_film(shots=[{"name": "one", "clip": "a.mp4", "end": 4}, {"name": "two", "clip": "a.mp4", "end": 1}])), clips)
    with pytest.raises(InputError, match="missing"):
        app.cutter._file(clips, "../outside.mp4")


def test_plain_captions_are_small_white_lines_without_a_lit_word(app, clips, tmp_path):
    texts = {}
    for style in ("moving", "plain"):
        film = Film.model_validate(small_film(captions={"style": style, "size": 70 if style == "plain" else 132}))
        timeline = app.cutter.timeline(film, app.cutter.speak(film, clips, lambda share: None))
        app.cutter._captions(app.cutter._subtitles(film), film, timeline, tmp_path / "c.ass", tmp_path / "c.srt")
        texts[style] = (tmp_path / "c.ass").read_text(encoding="utf-8")
    colour = app.settings.subtitles.moving_colour
    assert "Narration,Mukta,70," in texts["plain"] and colour not in texts["plain"] and "Dialogue: 0" in texts["plain"]
    assert colour in texts["moving"] and ",Narration,,0" not in texts["moving"]


def test_one_line_can_have_its_caption_at_another_height(app, clips, tmp_path):
    lines = [{"shot": "one", "text": "प्रभु!", "recording": "line.wav"}, {"shot": "two", "at": 0.1, "text": "एक बार।", "recording": "line.wav", "caption_bottom": 700}]
    film = Film.model_validate(small_film(captions={"style": "plain", "size": 70, "bottom": 640}, lines=lines))
    timeline = app.cutter.timeline(film, app.cutter.speak(film, clips, lambda share: None))
    app.cutter._captions(app.cutter._subtitles(film), film, timeline, tmp_path / "c.ass", tmp_path / "c.srt")
    heights = [row.split(",")[7] for row in (tmp_path / "c.ass").read_text(encoding="utf-8").splitlines() if row.startswith("Dialogue")]
    assert heights == ["0", "700"]  # 0: the height of the style, here 640


@pytest.mark.parametrize(("captions", "margin"), [({"style": "plain"}, PLAIN_BOTTOM), ({"style": "plain", "bottom": 500}, 500), ({"bottom": 700}, 700)])
def test_captions_stay_above_the_part_that_shorts_and_reels_cover(app, captions, margin):
    style = app.cutter._subtitles(Film.model_validate(small_film(captions=captions))).settings.subtitles
    assert (style.margin_bottom if captions.get("style") == "plain" else style.moving_margin_bottom) == margin
    assert PLAIN_BOTTOM >= 670


@pytest.mark.parametrize(("pitch", "speed"), [(-2, 1.0), (3, 1.0), (-2, 1.25)])
def test_pitch_changes_the_voice_but_not_when_it_speaks(app, clips, pitch, speed):
    def spoken(**changes):
        line = {**small_film()["lines"][0], "longest_pause": 3, **changes}
        return app.cutter.speak(Film.model_validate(small_film(lines=[line])), clips, lambda share: None)[0]

    def tone(samples):
        word = samples[round(0.03 * RATE):round(0.13 * RATE)]
        return np.argmax(np.abs(np.fft.rfft(word * np.hanning(len(word)), 1 << 19))) * RATE / (1 << 19)

    plain, changed = spoken(), spoken(pitch=pitch, speed=speed)
    assert tone(plain.samples) == pytest.approx(180, abs=3)
    assert tone(changed.samples) == pytest.approx(180 * 2 ** (pitch / 12), abs=4)
    assert changed.duration == pytest.approx(plain.duration / speed, abs=0.01), "the lips must still fit"
    second_word = [np.flatnonzero(np.abs(x.samples[round(0.3 * RATE):]) > 0.1)[0] / RATE + 0.3 for x in (plain,)] + [
        np.flatnonzero(np.abs(changed.samples[round(0.3 * RATE / speed):]) > 0.1)[0] / RATE + 0.3 / speed]
    assert second_word[1] == pytest.approx(second_word[0] / speed, abs=0.03)


def test_the_hall_of_a_line_can_be_chosen(app, clips):
    def halls(**changes):
        film = Film.model_validate(small_film(lines=[{**small_film()["lines"][0], **changes}]))
        dry, echo = app.cutter._voice_bus(film, {"one": 0.0, "two": 1.25}, app.cutter.speak(film, clips, lambda share: None), 4 * RATE)
        return dry, float(np.sqrt(np.mean(echo**2)))

    (plain, room), (same, temple) = halls(), halls(hall=(2.8, -6))
    assert np.array_equal(plain, same) and temple > 1.5 * room


def test_a_line_without_recording_or_voice_model_is_never_silent(app, clips):
    (clips / "line.wav").unlink()
    with pytest.raises(MissingVoiceModelError):
        app.cutter.cut(Film.model_validate(small_film()), clips, clips / "out.mp4", "draft")


def test_volume_curve_loop_and_music_length(app, clips):
    film = Film.model_validate(small_film())
    rain = app.cutter._sound(film.sounds[1], {"one": 0.0, "two": 1.25})
    assert len(rain) == round(2.2 * RATE)
    assert np.abs(rain[:RATE // 4]).max() < 0.05 < np.abs(rain[round(1.75 * RATE):]).max()
    with pytest.raises(InputError, match="too short"):
        app.cutter._music(film.music[0].model_copy(update={"seconds": 5.0}), clips)


def test_your_own_music_wins_over_the_music_of_the_app(app, clips):
    assert app.cutter._music_file("longing.ogg", clips).parent.name == "score"
    (clips / "longing.ogg").write_bytes(b"mine")
    assert app.cutter._music_file("longing.ogg", clips) == (clips / "longing.ogg").resolve()


@pytest.mark.render
@pytest.mark.parametrize(("footage", "frames"), [(1.0, 38), (1.5, 31), (0.7, 21), (1.2, 37)])
def test_a_shot_has_exactly_the_wanted_frames(app, clips, footage, frames):
    """One frame too many per shot, and after 20 shots the voices no longer fit the pictures."""
    shot = Film.model_validate(small_film()).shots[0].model_copy(update={"end": 0.5 + footage})
    small, large = app.cutter.picture(shot, frames, clips, (96, 168)), app.cutter.picture(shot, frames, clips, (270, 480))
    assert (probe(small).frames, probe(large).frames) == (frames, frames)
    assert probe(large).duration == pytest.approx(frames / 30, abs=0.001)
    assert (probe(large).width, probe(large).height) == (270, 480)
    before = large.stat().st_mtime_ns
    assert app.cutter.picture(shot, frames, clips, (270, 480)).stat().st_mtime_ns == before, "a finished shot is drawn only once"


def test_the_flat_look_removes_soft_shading_and_keeps_edges():
    ramp = np.linspace(60, 120, 200) + np.random.default_rng(1).normal(0, 6, (120, 200))  # soft shading with grain ...
    ramp[:, 100:] += 90  # ... and one hard edge
    picture = np.repeat(np.clip(ramp, 0, 255).astype(np.uint8)[..., None], 3, axis=2)
    flat = flatten(picture, 5)[20:-20, :, 0].astype(float)
    grain = np.abs(np.diff(flat[:, 10:90], axis=1)).mean() / np.abs(np.diff(ramp[20:-20, 10:90], axis=1)).mean()
    assert grain < 0.2
    assert (flat[:, 104:108].mean() - flat[:, 92:96].mean()) > 80


def test_the_clear_look_keeps_small_faces_and_draws_crisp_lines_without_rims():
    small = np.full((192, 108, 3), (90, 120, 180), np.uint8)  # skin
    small[:, 60:] = (120, 60, 30)  # night
    small[90:92, 20:30] = small[90:92, 36:46] = (20, 25, 40)  # the closed eyes of a small face: two thin lines
    large = view(small, [(0, 0, 0, 1)], 0, (270, 480))
    done = clear(large).astype(float).mean(axis=2)
    assert done[227, 62] < 0.5 * done[200, 62], "the eyes are still there"
    edge = done[60, 130:172]
    assert np.abs(np.diff(edge)).max() > 1.3 * np.abs(np.diff(large[60, 130:172].astype(float).mean(axis=1))).max(), "crisper than only enlarged"
    enlarged = glow(large)[60, 130:172].astype(float).mean(axis=1)
    assert edge.max() < enlarged.max() + 4 and edge.min() > enlarged.min() - 4, "no new bright or dark rims"


def test_compression_squares_disappear_and_lines_stay():
    dark = np.kron(np.random.default_rng(4).integers(27, 33, (20, 20)), np.ones((8, 8))).astype(np.uint8)[..., None].repeat(3, 2)
    dark[:, 79:81] = 90
    done = clean(dark).astype(int)
    borders = [np.abs(np.diff(p[:, :70, 0].astype(int), axis=1))[:, 7::8].mean() for p in (done, dark)]
    assert borders[0] < 0.5 * borders[1], "the steps between the squares become soft slopes"
    assert done[:, 79:81].min() > 80


def test_a_part_is_enlarged_to_the_size_of_the_video_and_fills_it():
    picture = np.zeros((1344, 768, 3), np.uint8)
    picture[:, 384:] = 200
    seen = view(picture, [(0, 0, 0, 1)], 0, (1080, 1920))[..., 0]
    assert seen.shape == (1920, 1080) and seen[:, 545:].min() > 190 and seen[:, :535].max() < 10, "the middle stays in the middle"
    assert view(picture, [(0, 0.5, 0.2, 0.5)], 0, (1080, 1920)).min() > 190


def test_more_light_lifts_the_middle_and_keeps_black_and_white():
    row = np.uint8([[[0, 0, 0], [16, 16, 16], [30, 90, 180], [255, 255, 255]]])
    black, dark, middle, white = lighten(row, 1.4)[0].astype(float)
    assert black.max() == 0 and white.min() >= 254 and abs(dark - 16).max() <= 1
    assert middle.mean() > 110 and middle.argmax() == 2  # brighter, still the same colour
    assert np.ptp(middle) / middle.max() < 150 / 180  # but calmer


def test_held_drawings_change_twelve_times_a_second_and_the_background_stays_still():
    rng, hold = np.random.default_rng(2), HeldDrawings(12, 24)
    shown, news = [], 0
    for frame in range(24):
        picture = np.clip(np.full((90, 120, 3), 110.0) + rng.normal(0, 3, (90, 120, 3)), 0, 255).astype(np.uint8)  # shimmer everywhere ...
        cv2.circle(picture, (20 + 3 * frame, 45), 10, (230, 230, 230), -1)  # ... and one thing that moves
        still, new = hold(picture, frame)
        shown.append(still.astype(int))
        news += new
    assert news == 12
    assert np.array_equal(shown[4], shown[5]) and not np.array_equal(shown[5], shown[6])
    assert np.array_equal(shown[0][:20], shown[-1][:20]), "where nothing moves, the first drawing stays"
    assert shown[-1][45, 20 + 3 * 22].mean() > 200, "what moves is drawn anew"


def test_the_camera_shows_a_part_and_glides_to_the_whole_picture():
    picture = np.zeros((100, 60, 3), np.uint8)
    picture[:50, :30] = 200  # the upper left quarter
    camera = [(0.5, 0.0, 0.0, 0.5), (1.5, 0.0, 0.0, 1.0)]
    seen = [view(picture, camera, t)[..., 0].mean() / 200 for t in (0, 0.5, 1.0, 1.5, 9)]
    assert seen == pytest.approx([1, 1, 1 / 0.75 ** 2 / 4, 0.25, 0.25], abs=0.03)


@pytest.mark.render
@pytest.mark.parametrize("change", [{"look": "flat_close"}, {"camera": [(0, 0.2, 0.1, 0.6)]}, {"look": "flat_wide", "camera": [(0, 0, 0, 0.7), (0.5, 0, 0, 1)]},
                                    {"look": "clear", "drawings": 12}, {"light": 1.4}])
def test_look_and_camera_keep_the_length_of_the_shot(app, clips, change):
    shot = Film.model_validate(small_film()).shots[0]
    plain, styled = (app.cutter.picture(s, 38, clips, (270, 480)) for s in (shot, FilmShot.model_validate({**shot.model_dump(), **change})))
    assert (probe(styled).frames, probe(styled).duration) == (38, probe(plain).duration)
    assert styled.read_bytes() != plain.read_bytes()
    assert not list(styled.parent.glob("*.look.mp4")), "the unfinished clip is removed"


@pytest.mark.render
@pytest.mark.parametrize(("up", "row"), [(0, 230), (0.25, 110)])
def test_a_card_appears_softly_over_the_end(app, clips, tmp_path, up, row):
    card = np.zeros((480, 270, 4), np.uint8)
    card[200:280, 60:210] = (0, 0, 255, 255)  # a red field on a transparent background
    cv2.imwrite(str(clips / "card.png"), card)
    film = Film.model_validate(small_film(cards=[{"file": "card.png", "shot": "two", "at": 0.3, "seconds": 0.64, "fade": 0.3, "up": up}]))
    target = tmp_path / "card.mp4"
    app.cutter.cut(film, clips, target, "draft")
    assert probe(target).frames == round(2.25 * 30), "a card must not make the film longer"
    video, reds = cv2.VideoCapture(str(target)), []
    while (frame := video.read())[0]:
        reds.append(bool(np.all(np.abs(frame[1][row:row + 20, 100:170].astype(int) - (0, 0, 255)).mean((0, 1)) < 25)))
    begin = round((1.25 + 0.3 + 0.3) * 30)
    assert not any(reds[:begin - 6]) and all(reds[begin + 2:])
    assert (CARDS / "har_har_mahadev.png").is_file()
    with pytest.raises(InputError, match="missing"):
        app.cutter.cut(film.model_copy(update={"cards": [film.cards[0].model_copy(update={"file": "none.png"})]}), clips, target, "draft")


@pytest.mark.render
def test_clips_become_a_finished_video(app, clips, monkeypatch, capsys):
    film, target = clips / "film.yaml", clips / "out" / "film.mp4"
    film.write_text(yaml.safe_dump(small_film(), allow_unicode=True), encoding="utf-8")
    monkeypatch.setattr("src.main.build_app", lambda settings: app)
    assert main(["cut", str(film), "--clips", str(clips), "--output", str(target), "--quality", "draft"]) == 0, capsys.readouterr().err
    info = probe(target)
    assert (info.width, info.height, info.fps, info.video_codec, info.audio_codec) == (270, 480, 30, "h264", "aac")
    assert info.frames == round(2.25 * 30)
    assert decode_errors(target) == ""
    record = json.loads(target.with_suffix(".json").read_text(encoding="utf-8"))
    assert record["loudness_lufs"] == pytest.approx(-14, abs=1.5)
    assert all(credit["licence"] for credit in record["sounds"] + record["music"])
    assert "प्रभु" in target.with_suffix(".srt").read_text(encoding="utf-8")
    sound = read_audio(target, RATE)[:, 0]
    tone = np.abs(np.fft.rfft(sound[:RATE] * np.hanning(RATE)))
    assert tone[995:1006].max() < tone[325:336].max() / 5, "the clip's own sound must not be in the video, the music must"
