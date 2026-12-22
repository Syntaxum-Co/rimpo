import hashlib
import json
from collections.abc import Awaitable, Callable
from typing import Any

from jsonschema import Draft202012Validator
from pydantic import JsonValue

from .config import AutonomousTools
from .network import Fetch, Network, recorded
from .registry import (
    ApprovedPublication,
    Case,
    Draft,
    Principal,
    Publication,
    Registry,
    SharedScope,
    Tool,
    Version,
    json_size,
    now,
)
from .sandbox import MontySandbox, Sandbox, SandboxError

Invoke = Callable[[Tool, int, dict[str, JsonValue]], Awaitable[JsonValue]]


class Conflict(ValueError):
    pass


class ToolUnavailable(ValueError):
    pass


def schema_for(value: JsonValue, depth: int = 0) -> dict:
    if depth >= 12:
        raise ValueError("test values are nested too deeply")
    if isinstance(value, dict):
        return {
            "type": "object",
            "properties": {
                key: schema_for(item, depth + 1) for key, item in value.items()
            },
            "required": sorted(value),
            "additionalProperties": False,
        }
    if isinstance(value, list):
        choices = [schema_for(item, depth + 1) for item in value]
        unique = list(
            {json.dumps(choice, sort_keys=True): choice for choice in choices}.values()
        )
        return {"type": "array", "items": {"anyOf": unique} if unique else {}}
    for cls, kind in (
        (bool, "boolean"),
        (int, "integer"),
        (float, "number"),
        (str, "string"),
    ):
        if isinstance(value, cls):
            return {"type": kind}
    return {"type": "null"}


def matches(schema: dict, value: JsonValue) -> bool:
    return Draft202012Validator(schema).is_valid(value)


class AutonomousToolEngine:
    def __init__(
        self,
        registry: Registry,
        sandbox: Sandbox | None = None,
        network: Network | None = None,
    ):
        self.registry = registry
        self.network = network
        self.sandbox = sandbox if sandbox is not None else MontySandbox()

    @property
    def permissions(self) -> frozenset[str]:
        """What the operator lets tools reach. Nothing, by default."""
        return self.network.permissions if self.network else frozenset()

    def allows(self, draft: Draft) -> bool:
        """Whether the operator lists every host the tool reads from."""
        return self.permissions.issuperset(draft.permissions)

    async def lookup(
        self, principal: Principal, identifier: str, *, owner=False
    ) -> tuple[Tool, int]:
        tool = await self.registry.get(identifier)
        if tool is None or (owner and not tool.owns(principal)):
            raise ToolUnavailable("tool unavailable")
        number = tool.visible_version(principal)
        if number is None:
            raise ToolUnavailable("tool unavailable")
        return tool, number

    def describe(self, tool: Tool, number: int) -> dict:
        version = tool.version(number)
        return {
            "id": tool.id,
            "version": number,
            "name": version.name,
            "description": version.description,
            "input_schema": version.input_schema,
            "output_schema": version.output_schema,
            **({"permissions": version.permissions} if version.permissions else {}),
        }

    async def discover(
        self, principal: Principal, query: str = "", *, after: str = ""
    ) -> list[dict]:
        tools = await self.registry.search(principal, query, 8, after)
        results = []
        for tool in tools:
            number = tool.visible_version(principal)
            if number is not None:
                result = self.describe(tool, number)
                # Keep discovery small. Fetch the contract for one tool on demand.
                result.pop("input_schema")
                result.pop("output_schema")
                results.append(result)
        return results

    async def discover_published(
        self, principal: Principal, limit: int, after: str = ""
    ) -> tuple[list[tuple[Tool, int]], str | None]:
        """One page of approved versions and the ID to continue after, if any."""
        tools = await self.registry.search(principal, "", limit, after)
        published = [
            (tool, number)
            for tool in tools
            if (number := tool.published_version(principal)) is not None
        ]
        return published, tools[-1].id if len(tools) == limit else None

    async def validate(
        self, draft: Draft, history: tuple[Version, ...] = ()
    ) -> tuple[dict, dict]:
        if len(draft.model_dump_json().encode()) > 16384:
            raise ValueError("tool definition too large")
        if not self.allows(draft):
            raise ValueError("the operator does not allow that host")
        fixtures: dict[str, Case] = {}
        for case in (
            *draft.cases,
            *(case for version in history for case in version.cases),
        ):
            fixtures[case.model_dump_json()] = case
        if len(fixtures) > 32:
            raise ValueError("a tool supports at most 32 distinct regression cases")
        if history:
            input_schema, output_schema = (
                history[0].input_schema,
                history[0].output_schema,
            )
        else:
            input_schema = {
                "anyOf": [schema_for(case.arguments) for case in fixtures.values()]
            }
            output_schema = {
                "anyOf": [schema_for(case.expected) for case in fixtures.values()]
            }
        for case in fixtures.values():
            if not matches(input_schema, case.arguments) or not matches(
                output_schema, case.expected
            ):
                raise ValueError("test case is incompatible with the tool contract")
            result = await self.execute_source(
                draft,
                case.arguments,
                recorded(case.responses, draft.permissions),
            )
            if not matches(output_schema, result) or json.dumps(
                result, sort_keys=True
            ) != json.dumps(case.expected, sort_keys=True):
                raise SandboxError("regression test did not return the expected output")
        return input_schema, output_schema

    async def create(
        self,
        principal: Principal,
        draft: Draft,
        *,
        authorize: Callable[[], Awaitable[bool]] | None = None,
    ) -> dict:
        # An atomic key prevents duplicate names across concurrent runs by the owner.
        key = [
            principal.workspace,
            principal.user,
            principal.agent,
            principal.team,
            draft.name,
        ]
        identifier = hashlib.sha256(json.dumps(key).encode()).hexdigest()
        existing = await self.registry.search(principal, draft.name, 8)
        for tool in existing:
            number = tool.visible_version(principal)
            if number is not None and tool.version(number).name == draft.name:
                return self.describe(tool, number)
        inputs, outputs = await self.validate(draft)
        version = Version(
            **draft.model_dump(),
            number=1,
            input_schema=inputs,
            output_schema=outputs,
            change="Created",
        )
        tool = Tool(id=identifier, owner=principal, versions=(version,), active=1)
        if authorize is not None and not await authorize():
            raise ToolUnavailable("authorization changed")
        if not await self.registry.save(tool, None):
            tool, _ = await self.lookup(principal, identifier, owner=True)
        return self.describe(tool, tool.active)

    async def update(
        self,
        principal: Principal,
        identifier: str,
        expected_version: int,
        draft: Draft,
        change: str,
        *,
        authorize: Callable[[], Awaitable[bool]] | None = None,
    ) -> dict:
        tool, active = await self.lookup(principal, identifier, owner=True)
        if active != expected_version:
            raise Conflict("active version changed")
        if draft.name != tool.version(1).name or len(tool.versions) >= 24:
            raise ValueError("name is immutable and tools support at most 24 versions")
        inputs, outputs = await self.validate(draft, tool.versions)
        number = len(tool.versions) + 1
        version = Version(
            **draft.model_dump(),
            number=number,
            input_schema=inputs,
            output_schema=outputs,
            change=change,
        )
        if authorize is not None and not await authorize():
            raise ToolUnavailable("authorization changed")
        tool = await self.change(
            tool, active=number, versions=(*tool.versions, version)
        )
        return self.describe(tool, number)

    async def test(self, principal: Principal, identifier: str) -> dict:
        tool, number = await self.lookup(principal, identifier, owner=True)
        await self.validate(tool.version(number), tool.versions[:number])
        return {"passed": True, "version": number}

    async def execute_source(
        self, draft: Draft, arguments: dict[str, JsonValue], fetch: Fetch | None
    ) -> JsonValue:
        if draft.permissions:
            return await self.sandbox.run(draft.source, arguments, fetch)
        return await self.sandbox.run(draft.source, arguments)

    async def execute(
        self,
        principal: Principal,
        identifier: str,
        arguments: dict[str, JsonValue],
        *,
        invoke: Invoke | None = None,
    ) -> JsonValue:
        """Run a tool. One that reaches outside the sandbox goes through `invoke`, which
        authorizes that single call, and only in a version an administrator reviewed."""
        tool, number = await self.lookup(principal, identifier)
        if not tool.version(number).permissions:
            return await self.run(tool, number, arguments)
        if invoke is None:
            raise ToolUnavailable("tool requires unsupported capabilities")
        if tool.published_version(principal) != number:
            raise ToolUnavailable(
                "a tool that reads from the network runs only in a version an "
                "administrator approved; publish it first"
            )
        self.check_arguments(tool, number, arguments)
        return await invoke(tool, number, arguments)

    def check_arguments(self, tool: Tool, number: int, arguments: dict[str, JsonValue]):
        version = tool.version(number)
        if version.dependencies or not self.allows(version):
            raise ToolUnavailable("tool requires unsupported capabilities")
        if json_size(arguments) > 8192 or not matches(version.input_schema, arguments):
            raise ValueError("arguments do not match tool schema or size limit")

    async def run(
        self, tool: Tool, number: int, arguments: dict[str, JsonValue]
    ) -> JsonValue:
        """Run a version the caller has already resolved and authorized."""
        self.check_arguments(tool, number, arguments)
        version = tool.version(number)
        try:
            fetch = self.network.reader(version.permissions) if self.network else None
            result = await self.execute_source(version, arguments, fetch)
            if not matches(version.output_schema, result):
                raise SandboxError("result does not match tool schema")
        except SandboxError:
            await self.registry.record(tool.id, number, False)
            raise
        await self.registry.record(tool.id, number, True)
        return result

    async def request_publication(
        self,
        principal: Principal,
        identifier: str,
        scope: SharedScope,
        config: AutonomousTools,
    ) -> dict:
        tool, number = await self.lookup(principal, identifier, owner=True)
        if (
            config.sharing == "private"
            or (scope == "workspace" and config.sharing != "workspace_approved")
            or (
                scope == "team"
                and (not principal.team or principal.team != tool.owner.team)
            )
        ):
            raise ToolUnavailable("sharing scope unavailable")
        pending = Publication(version=number, scope=scope)
        if tool.pending != pending:
            await self.change(tool, pending=pending)
        return {"status": "pending_approval", "id": identifier, **pending.model_dump()}

    async def approve(
        self,
        workspace: str,
        identifier: str,
        version: int,
        scope: SharedScope,
        *,
        allowed_users: frozenset[str] = frozenset(),
    ) -> Tool:
        """Called by trusted host code after authenticating the approver."""
        tool = await self.registry.get(identifier)
        approval = Publication(version=version, scope=scope)
        if (
            tool is None
            or tool.owner.workspace != workspace
            or tool.pending != approval
        ):
            raise ToolUnavailable("publication request unavailable")
        return await self.change(
            tool,
            published=ApprovedPublication(
                **approval.model_dump(), allowed_users=allowed_users
            ),
            pending=None,
        )

    async def rollback(
        self, principal: Principal, identifier: str, version: int
    ) -> dict:
        tool, _ = await self.lookup(principal, identifier, owner=True)
        tool.version(version)
        tool = await self.change(tool, active=version, pending=None)
        return self.describe(tool, version)

    async def change(self, tool: Tool, **fields: Any) -> Tool:
        replacement = tool.model_copy(
            update={**fields, "revision": tool.revision + 1, "updated_at": now()}
        )
        if not await self.registry.save(replacement, tool.revision):
            raise Conflict("tool changed concurrently")
        return replacement
