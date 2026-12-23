import json
from base64 import b64decode
from datetime import UTC, datetime
from hashlib import sha256

from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError

from .approvals import Approvals, AuditLog
from .connections import ConnectionRecords
from .encryption_storage import EncryptionRecords
from .issues import IssueRecords
from .memory import RoomMemory
from .models import MAX_QUEUE_AGE, Agent, Invocation
from .calendars.accounts import CalendarRecords
from .reading.records import ReadingRecords
from .schedule_records import ScheduleRecords
from .tool_storage import MongoToolRegistry
from .webhooks import WebhookRecords

# What only a queued request has. Leaving the queue removes it.
QUEUED_FIELDS = {"prompt": "", "encrypted_event": "", "pending_until": ""}


def message_identity(event: dict) -> str:
    """The same for one ciphertext under any event ID, so a homeserver cannot have a
    request run twice by delivering it again as a new event."""
    content = event["content"]
    ciphertext = b64decode(content["ciphertext"] + "==")
    return f"{content['session_id']}\0{sha256(ciphertext).hexdigest()}"


class Store:
    def __init__(self, database):
        self.agents = database.agents
        self.cursors = database.sync_cursors
        self.jobs = database.executions
        self.tool_registry = MongoToolRegistry(database)
        self.approvals = Approvals(database)
        self.audit = AuditLog(database)
        self.memory = RoomMemory(database)
        self.connections = ConnectionRecords(database)
        self.issues = IssueRecords(database)
        self.encryption = EncryptionRecords(database)
        self.webhooks = WebhookRecords(database)
        self.readings = ReadingRecords(database)
        self.calendars = CalendarRecords(database)
        self.schedules = ScheduleRecords(database)

    async def initialize(self):
        await self.tool_registry.initialize()
        await self.approvals.initialize()
        await self.memory.initialize()
        await self.issues.initialize()
        await self.encryption.initialize()
        await self.webhooks.initialize()
        await self.readings.initialize()
        await self.calendars.initialize()
        await self.schedules.initialize()
        await self.agents.create_index("matrix_user_id", unique=True)
        await self.jobs.create_index([("status", 1), ("created_at", 1)])
        await self.jobs.create_index([("agent_id", 1), ("created_at", -1)])
        await self.jobs.create_index("result_event_id", sparse=True)

    async def save_agent(self, agent: Agent):
        await self.agents.update_one(
            {"_id": agent.id, "matrix_user_id": agent.matrix_user_id},
            {"$set": agent.model_dump(mode="json")},
            upsert=True,
        )

    async def delete_agent(self, agent_id: str) -> bool:
        """Removes the agent, its sync cursor, its room notes, its webhooks and schedules, and
        its device record. Queued requests are then denied by the worker, which finds no agent; the
        execution history stays for auditing."""
        result = await self.agents.delete_one({"_id": agent_id})
        await self.cursors.delete_one({"_id": agent_id})
        await self.memory.clear(agent_id)
        await self.encryption.forget_agent(agent_id)
        await self.webhooks.forget_agent(agent_id)
        await self.schedules.forget_agent(agent_id)
        return result.deleted_count > 0

    async def list_agents(self) -> list[Agent]:
        return [
            Agent.model_validate(data)
            async for data in self.agents.find({}, {"_id": 0}).sort("_id", 1)
        ]

    async def get_agent(self, agent_id: str) -> Agent | None:
        data = await self.agents.find_one({"_id": agent_id}, {"_id": 0})
        return Agent.model_validate(data) if data else None

    async def is_agent_account(self, matrix_user_id: str) -> bool:
        return (
            await self.agents.find_one({"matrix_user_id": matrix_user_id}, {"_id": 1})
            is not None
        )

    async def get_cursor(self, agent_id: str) -> str | None:
        data = await self.cursors.find_one({"_id": agent_id})
        return data["since"] if data else None

    async def set_cursor(self, agent_id: str, since: str):
        await self.cursors.update_one(
            {"_id": agent_id}, {"$set": {"since": since}}, upsert=True
        )

    async def enqueue(
        self,
        agent: Agent,
        invocation: Invocation,
        encrypted_event: dict | None = None,
        refused: str | None = None,
    ) -> bool:
        """Queue a request once. One that came encrypted is queued as it came, without
        its text, and `refused` only records why it will not run."""
        origin = (
            message_identity(encrypted_event)
            if encrypted_event
            else invocation.event_id
        )
        identity = "\0".join((agent.matrix_user_id, invocation.room_id, origin))
        execution_id = sha256(identity.encode()).hexdigest()
        created_at = datetime.now(UTC)
        request = invocation.model_dump()
        if encrypted_event:
            del request["prompt"]
            request["encrypted"] = True
            if not refused:
                # As text: its keys are the sender's choice, and MongoDB refuses some.
                request["encrypted_event"] = json.dumps(encrypted_event)
        try:
            await self.jobs.insert_one(
                {
                    "_id": execution_id,
                    "agent_id": agent.id,
                    "status": refused or "queued",
                    "created_at": created_at,
                    **(
                        {} if refused else {"pending_until": created_at + MAX_QUEUE_AGE}
                    ),
                    **request,
                }
            )
        except DuplicateKeyError:
            return False
        return True

    async def claim(self) -> dict | None:
        now = datetime.now(UTC)
        await self.jobs.update_many(
            {"status": "queued", "pending_until": {"$lte": now}},
            {
                "$set": {"status": "expired", "updated_at": now},
                "$unset": QUEUED_FIELDS,
            },
        )
        return await self.jobs.find_one_and_update(
            {"status": "queued", "pending_until": {"$gt": now}},
            {
                "$set": {"status": "processing", "updated_at": datetime.now(UTC)},
                "$unset": QUEUED_FIELDS,
            },
            sort=[("created_at", 1)],
            return_document=ReturnDocument.BEFORE,
        )

    async def start_delegated(self, execution_id: str, agent_id: str, **run):
        """A run that starts at once and is never queued: a delegated one, inside its
        parent, or one that reads for someone who waits for it."""
        now = datetime.now(UTC)
        await self.jobs.insert_one(
            {
                "_id": execution_id,
                "agent_id": agent_id,
                "status": "processing",
                "created_at": now,
                "updated_at": now,
                **run,
            }
        )

    async def record_usage(
        self, execution_id: str, provider: str, model: str, usage: dict
    ):
        await self.jobs.update_one(
            {"_id": execution_id, "status": "processing"},
            {"$set": {"provider": provider, "model": model, "usage": usage}},
        )

    async def record_tool_call(
        self, execution_id: str, action: str, tool_id: str | None, success: bool
    ):
        await self.jobs.update_one(
            {"_id": execution_id, "status": "processing"},
            {
                "$push": {
                    "tool_calls": {
                        "version": 1,
                        "action": action,
                        "tool_id": tool_id,
                        "success": success,
                        "created_at": datetime.now(UTC),
                    }
                }
            },
        )

    async def delegated_agent_name(self, execution_id: str) -> str | None:
        run = await self.jobs.find_one({"_id": execution_id}, {"agent_id": 1})
        agent = await self.get_agent(run["agent_id"]) if run else None
        return agent.name if agent else None

    async def record_answer(self, execution_id: str, event_id: str):
        """At once, because people can use its buttons before the run is over."""
        await self.jobs.update_one(
            {"_id": execution_id}, {"$set": {"result_event_id": event_id}}
        )

    async def published_run(
        self, agent_id: str, room_id: str, event_id: str
    ) -> dict | None:
        """The run whose answer an event is, if this agent published it in this room."""
        return await self.jobs.find_one(
            {"result_event_id": event_id, "agent_id": agent_id, "room_id": room_id},
            {"provider": 1},
        )

    async def finish(self, execution_id: str, status: str, **metadata):
        await self.jobs.update_one(
            {"_id": execution_id, "status": "processing"},
            {"$set": {"status": status, "updated_at": datetime.now(UTC), **metadata}},
        )

    async def history(self, agent_id: str) -> list[dict]:
        return [
            {"execution_id": data.pop("_id"), **data}
            async for data in self.jobs.find(
                {"agent_id": agent_id},
                {"prompt": 0, "encrypted_event": 0, "standup": 0},
            )
            .sort("created_at", -1)
            .limit(50)
        ]
