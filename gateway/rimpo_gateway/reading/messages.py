"""The messages someone missed: those that they and the agent can both read."""

from dataclasses import dataclass, field

from ..encryption import Device, Unreadable, Untrusted
from ..integrations import Matrix
from ..models import Agent
from .transcripts import one_line

MAX_MESSAGES = 200
MAX_CHARACTERS = 60_000
MAX_MESSAGE = 2000
# Reactions, edits and changes to the room are in the history too.
MAX_SCANNED = 800
PAGE = 100

TEXTS = ("m.text", "m.notice", "m.emote")
FILES = ("m.file", "m.image", "m.video", "m.audio")


@dataclass(frozen=True)
class Message:
    event_id: str
    sender: str
    ts: int
    text: str


@dataclass
class Missed:
    # Oldest first.
    messages: list[Message] = field(default_factory=list)
    # Where the reading started, so that the same history can be read again.
    start: str = ""
    # There are older ones after the reader's position that are not in here.
    limited: bool = False
    # Messages the reader can open and the agent can't.
    left_out: int = 0
    # Long messages of which only the beginning is in here.
    cut: int = 0


def relation_of(content: dict) -> dict:
    relation = content.get("m.relates_to")
    return relation if isinstance(relation, dict) else {}


def edit_of(event: dict, opened: dict) -> str | None:
    for content in (opened["content"], event["content"]):
        relation = relation_of(content)
        if relation.get("rel_type") == "m.replace":
            target = relation.get("event_id")
            return target if isinstance(target, str) else ""
    return None


def message_text(content: dict) -> str:
    """What a message says, or the name of its file."""
    body = content.get("body")
    if not isinstance(body, str):
        return ""
    kind = content.get("msgtype")
    if kind in FILES:
        return one_line(f"[{kind.removeprefix('m.')}] {body}")
    if kind not in TEXTS:
        return ""
    if "m.in_reply_to" in relation_of(content) and body.startswith("> <"):
        # Older clients repeat what a reply answers.
        body = body.partition("\n\n")[2] or body
    return one_line(body)


async def history(
    matrix: Matrix, room_id: str, since: str, start: str | None
) -> tuple[list[dict], bool, str]:
    """Events after `since`, newest first, and whether all of them are here."""
    events: list[dict] = []
    position = start
    while len(events) < MAX_SCANNED:
        page = await matrix.messages(room_id, position, PAGE)
        start = start or page["start"]
        for event in page["chunk"]:
            if event.get("event_id") == since:
                return events, True, start
            events.append(event)
        position = page.get("end")
        if not page["chunk"] or not position:
            break
    return events, False, start or ""


async def read_missed(
    agent: Agent,
    agent_matrix: Matrix,
    reader: Matrix,
    room_id: str,
    since: str,
    device: Device | None,
    start: str | None = None,
) -> Missed:
    """Each account asks the homeserver for itself, so nobody gets more than they see."""
    events, complete, start = await history(reader, room_id, since, start)
    own, _, _ = await history(agent_matrix, room_id, since, start)
    readable = {event.get("event_id"): event for event in own}
    missed = Missed(start=start, limited=not complete)
    edits: dict[tuple[str, str], dict] = {}
    size = 0
    for listed in events:
        kind = listed.get("type")
        if "state_key" in listed or not listed.get("content"):
            continue
        if kind != "m.room.encrypted" and kind != "m.room.message":
            continue
        event = readable.get(listed["event_id"])
        # In an encrypted room, one in the clear could be the homeserver's own.
        if (
            event is None
            or not event.get("content")
            or ((event.get("type") == "m.room.encrypted") != (device is not None))
        ):
            missed.left_out += 1
            continue
        opened = event
        if device is not None:
            sealed = {
                "room_id": room_id,
                **{
                    name: event[name]
                    for name in (
                        "type",
                        "content",
                        "sender",
                        "event_id",
                        "origin_server_ts",
                    )
                },
            }
            try:
                opened = await device.read(room_id, sealed, agent.encryption.devices)
            except (Unreadable, Untrusted):
                missed.left_out += 1
                continue
        content = opened.get("content")
        if opened.get("type") != "m.room.message" or not isinstance(content, dict):
            continue
        sender = event["sender"]
        target = edit_of(event, opened)
        if target is not None:
            new = content.get("m.new_content")
            if isinstance(new, dict):
                # The newest comes first. It counts only for its own author's message.
                edits.setdefault((target, sender), new)
            continue
        text = message_text(edits.get((event["event_id"], sender), content))
        if not text:
            continue
        shown = text[:MAX_MESSAGE]
        if len(missed.messages) >= MAX_MESSAGES or size + len(shown) > MAX_CHARACTERS:
            missed.limited = True
            break
        size += len(shown)
        missed.cut += len(text) > MAX_MESSAGE
        missed.messages.append(
            Message(event["event_id"], sender, event["origin_server_ts"], shown)
        )
    missed.messages.reverse()
    return missed
