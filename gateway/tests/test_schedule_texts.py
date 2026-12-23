"""The Gateway's own texts: none missing in a language, and named as the app names them."""

import json
from datetime import datetime
from pathlib import Path
from string import Formatter

import pytest

from rimpo_gateway.schedule_texts import LANGUAGES, TEXTS, people_line, until_text

LOCALES = Path(__file__).parents[2] / "public" / "locales"
MORNING = datetime(2026, 1, 5, 9, 0)


def flat(texts) -> list[str]:
    return [
        text
        for value in texts
        for text in (value if isinstance(value, tuple) else [value])
    ]


def placeholders(text: str) -> set[str]:
    return {name for _, name, _, _ in Formatter().parse(text) if name is not None}


def test_every_language_of_the_app_is_there():
    assert (
        set(TEXTS) == set(LANGUAGES) == {file.stem for file in LOCALES.glob("*.json")}
    )


@pytest.mark.parametrize("language", LANGUAGES)
def test_no_text_or_placeholder_is_missing(language):
    texts, english = TEXTS[language], TEXTS["en"]
    for name, text, original in zip(
        english._fields, map(flat, zip(texts)), map(flat, zip(english)), strict=True
    ):
        assert all(text), name
        if name == "time_on_day":
            # A month has a name in English and a number elsewhere.
            assert {"time", "day"} < placeholders(text[0])
            assert placeholders(text[0]) & {"month", "month_name"}
            continue
        assert [*map(placeholders, text)] == [*map(placeholders, original)], name
        if language != "en" and name != "separator":
            assert text != original, name


@pytest.mark.parametrize("language", LANGUAGES)
def test_the_owner_finds_the_section_under_the_name_it_has_in_the_app(language):
    app = json.loads((LOCALES / f"{language}.json").read_text(encoding="utf-8"))
    assert app["Schedules"]["title"] in TEXTS[language].paused


@pytest.mark.parametrize(
    ("language", "one", "two"),
    [
        ("en", "Didn’t answer (1): Bob", "Didn’t answer (2): Ana, Bob"),
        ("pt-BR", "Não respondeu (1): Bob", "Não responderam (2): Ana, Bob"),
        (
            "de",
            "Hat nicht geantwortet (1): Bob",
            "Haben nicht geantwortet (2): Ana, Bob",
        ),
        ("ru", "Нет ответа (1): Bob", "Нет ответа (2): Ana, Bob"),
        ("ja", "回答なし（1人）：Bob", "回答なし（2人）：Ana、Bob"),
    ],
)
def test_one_person_and_more_read_right(language, one, two):
    forms = TEXTS[language].missing
    assert people_line(language, forms, ["Bob"]) == one
    assert people_line(language, forms, ["Bob", "Ana"]) == two


@pytest.mark.parametrize(
    ("language", "tomorrow"),
    [
        ("en", "01:30 on 6 January"),
        ("pt-BR", "6/1 às 01:30"),
        ("de", "6.1., 01:30 Uhr"),
        ("ru", "01:30 6.01"),
        ("zh-CN", "1月6日 01:30"),
    ],
)
def test_the_day_is_only_said_when_it_is_another(language, tomorrow):
    assert until_text(language, MORNING.replace(hour=11), MORNING) == "11:00"
    late = MORNING.replace(day=6, hour=1, minute=30)
    assert until_text(language, late, MORNING) == tomorrow


def test_braces_in_a_name_are_only_a_name():
    line = people_line("en", TEXTS["en"].answered, ["{owner}", "{0.__class__}"])
    assert line == "Answered (2): {0.__class__}, {owner}"
