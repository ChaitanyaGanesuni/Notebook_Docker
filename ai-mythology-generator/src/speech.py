"""Speech length estimates and sentence splitting, shared by planning, voice and subtitles."""

import re

from src.models import Language

# Non-space characters per second at normal speed, measured with the Piper hi_IN and en_US medium voices.
CHARS_PER_SECOND = {Language.HINDI: 9.0, Language.ENGLISH: 14.5}

_SENTENCE = re.compile(r"[^।॥.!?]+[।॥.!?]*[\"'”’]*")


def split_sentences(text: str) -> list[str]:
    return [s.strip() for s in _SENTENCE.findall(text) if re.search(r"\w", s)] or [text.strip()]


def estimate_seconds(text: str, language: Language, speed: float = 1.0, sentence_gap: float = 0.18) -> float:
    letters = sum(not c.isspace() for c in text)
    return letters / (CHARS_PER_SECOND[language] * speed) + sentence_gap * (len(split_sentences(text)) - 1)
