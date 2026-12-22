"""Creates approved issues, once each, and tells the room what became of them.

GitHub has no way to repeat a request safely, so the attempt is written down before it is
made. One that was cut short stays on record as unknown, and is never made again."""

import asyncio
import json
import logging
from contextlib import suppress
from datetime import UTC, datetime, timedelta
from hashlib import sha256
from typing import TYPE_CHECKING, Any
from uuid import uuid4

import httpx
from pymongo.errors import DuplicateKeyError

from .approvals import Approval, AuditEntry, ToolCall
from .connections import CALL_PREFIX, PERMISSIONS, NewConnectedIssue
from .github import NewIssue, Unconfirmed
from .models import Agent
from .tool_calls import CallRefused

if TYPE_CHECKING:
    from .worker import Worker

log = logging.getLogger(__name__)

ISSUE_KEY = "com.rimpo.agent.issue"
POLL_SECONDS = 2
# Longer than an attempt can take, in this or another process.
ABANDONED_AFTER = timedelta(minutes=2)
TELL_FOR = timedelta(hours=1)
# How long the same text is not posted again.
REMEMBER_FOR = timedelta(days=7)


def digest(issue: NewIssue) -> str:
    content = issue.model_dump(mode="json")
    content["repository"] = content["repository"].casefold()
    return sha256(json.dumps(content, sort_keys=True).encode()).hexdigest()


def issue_url(repository: str, number: int) -> str:
    return f"https://github.com/{repository}/issues/{number}"


class IssueRecords:
    """One record per approval. `content` is set while the issue exists or may exist."""

    def __init__(self, database):
        self.records = database.issue_writes

    async def initialize(self):
        await self.records.create_index("content", unique=True, sparse=True)
        await self.records.create_index("status")
        await self.records.create_index(
            "created_at", expireAfterSeconds=int(REMEMBER_FOR.total_seconds())
        )

    async def expect(self, identifier: str, relation: dict | None):
        """Remember where to answer once the request is decided."""
        with suppress(DuplicateKeyError):
            await self.records.insert_one(
                {
                    "_id": identifier,
                    "status": "waiting",
                    "relation": relation,
                    "created_at": datetime.now(UTC),
                }
            )

    async def posted(self, content: str) -> dict | None:
        return await self.records.find_one({"content": content})

    async def start(self, identifier: str, content: str, run_id: str) -> bool:
        """Take the one attempt. False if it was taken; DuplicateKeyError if the same
        issue was posted under another approval."""
        result = await self.records.update_one(
            {"_id": identifier, "status": "waiting"},
            {
                "$set": {
                    "status": "started",
                    "content": content,
                    "run_id": run_id,
                    "started_at": datetime.now(UTC),
                }
            },
        )
        return result.modified_count == 1

    async def finish(self, identifier: str, status: str, **fields) -> bool:
        change: dict[str, Any] = {
            "$set": {
                "status": status,
                "finished_at": datetime.now(UTC),
                "untold": True,
                **fields,
            }
        }
        if status == "failed":
            change["$unset"] = {"content": ""}
        result = await self.records.update_one(
            {"_id": identifier, "status": {"$in": ["waiting", "started"]}}, change
        )
        return result.modified_count == 1

    async def abandoned(self) -> list[dict]:
        limit = datetime.now(UTC) - ABANDONED_AFTER
        query = {"status": "started", "started_at": {"$lte": limit}}
        return await self.records.find(query).to_list()

    async def untold(self) -> list[dict]:
        return await self.records.find({"untold": True}).to_list()

    async def told(self, identifier: str):
        await self.records.update_one({"_id": identifier}, {"$unset": {"untold": ""}})


def result_content(record: dict, approval: Approval) -> dict:
    repository = str(approval.parameters["repository"])
    status, number = record["status"], record.get("number")
    result: dict[str, Any] = {"version": 1, "status": status, "repository": repository}
    if status == "created":
        result["number"] = number
        body = f"Issue created: {issue_url(repository, number)}"
    elif status == "unknown":
        body = (
            f"The issue in {repository} may or may not have been created: GitHub did not "
            "confirm it. It won't be tried again. Look there before asking for it again: "
            f"https://github.com/{repository}/issues"
        )
    else:
        result["reason"] = record["reason"]
        body = f"The issue in {repository} was not created: {record['reason']}."
    relation = record.get("relation")
    return {
        "msgtype": "m.notice",
        "body": body,
        "m.mentions": {},
        ISSUE_KEY: result,
        **({"m.relates_to": relation} if relation else {}),
    }


class Issues:
    def __init__(self, worker: "Worker"):
        self.worker = worker
        self.wake = asyncio.Event()

    @property
    def records(self) -> IssueRecords:
        return self.worker.store.issues

    async def propose(
        self,
        agent: Agent,
        room_id: str,
        requester: str,
        connection: str,
        draft: dict,
        *,
        relation: dict | None = None,
    ) -> dict:
        """Ask an administrator to allow this issue, for a person, room and agent the
        caller has just authorized."""
        request = await self.worker.connections.draft_issue(
            agent.id, room_id, requester, connection, draft
        )
        earlier = await self.records.posted(digest(request.issue))
        if earlier:
            raise CallRefused(self.already(request, earlier))
        call = ToolCall(
            agent_id=agent.id,
            room_id=room_id,
            requester=requester,
            tool_id=request.tool_id,
            tool_version=request.revision,
            tool_name=request.tool_name,
            risk="high",
            permissions=PERMISSIONS,
            parameters=request.parameters,
        )
        approval = await self.worker.tool_calls.ask(
            agent, call, relation, automatic=True
        )
        await self.records.expect(approval.id, relation)
        return {
            "status": "waiting for an administrator",
            "until": f"{approval.expires_at:%Y-%m-%d %H:%M} UTC",
            "next": "Once approved, the issue is created without asking again and its "
            "link is posted here. Tell the person, and stop.",
        }

    @staticmethod
    def already(request: NewConnectedIssue, earlier: dict) -> str:
        repository = request.issue.repository
        if earlier["status"] == "created":
            url = issue_url(repository, earlier["number"])
            return f"this exact issue was already created: {url}"
        return (
            f"this exact issue may already exist in {repository}: an earlier attempt was "
            "not confirmed. Someone has to look on GitHub first"
        )

    async def run(self):
        while True:
            try:
                await self.tick()
            except Exception as error:
                log.warning("Issues not processed (%s)", type(error).__name__)
            with suppress(TimeoutError):
                await asyncio.wait_for(self.wake.wait(), POLL_SECONDS)
            self.wake.clear()

    async def tick(self):
        for record in await self.records.abandoned():
            if await self.records.finish(record["_id"], "unknown"):
                await self.record_abandoned(record)
        for approval in await self.worker.store.approvals.due(
            self.worker.tool_calls.approvers()
        ):
            try:
                await self.create(approval)
            except (httpx.HTTPError, OSError, ValueError, KeyError) as error:
                # The homeserver could not confirm the request yet. Nothing was sent.
                log.warning("Issue not created yet (%s)", type(error).__name__)
        for record in await self.records.untold():
            await self.tell(record)

    async def record_abandoned(self, record: dict):
        approval = await self.worker.store.approvals.get(record["_id"])
        if approval:
            await self.worker.store.audit.add(
                AuditEntry(
                    actor=approval.requester,
                    action="connection.write",
                    outcome="unknown",
                    target=record["run_id"],
                    details={"error": "the Gateway stopped before GitHub answered"},
                )
            )

    async def create(self, approval: Approval):
        """Everything is checked again: time has passed since it was asked for."""
        worker = self.worker
        await self.records.expect(approval.id, None)
        agent = await worker.store.get_agent(approval.agent_id)
        if agent is None or not await worker.authorized(
            agent,
            worker.matrix(agent.id),
            {
                "room_id": approval.room_id,
                "sender": approval.requester,
                "provider": agent.provider,
            },
            plaintext_only=True,
        ):
            await worker.store.approvals.expire(approval.id)
            return
        try:
            request = await worker.connections.approved_issue(
                agent.id,
                approval.room_id,
                approval.tool_id.removeprefix(CALL_PREFIX),
                approval.tool_version,
                approval.parameters,
            )
        except ValueError as error:
            await worker.store.approvals.expire(approval.id)
            await self.records.finish(approval.id, "failed", reason=str(error))
            return
        run_id = uuid4().hex
        content = digest(request.issue)
        try:
            if not await self.records.start(approval.id, content, run_id):
                return
        except DuplicateKeyError:
            earlier = await self.records.posted(content)
            await worker.store.approvals.expire(approval.id)
            if earlier:
                reason = self.already(request, earlier)
                await self.records.finish(approval.id, "failed", reason=reason)
            return
        if not await worker.store.approvals.consume_due(
            approval.id, worker.tool_calls.approvers(), run_id
        ):
            reason = "its approval was withdrawn"
            await self.records.finish(approval.id, "failed", reason=reason)
            return
        if not await worker.reserve(agent):
            reason = "the agent reached its daily limit"
            await self.records.finish(approval.id, "failed", reason=reason)
            return

        async def post() -> int:
            number = await worker.connections.create_issue(request)
            await self.records.finish(approval.id, "created", number=number)
            return number

        call = ToolCall.model_validate(
            approval.model_dump(include=set(ToolCall.model_fields))
        )
        try:
            await worker.tool_calls.audited(call, run_id, post, "connection.write")
        except Unconfirmed:
            await self.records.finish(approval.id, "unknown")
        except ValueError as error:
            await self.records.finish(approval.id, "failed", reason=str(error))

    async def tell(self, record: dict):
        """Tried again for a while: people should learn what happened."""
        approval = await self.worker.store.approvals.get(record["_id"])
        agent = approval and await self.worker.store.get_agent(approval.agent_id)
        if approval and agent:
            content = result_content(record, approval)
            sent = await self.worker.tool_calls.post(
                agent, approval, f"{approval.id}-result", content
            )
            if not sent and datetime.now(UTC) - record["finished_at"] < TELL_FOR:
                return
        await self.records.told(record["_id"])
