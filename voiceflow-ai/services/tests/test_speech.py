import io

import av
import httpx
import numpy as np
import pytest

from voiceflow_ai.providers import AiError
from voiceflow_stt import BadAudio, FasterWhisper, OpenAiTranscriber, decode, transcribe
from voiceflow_stt.audio import has_speech, split, to_wav

from .conftest import FakeStt, tone


def encode(samples, fmt, codec, rate):
    buf = io.BytesIO()
    with av.open(buf, "w", format=fmt) as f:
        s = f.add_stream(codec, rate=rate, layout="mono")
        r = av.AudioResampler(format=s.codec_context.format.name, layout="mono", rate=rate, frame_size=s.codec_context.frame_size or 1024)
        frame = av.AudioFrame.from_ndarray(samples.reshape(1, -1), format="s16", layout="mono")
        frame.sample_rate = 16_000
        for part in [*r.resample(frame), *r.resample(None)]:
            f.mux(s.encode(part))
        f.mux(s.encode(None))
    return buf.getvalue()


@pytest.mark.parametrize(
    ("fmt", "codec", "rate"),
    [("wav", "pcm_s16le", 44_100), ("mp3", "libmp3lame", 44_100), ("webm", "libopus", 48_000), ("ipod", "aac", 44_100)],
)
def test_reads_common_formats(fmt, codec, rate):
    out = decode(encode(tone(2), fmt, codec, rate), 60)
    assert out.dtype == np.int16 and abs(len(out) / 16_000 - 2) < 0.15 and has_speech(out)


@pytest.mark.parametrize("data", [b"", b"MZ this is a program", b"RIFF\x00\x00\x00\x00WAVE", to_wav(np.zeros(0, np.int16))])
def test_refuses_what_is_not_audio(data):
    with pytest.raises(BadAudio):
        decode(data, 60)


def test_stops_at_the_length_limit():
    with pytest.raises(BadAudio, match="longer than the limit of 1 minutes"):
        decode(to_wav(np.zeros(61 * 16_000, np.int16)), 60)


def test_silence_is_never_sent():
    stt = FakeStt()
    with pytest.raises(BadAudio, match="No speech"):
        transcribe(stt, np.random.default_rng(0).normal(0, 20, 48_000).astype(np.int16), None, None)
    assert not stt.calls


def test_long_audio_is_cut_in_quiet_moments_and_keeps_its_times():
    samples = tone(50)
    parts = split(samples, 20)
    assert np.array_equal(np.concatenate([p for _, p in parts]), samples) and all(len(p) <= 20 * 16_000 for _, p in parts)
    for (_, a), (_, b) in zip(parts, parts[1:], strict=False):
        assert np.abs(np.r_[a[-800:], b[:800]]).max() < 1000
    stt = FakeStt()
    stt.max_seconds = 20
    out = transcribe(stt, samples, None, "Priya")
    assert [s.start_ms for s in out.segments] == [ms for ms, _ in parts]
    # The language that was heard first is used for the rest.
    assert stt.calls[1][1:] == ("en", "Priya")


def openai(answer, model="whisper-1"):
    seen = []
    client = httpx.Client(transport=httpx.MockTransport(lambda r: (seen.append(r.read()), answer)[1]))
    return OpenAiTranscriber("Provider", "https://stt.example/v1/", "sk-secret", model, client), seen


def test_openai_request_and_answer():
    answer = httpx.Response(200, json={"text": "नमस्ते", "language": "hindi", "segments": [{"start": 0.5, "end": 1.25, "text": " नमस्ते"}]})
    stt, seen = openai(answer)
    out = transcribe(stt, tone(2), None, "Priya")
    assert (out.text, out.language, out.segments[0].start_ms) == ("नमस्ते", "hi", 500)
    assert b"verbose_json" in seen[0] and b"Priya" in seen[0] and b"RIFF" in seen[0]
    stt, seen = openai(httpx.Response(200, json={"text": "hi"}), "gpt-4o-transcribe")
    assert transcribe(stt, tone(2), "en", None).segments == [] and b"verbose_json" not in seen[0]


def test_openai_failures(monkeypatch):
    monkeypatch.setattr("time.sleep", lambda _: None)
    for answer, code in [
        (httpx.Response(401), "provider_auth"),
        (httpx.Response(200, text="?"), "provider_error"),
        (httpx.Response(503), "provider_error"),
    ]:
        with pytest.raises(AiError) as e:
            transcribe(openai(answer)[0], tone(2), None, None)
        assert e.value.code == code


def test_local_whisper_is_loaded_once_and_only_when_needed():
    from types import SimpleNamespace as N

    loads = []
    model = N(transcribe=lambda audio, **kw: (iter([N(start=0, end=1, text=" hello")]), N(language="en")))
    stt = FasterWhisper("small", lambda name: loads.append(name) or model)
    assert not loads
    assert transcribe(stt, tone(2), None, None).text == transcribe(stt, tone(2), None, None).text == "hello"
    assert loads == ["small"]
