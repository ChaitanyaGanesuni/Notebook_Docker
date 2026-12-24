"""Finds numbers, dates and names in a result that the speaker did not say.

A port of crates/vf-core/src/transform/fidelity.rs. Both must pass packages/shared/fidelity_cases.json.
"""

import re
from functools import cache

from .catalog import shared_dir

DATE_WORDS = frozenset(
    "monday tuesday wednesday thursday friday saturday sunday january february march april june july august september "
    "october november december tomorrow yesterday today tonight".split()
)
FORMAT_WORDS = frozenset(
    "i hi hello dear team regards thanks thank subject best kind sincerely all everyone sir madam owner due not provided "
    "critical high medium low api ok".split()
)
SMALL = {
    w: n
    for n, names in enumerate(
        "zero|one first|two second|three third|four fourth|five fifth|six sixth|seven seventh|eight eighth|nine ninth|ten tenth|eleven|"
        "twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen".split("|")
    )
    for w in names.split()
} | {w: 20 + 10 * n for n, w in enumerate("twenty thirty forty fifty sixty seventy eighty ninety".split())}
SCALES = {
    "hundred": 100,
    "thousand": 1_000,
    "lakh": 100_000,
    "lakhs": 100_000,
    "million": 1_000_000,
    "crore": 10_000_000,
    "crores": 10_000_000,
}
# "Hundred", "thousand" and larger in Hindi and Telugu.
INDIC_SCALES = ("सौ", "हज़ार", "हजार", "लाख", "करोड़", "వంద", "వేల", "వేలు", "వెయ్యి", "లక్ష", "కోట్ల", "కోటి")
# As stems. Short words, corrections and spoken commands such as "new paragraph" may go.
COMMANDS = frozenset(("head", "paragraph", "bullet", "point", "actually", "basically", "sorry", "lik", "know", "mean"))
SENTENCE_END = (".", "?", "!", ":", '"', "”")


@cache
def _english() -> frozenset[str]:
    return frozenset((shared_dir() / "words_en.txt").read_text(encoding="utf-8").splitlines())


def is_english_word(w: str) -> bool:
    return w in _english() or (w.endswith("s") and w[:-1] in _english())


def unsupported(source: str, output: str, translated: bool) -> list[str]:
    src = [_owner(w.lower()) for w in _words(source)]
    src_set, src_stems, src_joined = set(src), {_stem(w) for w in src}, "".join(src)
    src_numbers = _numbers(src)
    # Names change script or spelling in translation, so only numbers can be compared.
    compare_names = not translated and all(ord(c) < 0x250 for c in source if c.isalpha())

    # Number words are read in English only. In other languages "दस" becomes "10" rightly, so small numbers
    # are not questioned there, nor larger ones when the speaker used such words.
    scale_words = any(w in source for w in INDIC_SCALES)

    def may_be_words(digits: str) -> bool:
        return not compare_names and (scale_words or (digits.isdigit() and int(digits) <= 100))

    found: list[str] = []

    def report(w: str) -> None:
        if w not in found:
            found.append(w)

    for line in map(str.strip, output.splitlines()):
        heading = line.startswith("#") or (line.startswith("**") and line.rstrip(":").endswith("**"))
        subject = line.lower().startswith("subject:")
        body = _strip_list_marker(line)
        title_case = _is_title_case(body)
        sentence_start = True
        for raw in body.split():
            w = _trim(raw)
            if not w:
                continue
            lower = w.lower()
            base = _owner(lower)
            capital = w[0].isupper()
            if any(c.isnumeric() for c in w):
                digits = _digits(w)
                if digits not in src_numbers and not may_be_words(digits) and lower.replace(",", "").replace("-", "") not in src_joined:
                    report(w)
            elif base in DATE_WORDS and not (base == "march" and not capital):
                if compare_names and base not in src_set:
                    report(w)
            elif compare_names and capital and not sentence_start and not heading and not subject:
                known = (
                    base in src_set
                    or _stem(base) in src_stems
                    or (title_case and is_english_word(base))
                    or base in FORMAT_WORDS
                    or re.sub(r"[-.']", "", base) in src_joined
                )
                if not known:
                    report(w)
            sentence_start = raw.endswith(SENTENCE_END)
    return found


def _owner(w: str) -> str:
    """Turns “priya's” into “priya”."""
    return re.sub(r"['’]s$", "", w)


def keeps_own_words(source: str, output: str) -> bool:
    """Whether a cleaned-up text is still the speaker's own words, and not a reply to them or a new composition."""
    src, out = ([w.lower() for w in _words(s)] for s in (source, output))
    stems, numbers = set(map(_stem, src)), _numbers(src)
    new = sum(_stem(w) not in stems and _digits(w) not in numbers for w in out)
    # Grammar fixes change a few words, so a few are always allowed.
    return len(out) <= len(src) * 13 // 10 + 3 and new <= 2 + len(out) * 3 // 10


def leaves_out(source: str, output: str) -> bool:
    """Whether a noticeable part of what was said is absent from a text that should keep all of it."""

    def long(s: str) -> set[str]:
        return {_stem(w) for w in map(str.lower, _words(s)) if len(w) > 3} - COMMANDS

    said, kept = long(source), long(output)
    absent = sum(w not in kept and not _numbers([w]) for w in said)
    return absent >= 4 and absent * 4 > len(said)


def _trim(w: str) -> str:
    start, end = 0, len(w)
    while start < end and not w[start].isalnum():
        start += 1
    while end > start and not w[end - 1].isalnum():
        end -= 1
    return w[start:end]


def _words(s: str) -> list[str]:
    return [t for t in map(_trim, re.split(r"[\s\-/]", s)) if t]


def _stem(w: str) -> str:
    for ending in ("ing", "ed", "es", "s", "e"):
        if w.endswith(ending) and len(w) - len(ending) >= 3:
            return w[: -len(ending)]
    return w


def _is_title_case(line: str) -> bool:
    w = [x for x in _words(line) if len(x) > 3 and x[0].isalpha()]
    return len(w) >= 2 and sum(x[0].isupper() for x in w) * 10 >= len(w) * 7


def _strip_list_marker(line: str) -> str:
    line = line.lstrip("-*•# ")
    for box in ("[ ]", "[x]"):
        while line.startswith(box):
            line = line[len(box) :]
    line = line.lstrip()
    m = re.match(r"[0-9]{1,2}[.)] +", line)
    return line[m.end() :] if m else line


def _digits(w: str) -> str:
    return "".join(str(int(c)) for c in w if c in "0123456789" or "\u0966" <= c <= "\u096f" or "\u0c66" <= c <= "\u0c6f")


def _numbers(src: list[str]) -> set[str]:
    """Every number the source states, in digits or in English words."""
    out = {d for d in map(_digits, src) if d}
    total, current, active = 0, 0, False
    for w in [*src, ""]:
        n = SMALL.get(w, int(w) if w.isascii() and w.isdigit() else None)
        scale = SCALES.get(w, 0)
        if n is not None:
            # "two five" is two numbers; "twenty five" is one.
            joins = (current % 10 == 0 and n < 10 and current != 0) or current == 0 or (current >= 100 and current % 100 == 0)
            if active and not joins:
                out.add(str(total + current))
                total = current = 0
            current += n
            out.add(str(n))
            active = True
        elif scale == 100 and active:
            current = max(current, 1) * 100
        elif scale > 100 and active:
            total += max(current, 1) * scale
            current = 0
        elif w == "and" and active:
            pass
        else:
            if active:
                out.add(str(total + current))
            total, current, active = 0, 0, False
    return out
