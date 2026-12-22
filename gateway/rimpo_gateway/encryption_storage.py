"""What MongoDB keeps about encryption: identities, public keys and ciphertext.

Private keys never come here. They stay in each agent's crypto store on disk."""

import json
from datetime import UTC, datetime, timedelta
from hashlib import sha256

from pydantic import BaseModel
from pymongo.errors import DuplicateKeyError

# A room key normally arrives with the message it opens or shortly after it.
UNREADABLE_AFTER = timedelta(minutes=2)
MAX_UNREADABLE = 100
NOTICE_INTERVAL = timedelta(hours=1)


class DeviceRecord(BaseModel):
    """The Matrix device an agent's crypto store belongs to."""

    device_id: str
    ed25519: str
    cross_signed: bool = False
    # Changes every time the store is opened, so an older copy of it is recognized.
    session: str


class EncryptionRecords:
    def __init__(self, database):
        self.devices = database.agent_devices
        self.identities = database.agent_known_identities
        self.rooms = database.encrypted_rooms
        self.unreadable = database.undecrypted_events
        self.notices = database.unreadable_notices
        self.known_rooms: dict[str, dict] = {}

    async def initialize(self):
        await self.identities.create_index(
            [("agent_id", 1), ("user_id", 1)], unique=True
        )
        await self.unreadable.create_index([("agent_id", 1), ("first_seen", 1)])
        await self.notices.create_index(
            "at", expireAfterSeconds=int(NOTICE_INTERVAL.total_seconds())
        )

    async def device(self, agent_id: str) -> DeviceRecord | None:
        data = await self.devices.find_one({"_id": agent_id}, {"_id": 0})
        return DeviceRecord.model_validate(data) if data else None

    async def add_device(self, agent_id: str, record: DeviceRecord) -> bool:
        try:
            await self.devices.insert_one({"_id": agent_id, **record.model_dump()})
        except DuplicateKeyError:
            return False
        return True

    async def change_session(self, agent_id: str, current: str, following: str) -> bool:
        result = await self.devices.update_one(
            {"_id": agent_id, "session": current}, {"$set": {"session": following}}
        )
        return result.modified_count == 1

    async def owns(self, agent_id: str, session: str) -> bool:
        return (
            await self.devices.find_one(
                {"_id": agent_id, "session": session}, {"_id": 1}
            )
            is not None
        )

    async def mark_cross_signed(self, agent_id: str):
        await self.devices.update_one(
            {"_id": agent_id}, {"$set": {"cross_signed": True}}
        )

    async def remove_device(self, agent_id: str) -> bool:
        return (await self.devices.delete_one({"_id": agent_id})).deleted_count > 0

    async def forget_agent(self, agent_id: str):
        await self.remove_device(agent_id)
        await self.identities.delete_many({"agent_id": agent_id})
        await self.unreadable.delete_many({"agent_id": agent_id})

    async def see_identity(self, agent_id: str, user_id: str, key: str):
        """Pin the first cross-signing key seen for a user and list any other. The user
        counts as changed while the list has entries, even if the first key returns:
        by then the crypto library may have taken another."""
        person = {"agent_id": agent_id, "user_id": user_id}
        try:
            await self.identities.update_one(
                person, {"$setOnInsert": {"key": key, "seen": []}}, upsert=True
            )
        except DuplicateKeyError:
            pass
        await self.identities.update_one(
            {
                **person,
                "$or": [{"key": {"$ne": key}}, {"seen.0": {"$exists": True}}],
                # Two are enough to refuse acceptance, so the list stops there.
                "seen.1": {"$exists": False},
            },
            {"$addToSet": {"seen": key}},
        )

    async def changed_identities(self, agent_id: str) -> dict[str, list[str]]:
        return {
            row["user_id"]: row["seen"]
            async for row in self.identities.find(
                {"agent_id": agent_id, "seen.0": {"$exists": True}}
            )
        }

    async def accept_identity(self, agent_id: str, user_id: str, key: str) -> bool:
        """Only when it is the single key seen since the pinned one: with more, nobody
        can tell which of them the crypto library holds."""
        result = await self.identities.update_one(
            {"agent_id": agent_id, "user_id": user_id, "seen": [key]},
            {"$set": {"key": key, "seen": []}},
        )
        return result.modified_count == 1

    async def remember_room(self, room_id: str, settings: dict):
        if self.known_rooms.get(room_id) != settings:
            await self.rooms.update_one(
                {"_id": room_id}, {"$set": {"settings": settings}}, upsert=True
            )
            self.known_rooms[room_id] = settings

    async def remembered_room(self, room_id: str) -> dict | None:
        """Encryption cannot be turned off in Matrix. A homeserver that later says a
        room has none is not believed."""
        data = await self.rooms.find_one({"_id": room_id})
        return data["settings"] if data else None

    async def add_unreadable(self, agent_id: str, room_id: str, event: dict):
        """Keep an event that has no key yet, as it came: encrypted."""
        if (
            await self.unreadable.count_documents({"agent_id": agent_id})
            >= MAX_UNREADABLE
        ):
            return
        identity = "\0".join((agent_id, room_id, event["event_id"]))
        try:
            await self.unreadable.insert_one(
                {
                    "_id": sha256(identity.encode()).hexdigest(),
                    "agent_id": agent_id,
                    "room_id": room_id,
                    # As text: its keys are the sender's choice, and MongoDB refuses some.
                    "event": json.dumps(event),
                    "first_seen": datetime.now(UTC),
                }
            )
        except DuplicateKeyError:
            pass

    async def waiting(self, agent_id: str) -> list[dict]:
        return [
            row
            async for row in self.unreadable.find({"agent_id": agent_id}).sort(
                "first_seen", 1
            )
        ]

    async def drop_unreadable(self, identity: str):
        await self.unreadable.delete_one({"_id": identity})

    async def may_notify(self, agent_id: str, room_id: str, sender: str) -> bool:
        """At most one notice per person and room in each interval."""
        now = datetime.now(UTC)
        identity = "\0".join((agent_id, room_id, sender))
        key = {"_id": sha256(identity.encode()).hexdigest()}
        await self.notices.delete_one({**key, "at": {"$lte": now - NOTICE_INTERVAL}})
        try:
            await self.notices.insert_one({**key, "at": now})
        except DuplicateKeyError:
            return False
        return True
