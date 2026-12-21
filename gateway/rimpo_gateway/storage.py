from datetime import UTC, datetime
from hashlib import sha256

from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError

from .approvals import Approvals, AuditLog
from .memory import RoomMemory
from .models import MAX_QUEUE_AGE, Agent, Invocation
from .tool_storage import MongoToolRegistry


class Store:
    def __init__(self, database):
        self.agents = database.agents
        self.cursors = database.sync_cursors
        self.jobs = database.executions
        self.tool_registry = MongoToolRegistry(database)
        self.approvals = Approvals(database)
        self.audit = AuditLog(database)
        self.memory = RoomMemory(database)

    async def initialize(self):
        await self.tool_registry.initialize()
        await self.approvals.initialize()
        await self.memory.initialize()
        await self.agents.create_index("matrix_user_id", unique=True)
        await self.jobs.create_index([("status", 1), ("created_at", 1)])
        await self.jobs.create_index([("agent_id", 1), ("created_at", -1)])

    async def save_agent(self, agent: Agent):
        await self.agents.update_one(
            {"_id": agent.id, "matrix_user_id": agent.matrix_user_id},
            {"$set": agent.model_dump(mode="json")},
            upsert=True,
        )

    async def delete_agent(self, agent_id: str) -> bool:
        """Removes the agent, its sync cursor and its room notes. Queued requests are then denied by the
        worker, which finds no agent; the execution history stays for auditing."""
        result = await self.agents.delete_one({"_id": agent_id})
        await self.cursors.delete_one({"_id": agent_id})
        await self.memory.clear(agent_id)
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

    async def enqueue(self, agent: Agent, invocation: Invocation) -> bool:
        identity = "\0".join(
            (agent.matrix_user_id, invocation.room_id, invocation.event_id)
        )
        execution_id = sha256(identity.encode()).hexdigest()
        created_at = datetime.now(UTC)
        try:
            await self.jobs.insert_one(
                {
                    "_id": execution_id,
                    "agent_id": agent.id,
                    "status": "queued",
                    "created_at": created_at,
                    "pending_until": created_at + MAX_QUEUE_AGE,
                    **invocation.model_dump(),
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
                "$unset": {"prompt": "", "pending_until": ""},
            },
        )
        return await self.jobs.find_one_and_update(
            {"status": "queued", "pending_until": {"$gt": now}},
            {
                "$set": {"status": "processing", "updated_at": datetime.now(UTC)},
                "$unset": {"prompt": "", "pending_until": ""},
            },
            sort=[("created_at", 1)],
            return_document=ReturnDocument.BEFORE,
        )

    async def start_delegated(self, execution_id: str, agent_id: str, **run):
        """A delegated run starts at once, inside its parent, so it is never queued."""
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

    async def finish(self, execution_id: str, status: str, **metadata):
        await self.jobs.update_one(
            {"_id": execution_id, "status": "processing"},
            {"$set": {"status": status, "updated_at": datetime.now(UTC), **metadata}},
        )

    async def history(self, agent_id: str) -> list[dict]:
        return [
            {"execution_id": data.pop("_id"), **data}
            async for data in self.jobs.find({"agent_id": agent_id}, {"prompt": 0})
            .sort("created_at", -1)
            .limit(50)
        ]
