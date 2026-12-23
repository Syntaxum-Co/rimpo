"""Single-use approvals for exact tool calls, and the audit trail around them."""

import hmac
import json
import re
import secrets
from collections.abc import Set as AbstractSet
from datetime import UTC, datetime, timedelta
from typing import Annotated, Literal
from uuid import uuid4

from bson import ObjectId
from pydantic import BaseModel, ConfigDict, Field, JsonValue, StringConstraints
from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError

# From the request to the run, including the time the approver takes.
APPROVAL_TTL = timedelta(minutes=15)
# Decisions made with the deployment's admin token rather than a Matrix session.
OPERATOR = "operator"
REDACTED = "[redacted]"

ApprovalId = Annotated[str, StringConstraints(pattern=r"^[0-9a-f]{32}$")]
AuditCursor = Annotated[str, StringConstraints(pattern=r"^[0-9a-f]{24}$")]

SECRET_KEY = re.compile(
    r"passw(or)?d|passphrase|secret|token|apikey|accesskey|privatekey|"
    r"authorization|cookie|credential"
)
SECRET_VALUE = re.compile(
    r"-----BEGIN [A-Z ]*PRIVATE KEY-----.*?(?:-----END [A-Z ]*PRIVATE KEY-----|\Z)"
    r"|\bbearer\s+[^\s\"']+"
    r"|\beyJ[\w-]+\.[\w-]+\.[\w-]*"
    r"|\bsyt_\w+"
    r"|\b(?:sk|pk|rk)[-_][\w-]{16,}"
    r"|\bgh[pousr]_\w{20,}|\bgithub_pat_\w{20,}"
    r"|\bxox[a-z]-[\w-]{10,}"
    r"|\bAKIA[0-9A-Z]{16}\b"
    r"|(?<=://)[^\s/@]+(?=@)",
    re.IGNORECASE | re.DOTALL,
)


def redact(value: JsonValue) -> JsonValue:
    """Mask likely secrets by field name and by the shape of the text."""
    if isinstance(value, dict):
        return {
            SECRET_VALUE.sub(REDACTED, key): REDACTED
            if SECRET_KEY.search(re.sub(r"[-_\s]", "", key.casefold()))
            else redact(item)
            for key, item in value.items()
        }
    if isinstance(value, list):
        return [redact(item) for item in value]
    if isinstance(value, str):
        return SECRET_VALUE.sub(REDACTED, value)
    return value


class ToolCall(BaseModel):
    """What gets approved. Any difference makes it another call."""

    model_config = ConfigDict(extra="forbid", frozen=True)

    agent_id: str
    room_id: str
    requester: str
    tool_id: str
    tool_version: int
    tool_name: str
    risk: Literal["low", "high"]
    # Hosts the version reads from.
    permissions: tuple[str, ...] = ()
    parameters: dict[str, JsonValue]


class Approval(ToolCall):
    version: Literal[1] = 1
    id: ApprovalId
    status: Literal["pending", "approved", "denied", "consumed", "expired"]
    created_at: datetime
    expires_at: datetime
    decided_by: str | None = None
    decided_at: datetime | None = None
    run_id: str | None = None
    # The notice in the room.
    event_id: str | None = None
    # Carried out by the Gateway once approved, instead of when it is asked for again.
    automatic: bool = False


class Decision(BaseModel):
    model_config = ConfigDict(extra="forbid")

    decision: Literal["approve", "deny"]


class AuditEntry(BaseModel):
    version: Literal[1] = 1
    created_at: datetime = Field(default_factory=lambda: datetime.now(UTC))
    actor: str
    action: Literal[
        "agent.save",
        "agent.delete",
        "encryption.reset",
        "encryption.cross_sign",
        "encryption.accept_identity",
        "memory.clear",
        "tool.publish",
        "tool.rollback",
        "tool.run",
        "connection.save",
        "connection.delete",
        "connection.read",
        "connection.write",
        "connection.use",
        "approval.request",
        "approval.decide",
        "webhook.create",
        "webhook.rotate",
        "webhook.revoke",
        "schedule.create",
        "schedule.resume",
        "schedule.delete",
    ]
    outcome: Literal[
        "ok", "approved", "denied", "refused", "started", "failed", "unknown"
    ] = "ok"
    target: str
    details: dict[str, JsonValue] = Field(default_factory=dict)


def as_text(value: JsonValue) -> str:
    """JSON text also holds what BSON rejects: large integers and NUL in keys."""
    return json.dumps(value, allow_nan=False)


class AuditLog:
    """Append-only: the Gateway has no code path that edits or deletes entries."""

    def __init__(self, database):
        self.entries = database.audit_log

    async def add(self, entry: AuditEntry):
        data = entry.model_dump()
        data["details"] = as_text(redact(data["details"]))
        await self.entries.insert_one(data)

    async def page(self, before: str | None, limit: int) -> list[dict]:
        query = {"_id": {"$lt": ObjectId(before)}} if before else {}
        return [
            {
                "id": str(data.pop("_id")),
                **data,
                "details": json.loads(data["details"]),
            }
            async for data in self.entries.find(query).sort("_id", -1).limit(limit)
        ]


class Approvals:
    def __init__(self, database):
        self.records = database.approvals
        # The digest of a short secret could be guessed from the database, so it is
        # keyed. A restart drops the key and with it any approval not yet used.
        self.key = secrets.token_bytes(32)

    async def initialize(self):
        # At most one live record per call; `open_key` is removed when it is over.
        await self.records.create_index("open_key", unique=True, sparse=True)
        await self.records.create_index([("status", 1), ("expires_at", 1)])

    def digest(self, call: ToolCall) -> str:
        canonical = json.dumps(call.model_dump(), sort_keys=True, allow_nan=False)
        return hmac.new(self.key, canonical.encode(), "sha256").hexdigest()

    @staticmethod
    def decode(data: dict | None) -> Approval | None:
        if data is None:
            return None
        data["id"] = data.pop("_id")
        data.pop("open_key", None)
        data["parameters"] = json.loads(data["parameters"])
        return Approval.model_validate(data)

    async def current(
        self, call: ToolCall, approvers: AbstractSet[str]
    ) -> Approval | None:
        """The live record for this exact call, after dropping one that lapsed."""
        key = self.digest(call)
        await self.records.update_many(
            {
                "open_key": key,
                "$or": [
                    {"expires_at": {"$lte": datetime.now(UTC)}},
                    {"status": "approved", "decided_by": {"$nin": list(approvers)}},
                ],
            },
            {"$set": {"status": "expired"}, "$unset": {"open_key": ""}},
        )
        return self.decode(await self.records.find_one({"open_key": key}))

    async def request(self, call: ToolCall, automatic: bool = False) -> Approval | None:
        """Create the record, or return None if a concurrent call just did."""
        now = datetime.now(UTC)
        approval = Approval(
            **{**call.model_dump(), "parameters": redact(call.parameters)},
            id=uuid4().hex,
            status="pending",
            created_at=now,
            expires_at=now + APPROVAL_TTL,
            automatic=automatic,
        )
        data = approval.model_dump(exclude={"id"})
        data["parameters"] = as_text(data["parameters"])
        try:
            await self.records.insert_one(
                {"_id": approval.id, "open_key": self.digest(call), **data}
            )
        except DuplicateKeyError:
            return None
        return approval

    async def pending(self) -> list[Approval]:
        return [
            self.decode(data)
            async for data in self.records.find(
                {"status": "pending", "expires_at": {"$gt": datetime.now(UTC)}}
            )
            .sort("created_at", 1)
            .limit(100)
        ]

    async def approved(
        self, agent_id: str, room_id: str, requester: str, approvers: AbstractSet[str]
    ) -> list[Approval]:
        """Calls this person may make right now."""
        return [
            self.decode(data)
            async for data in self.records.find(
                {
                    "status": "approved",
                    "expires_at": {"$gt": datetime.now(UTC)},
                    "agent_id": agent_id,
                    "room_id": room_id,
                    "requester": requester,
                    "decided_by": {"$in": list(approvers)},
                    "automatic": {"$ne": True},
                }
            )
            .sort("decided_at", -1)
            .limit(3)
        ]

    async def due(self, approvers: AbstractSet[str]) -> list[Approval]:
        """Approved calls that the Gateway carries out by itself."""
        return [
            self.decode(data)
            async for data in self.records.find(
                {
                    "automatic": True,
                    "status": "approved",
                    "expires_at": {"$gt": datetime.now(UTC)},
                    "decided_by": {"$in": list(approvers)},
                }
            )
            .sort("decided_at", 1)
            .limit(20)
        ]

    async def set_event(self, identifier: str, event_id: str) -> Approval | None:
        return self.decode(
            await self.records.find_one_and_update(
                {"_id": identifier},
                {"$set": {"event_id": event_id}},
                return_document=ReturnDocument.AFTER,
            )
        )

    async def get(self, identifier: str) -> Approval | None:
        return self.decode(await self.records.find_one({"_id": identifier}))

    async def decide(
        self, identifier: str, approver: str, decision: Literal["approve", "deny"]
    ) -> Approval | None:
        """Only the first decision on a live request by someone else takes effect."""
        now = datetime.now(UTC)
        query = {
            "_id": identifier,
            "status": "pending",
            "expires_at": {"$gt": now},
        }
        if decision == "approve":
            query["requester"] = {"$ne": approver}
        return self.decode(
            await self.records.find_one_and_update(
                query,
                {
                    "$set": {
                        "status": "approved" if decision == "approve" else "denied",
                        "decided_by": approver,
                        "decided_at": now,
                    }
                },
                return_document=ReturnDocument.AFTER,
            )
        )

    async def expire(self, identifier: str):
        await self.records.update_one(
            {"_id": identifier, "status": "approved"},
            {"$set": {"status": "expired"}, "$unset": {"open_key": ""}},
        )

    async def withdraw(self, tool_id: str):
        """End the requests and unused approvals for something that changed."""
        await self.records.update_many(
            {"tool_id": tool_id, "status": {"$in": ["pending", "approved"]}},
            {"$set": {"status": "expired"}, "$unset": {"open_key": ""}},
        )

    async def consume(
        self, call: ToolCall, approvers: AbstractSet[str], run_id: str
    ) -> bool:
        """Bind the approval to one run. Of any concurrent attempts, one succeeds."""
        return await self.use({"open_key": self.digest(call)}, approvers, run_id)

    async def consume_due(
        self, identifier: str, approvers: AbstractSet[str], run_id: str
    ) -> bool:
        """The same for a call taken from its approval, so there is nothing to compare."""
        query = {"_id": identifier, "automatic": True}
        return await self.use(query, approvers, run_id)

    async def use(self, query: dict, approvers: AbstractSet[str], run_id: str) -> bool:
        result = await self.records.update_one(
            {
                **query,
                "status": "approved",
                "expires_at": {"$gt": datetime.now(UTC)},
                "decided_by": {"$in": list(approvers)},
            },
            {
                "$set": {"status": "consumed", "run_id": run_id},
                "$unset": {"open_key": ""},
            },
        )
        return result.modified_count == 1
