"""Text an approver can check: nothing in it that a screen would not show."""

import re
import unicodedata

from pydantic import JsonValue

# Blank, although Unicode files them under letters and marks.
BLANK = frozenset("\u034f\u115f\u1160\u17b4\u17b5\u2800\u3164\uffa0")
# Part of emoji and of some scripts, so they stay where they join something.
JOINERS = "\u200c\u200d\ufe0e\ufe0f"
STRAY_JOINERS = re.compile(
    rf"(?:^|(?<=\s))[{JOINERS}]+|(?<=[{JOINERS}]{{2}})[{JOINERS}]+"
)


def hidden(character: str) -> bool:
    code = ord(character)
    return (
        character in BLANK
        or 0xFE00 <= code <= 0xFE0F
        or 0xE0100 <= code <= 0xE01EF
        # Control, format, surrogate, private and unassigned; line and paragraph
        # separators.
        or unicodedata.category(character) in ("Cc", "Cf", "Cs", "Co", "Cn", "Zl", "Zp")
    )


def visible(text: str) -> str:
    """The text without characters that could carry something past a reader."""
    text = text.replace("\r\n", "\n").replace("\r", "\n")
    kept = (c for c in text if c in "\n\t" or c in JOINERS or not hidden(c))
    return STRAY_JOINERS.sub("", "".join(kept))


def visible_json(value: JsonValue) -> JsonValue:
    if isinstance(value, dict):
        return {visible(key): visible_json(item) for key, item in value.items()}
    if isinstance(value, list):
        return [visible_json(item) for item in value]
    return visible(value) if isinstance(value, str) else value
