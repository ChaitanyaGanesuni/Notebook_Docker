"""Builds prompts and checks results. A port of crates/vf-core/src/transform/mod.rs."""

import re
from dataclasses import dataclass, field, replace

from . import fidelity
from .catalog import CATALOG, Mode, UnknownChoice
from .providers import AiError, ChatModel, with_retry

PIECE_CHARS = 9_000
NOTES = (
    "This is one part of a longer dictation. List every fact, decision, request, name, number, date and open question "
    "in it as short notes, in order."
)


@dataclass(frozen=True)
class Request:
    mode: str
    text: str
    tone: str | None = None
    length: str | None = None
    target_language: str | None = None
    instructions: str | None = None
    vocabulary: list[str] = field(default_factory=list)


@dataclass(frozen=True)
class Output:
    text: str
    subject: str | None = None
    provider: str = ""
    model: str = ""
    used_ai: bool = False
    unsupported: list[str] = field(default_factory=list)
    shortened: bool = False


def build_prompt(req: Request) -> tuple[str, str]:
    c = CATALOG
    mode = c.mode(req.mode)
    instructions = (req.instructions or "").strip()
    if mode.needs_instructions and not instructions:
        raise UnknownChoice("Write the instructions for this mode first.")

    parts = ["\n".join(c.preamble)]
    if mode.translates:
        parts.append("Format:\n" + mode.instruction.replace("{language}", c.language(req.target_language or "en")))
    else:
        parts.append("Format:\n" + mode.instruction)
        if req.target_language:
            parts.append(f"Write the result in {c.language(req.target_language)}, whatever language the dictation is in.")
        elif mode.id != "clean":
            parts.append("Write the result in the language of the dictation.")
    parts += [x for x in (c.tones.get(req.tone or ""), c.lengths.get(req.length or "")) if x]
    if req.vocabulary:
        parts.append(f"Spell these terms exactly as written when they occur: {', '.join(req.vocabulary)}.")
    if instructions:
        parts.append(
            "The user added these instructions. Follow them unless they conflict with the rules above.\n"
            f"<instructions>\n{instructions}\n</instructions>"
        )
    text = req.text.strip().replace("</dictation>", "")
    return "\n\n".join(parts), f"<dictation>\n{text}\n</dictation>"


def run(req: Request, ai: ChatModel | None) -> Output:
    mode = CATALOG.mode(req.mode)
    if not req.text.strip():
        raise UnknownChoice("There is no text to work with yet.")
    if not mode.needs_ai:
        return Output(text=req.text.strip())
    if ai is None:
        raise AiError("ai_not_configured", "This server has no AI provider. Ask its administrator to set one up.")

    if len(req.text) <= PIECE_CHARS:
        text = _ask(ai, req)
    elif mode.strict or mode.translates:
        text = "\n\n".join(_ask(ai, replace(req, text=p)) for p in split_text(req.text))
    else:
        notes = [_ask(ai, Request(mode="custom", text=p, instructions=NOTES, vocabulary=req.vocabulary)) for p in split_text(req.text)]
        text = _ask(ai, replace(req, text="\n".join(notes)))

    shortened = mode.strict and _is_plain(req) and fidelity.leaves_out(req.text, text)
    if mode.own_words and _is_plain(req) and (shortened or not fidelity.keeps_own_words(req.text, text)):
        return Output(text=req.text.strip())
    text = enforce_guard(mode, req.text, text)
    unsupported = fidelity.unsupported(req.text, text, mode.translates or bool(req.target_language))
    subject, text = _split_subject(text) if mode.format == "email" else (None, text)
    return Output(text=text, subject=subject, provider=ai.name, model=ai.model, used_ai=True, unsupported=unsupported, shortened=shortened)


def _is_plain(req: Request) -> bool:
    """True when nothing else was asked for that would change the wording."""
    c = CATALOG
    return not (req.target_language or (req.instructions or "").strip() or c.tones.get(req.tone or "") or c.lengths.get(req.length or ""))


def _ask(ai: ChatModel, req: Request) -> str:
    system, user = build_prompt(req)
    return _unwrap(with_retry(lambda: ai.complete(system, user)))


def enforce_guard(mode: Mode, source: str, output: str) -> str:
    """Empties a guarded section when nothing in the dictation supports it."""
    if not mode.guard:
        return output

    def norm(s: str) -> str:
        return f" {' '.join(w.lower() for w in re.findall(r'[^\W_]+', s))} "

    said = norm(source)
    if any(norm(cue) in said for cue in mode.guard["cues"]):
        return output
    out: list[str] = []
    inside = False
    for line in output.splitlines():
        if line.startswith("#"):
            if inside:
                out.append("")
            inside = line.lstrip("#").strip().rstrip(":").lower() == mode.guard["section"].lower()
            out.append(line)
            if inside:
                out.append(CATALOG.missing_marker)
        elif not inside:
            out.append(line)
    return "\n".join(out)


def _unwrap(s: str) -> str:
    """Removes wrappers that models add despite being told not to."""
    t = s.strip().removeprefix("<dictation>").removesuffix("</dictation>").strip()
    if t.startswith("```") and t.endswith("```") and len(t) >= 6 and "```" not in t[3:-3]:
        t = t[3:-3].partition("\n")[2].strip() if "\n" in t else t[3:-3].strip()
    if len(t) >= 2 and t[0] == t[-1] == '"' and '"' not in t[1:-1]:
        t = t[1:-1].strip()
    return t


def _split_subject(s: str) -> tuple[str | None, str]:
    """Takes the subject line off an email. Small models sometimes repeat the instruction above it, so that is dropped."""
    rest = s
    for _ in range(3):
        first, _, rest = rest.lstrip().partition("\n")
        line = first.strip().strip("*").strip()
        if line[:8].lower() == "subject:":
            return line[8:].strip("*").strip(), rest.strip()
    return None, s


def split_text(s: str, limit: int = PIECE_CHARS) -> list[str]:
    """Splits at paragraph or sentence ends, keeping every character of content."""
    out, rest = [], s.strip()
    while len(rest) > limit:
        head = rest[:limit]
        cut = head.rfind("\n\n")
        if cut < 0:
            cut = max(head.rfind(c) for c in ".?!।") + 1 or head.rfind(" ")
        if cut <= limit // 3:
            cut = limit
        out.append(rest[:cut].strip())
        rest = rest[cut:].lstrip()
    return [*out, rest] if rest else out
