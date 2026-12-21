"""Short notes an agent keeps about one room. Never shared between rooms or agents."""

import secrets
from datetime import UTC, datetime

from pydantic import BaseModel

from .approvals import redact

MAX_NOTES = 20


class Note(BaseModel):
    id: str
    text: str
    # Whose request led to the note, so an administrator can trace a bad one.
    author: str
    created_at: datetime


class RoomMemory:
    def __init__(self, database):
        self.rooms = database.agent_memory

    async def initialize(self):
        await self.rooms.create_index(
            [("agent_id", 1), ("room_id", 1)], unique=True, name="agent_room"
        )

    async def notes(self, agent_id: str, room_id: str) -> list[Note]:
        data = await self.rooms.find_one({"agent_id": agent_id, "room_id": room_id})
        return [Note.model_validate(note) for note in data["notes"]] if data else []

    async def remember(
        self, agent_id: str, room_id: str, author: str, text: str
    ) -> Note:
        note = Note(
            id=secrets.token_hex(4),
            text=redact(text),
            author=author,
            created_at=datetime.now(UTC),
        )
        # One atomic update keeps the newest notes, however many runs write at once.
        await self.rooms.update_one(
            {"agent_id": agent_id, "room_id": room_id},
            {"$push": {"notes": {"$each": [note.model_dump()], "$slice": -MAX_NOTES}}},
            upsert=True,
        )
        return note

    async def forget(self, agent_id: str, room_id: str, note_id: str) -> bool:
        result = await self.rooms.update_one(
            {"agent_id": agent_id, "room_id": room_id, "notes.id": note_id},
            {"$pull": {"notes": {"id": note_id}}},
        )
        return result.modified_count == 1

    async def clear(self, agent_id: str, room_id: str | None = None) -> bool:
        query = {"agent_id": agent_id}
        if room_id is not None:
            query["room_id"] = room_id
        return (await self.rooms.delete_many(query)).deleted_count > 0
