"""What someone was asked to confirm. It has IDs and a hash, never what was written."""

from datetime import UTC, date, datetime, timedelta
from typing import Literal

from pydantic import BaseModel

VALID_FOR = timedelta(minutes=10)


class Confirmation(BaseModel):
    kind: Literal["missed", "transcript", "calendar"]
    identity: str
    room_id: str
    agent_id: str
    provider: str
    model: str
    # For messages: where to read them again, and which ones were counted.
    since: str = ""
    start: str = ""
    event_ids: list[str] = []
    # For a transcript, which the client sends again, and for a calendar, which is read again.
    digest: str = ""
    day: date | None = None


class ReadingRecords:
    def __init__(self, database):
        self.records = database.reading_confirmations

    async def initialize(self):
        await self.records.create_index("expires_at", expireAfterSeconds=0)
        await self.records.create_index("identity")

    async def add(self, identifier: str, confirmation: Confirmation):
        """Only the last thing someone was shown can be confirmed."""
        await self.records.delete_many({"identity": confirmation.identity})
        await self.records.insert_one(
            {
                "_id": identifier,
                "expires_at": datetime.now(UTC) + VALID_FOR,
                **confirmation.model_dump(mode="json"),
            }
        )

    async def take(
        self, identifier: str, identity: str, room_id: str
    ) -> Confirmation | None:
        """Once, by the person who saw it, for that room."""
        found = await self.records.find_one_and_delete(
            {
                "_id": identifier,
                "identity": identity,
                "room_id": room_id,
                "expires_at": {"$gt": datetime.now(UTC)},
            }
        )
        return Confirmation.model_validate(found) if found else None
