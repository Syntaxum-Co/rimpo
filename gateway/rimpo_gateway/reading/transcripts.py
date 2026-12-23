"""A meeting transcript as numbered lines: plain text, WebVTT or SubRip."""

import re
from html import unescape

from ..visible_text import visible

# What the web proxy in deploy/ lets through, with room for the rest of the request.
MAX_TRANSCRIPT_BYTES = 200_000
MAX_TRANSCRIPT_CHARACTERS = 100_000
# A passage someone can read at a glance.
MAX_LINE = 500

TIMING = re.compile(r"^\s*(?:\d+:)?\d{1,2}:\d{2}[.,]\d{1,3}\s+-->\s")
VOICE = re.compile(r"<v(?:\.[^\s>]*)?\s+([^>]+)>")
TAG = re.compile(r"</?[A-Za-z0-9][^>]*>")
SPEAKER = re.compile(r"^([^:]{1,60}):\s")
SENTENCE_END = tuple(".?!…。？！")


def one_line(text: str) -> str:
    return " ".join(visible(text).split())


def cue_texts(text: str) -> list[str]:
    """What each cue says, without numbers, times, styles and notes."""
    cues = []
    for block in re.split(r"\n\s*\n", text.replace("\r\n", "\n").replace("\r", "\n")):
        lines = block.split("\n")
        timing = next((i for i, line in enumerate(lines) if TIMING.match(line)), None)
        if timing is None:
            continue
        said = " ".join(lines[timing + 1 :])
        said = VOICE.sub(lambda match: f"{match[1].strip()}: ", said, count=1)
        if said := one_line(unescape(TAG.sub("", said))):
            cues.append(said)
    return cues


def join_cues(cues: list[str]) -> list[str]:
    """Cues break sentences where the screen ends. Put those of one speaker together."""
    lines: list[str] = []
    speaker = None
    for cue in cues:
        match = SPEAKER.match(cue)
        name = match[1] if match else None
        said = cue[match.end() :] if match else cue
        if (
            lines
            and name in (None, speaker)
            and not lines[-1].endswith(SENTENCE_END)
            and len(lines[-1]) + len(said) < MAX_LINE
        ):
            lines[-1] += f" {said}"
            continue
        if name:
            speaker = name
        lines.append(cue)
    return lines


def split_long(line: str) -> list[str]:
    parts = []
    while len(line) > MAX_LINE:
        cut = line.rfind(" ", 1, MAX_LINE) + 1 or MAX_LINE
        parts.append(line[:cut].strip())
        line = line[cut:]
    return [*parts, line]


def read_transcript(text: str) -> list[str]:
    """The lines of a transcript, in order. Empty if nobody says anything in it."""
    text = text.removeprefix("\ufeff")
    if text.startswith("WEBVTT") or any(map(TIMING.match, text.splitlines())):
        lines = join_cues(cue_texts(text))
    else:
        lines = [one_line(line) for line in text.splitlines()]
    return [part for line in lines if line for part in split_long(line)]
