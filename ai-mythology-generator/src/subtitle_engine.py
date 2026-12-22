"""Subtitles: an SRT file for upload and a styled ASS file that is burned into the video."""

import logging
import re
import unicodedata
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

from fontTools.ttLib import TTFont

from src.assets import AssetStore, fingerprint
from src.config import Settings
from src.errors import InputError
from src.models import Asset, AssetKind, JobConfig, Story, Timeline

logger = logging.getLogger(__name__)

MIN_CUE_SECONDS = 0.7
TITLE_SECONDS = 2.4
CTA_SECONDS = 2.6


@dataclass
class Cue:
    start: float
    end: float
    lines: list[str]


@lru_cache(maxsize=4)
def _font_characters(path: Path) -> frozenset[int]:
    if not path.exists():
        raise InputError(f"The subtitle font is missing: {path}")
    with TTFont(path) as font:
        return frozenset(font.getBestCmap())


def missing_glyphs(text: str, font: Path) -> set[str]:
    supported = _font_characters(font)
    return {c for c in text if not c.isspace() and unicodedata.category(c) != "Cf" and ord(c) not in supported}


def clean_text(text: str) -> str:
    """Normalise punctuation spacing and remove anything ASS would treat as markup."""
    text = re.sub(r"[{}\\]", "", text)
    text = re.sub(r"\s+", " ", text).strip()
    return re.sub(r"\s+([।॥,.!?;:])", r"\1", text)


def visible_length(text: str) -> int:
    """Characters that take up width; Devanagari vowel signs mostly stack on their consonant."""
    return sum(unicodedata.category(c) not in ("Mn", "Cf") for c in text)


def wrap(text: str, width: int) -> list[str]:
    lines, current = [], ""
    for word in text.split():
        candidate = f"{current} {word}".strip()
        if current and visible_length(candidate) > width:
            lines.append(current)
            current = word
        else:
            current = candidate
    return [*lines, current] if current else lines


def balance(text: str, width: int) -> list[str]:
    """Wrap to as few lines as possible, then even them out so no line is left with a single word."""
    lines = wrap(text, width)
    for narrower in range(width - 1, width // 2, -1):
        attempt = wrap(text, narrower)
        if len(attempt) != len(lines):
            break
        lines = attempt
    return lines


class SubtitleEngine:
    def __init__(self, settings: Settings, store: AssetStore):
        self.settings = settings
        self.store = store

    def cues(self, timeline: Timeline) -> list[Cue]:
        style = self.settings.subtitles
        cues: list[Cue] = []
        for entry in timeline.entries:
            for segment in entry.segments:
                chunks = self._chunks(clean_text(segment.text), style.max_chars_per_line, style.max_lines)
                weights = [max(1, visible_length(c)) for c in chunks]
                clock = entry.narration_start + segment.start
                rate = (segment.end - segment.start) / sum(weights)
                for chunk, weight in zip(chunks, weights, strict=True):
                    cues.append(Cue(clock, clock + weight * rate, balance(chunk, style.max_chars_per_line)))
                    clock += weight * rate
        for cue, following in zip(cues, [*cues[1:], None], strict=True):
            # Hold briefly so the last word can be read, but never overlap the next cue.
            limit = following.start if following else timeline.duration
            cue.end = min(max(cue.end + 0.12, cue.start + MIN_CUE_SECONDS), limit)
        return cues

    @staticmethod
    def _chunks(text: str, width: int, max_lines: int) -> list[str]:
        """Split a sentence into cues of at most `max_lines` lines, preferring to break at commas."""
        if len(wrap(text, width)) <= max_lines:
            return [text]
        clauses = [c.strip() for c in re.findall(r"[^,;:]+[,;:]?", text) if c.strip()]
        chunks: list[str] = []
        for clause in clauses:
            if chunks and len(wrap(f"{chunks[-1]} {clause}", width)) <= max_lines:
                chunks[-1] = f"{chunks[-1]} {clause}"
                continue
            lines = wrap(clause, width)
            if len(lines) <= max_lines:
                chunks.append(clause)
                continue
            count = -(-len(lines) // max_lines)
            words = clause.split()
            per_chunk = -(-len(words) // count)
            chunks += [" ".join(words[i:i + per_chunk]) for i in range(0, len(words), per_chunk)]
        return chunks

    def check_text(self, text: str) -> None:
        """Refuse characters the font has no shape for; they would show up as empty boxes."""
        unsupported = missing_glyphs(clean_text(text), self.settings.font_path)
        if unsupported:
            raise InputError(f"The subtitle font cannot show: {' '.join(sorted(unsupported))}. Remove them from the script.")

    def build(self, job_id: str, timeline: Timeline, story: Story, config: JobConfig) -> tuple[Asset, Asset]:
        """Write the SRT and ASS files and return their assets."""
        cues = self.cues(timeline)
        self.check_text("".join(line for cue in cues for line in cue.lines) + story.title + story.call_to_action)
        directory = self.store.directory("subtitles", job_id)
        key = fingerprint(timeline.model_dump(), story.title, story.call_to_action, config.show_title, config.show_cta,
                          config.burn_subtitles, self.settings.subtitles.model_dump())
        srt, ass = directory / "subtitles.srt", directory / "subtitles.ass"
        srt.write_text(self.srt(cues), encoding="utf-8")
        ass.write_text(self.ass(cues if config.burn_subtitles else [], timeline, story, config), encoding="utf-8")
        meta = {"cues": len(cues), "language": story.language}
        return (self.store.register(job_id, AssetKind.SUBTITLES_SRT, srt, key, "subtitles", meta=meta),
                self.store.register(job_id, AssetKind.SUBTITLES_ASS, ass, key, "subtitles", meta=meta))

    @staticmethod
    def srt(cues: list[Cue]) -> str:
        def stamp(seconds: float) -> str:
            ms = round(seconds * 1000)
            return f"{ms // 3600000:02d}:{ms // 60000 % 60:02d}:{ms // 1000 % 60:02d},{ms % 1000:03d}"

        return "\n".join(f"{i}\n{stamp(c.start)} --> {stamp(c.end)}\n" + "\n".join(c.lines) + "\n"
                         for i, c in enumerate(cues, 1))

    def ass(self, cues: list[Cue], timeline: Timeline, story: Story, config: JobConfig) -> str:
        s = self.settings.subtitles
        title_size, cta_size = round(s.font_size * 1.35), round(s.font_size * 1.05)
        header = f"""[Script Info]
ScriptType: v4.00+
PlayResX: 1080
PlayResY: 1920
WrapStyle: 2
ScaledBorderAndShadow: yes
Language: {story.language}

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Narration,{s.font_name},{s.font_size},&H00FFFFFF,&H00FFFFFF,&H00141018,&H96000000,-1,0,0,0,100,100,0,0,1,6,3,2,{s.margin_side},{s.margin_side},{s.margin_bottom},1
Style: Title,{s.font_name},{title_size},&H0078D2FF,&H0078D2FF,&H00141430,&H96000000,-1,0,0,0,100,100,0,0,1,7,4,8,{s.margin_side},{s.margin_side},250,1
Style: Cta,{s.font_name},{cta_size},&H0078D2FF,&H0078D2FF,&H00141430,&H96000000,-1,0,0,0,100,100,0,0,1,6,3,8,{s.margin_side},{s.margin_side},270,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""

        def stamp(seconds: float) -> str:
            cs = round(seconds * 100)
            return f"{cs // 360000}:{cs // 6000 % 60:02d}:{cs // 100 % 60:02d}.{cs % 100:02d}"

        def event(style: str, start: float, end: float, lines: list[str], effect: str = "", layer: int = 0) -> str:
            return f"Dialogue: {layer},{stamp(start)},{stamp(end)},{style},,0,0,0,,{effect}" + r"\N".join(lines)

        events = [event("Narration", c.start, c.end, c.lines, r"{\fad(80,60)}") for c in cues]
        if config.show_title:  # visible from the very first frame: the hook has to land immediately
            events.append(event("Title", 0, TITLE_SECONDS, balance(clean_text(story.title), 15), r"{\fad(0,350)}", 1))
        if config.show_cta:
            end = timeline.duration
            events.append(event("Cta", end - CTA_SECONDS, end, balance(clean_text(story.call_to_action), 20),
                                r"{\fad(350,0)}", 1))
        return header + "\n".join(events) + "\n"
