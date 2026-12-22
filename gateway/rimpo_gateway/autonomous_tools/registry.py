import asyncio
import json
import sqlite3
from contextlib import closing
from datetime import UTC, datetime
from pathlib import Path
from typing import Annotated, Literal, Protocol

from pydantic import BaseModel, ConfigDict, Field, JsonValue

SharedScope = Literal["team", "workspace"]
HostPermission = Annotated[str, Field(pattern=r"^https://[a-z0-9.-]{4,253}$")]


def now() -> datetime:
    return datetime.now(UTC)


class Record(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)


class Principal(Record):
    workspace: str
    user: str
    agent: str
    team: str | None = None


class Case(Record):
    arguments: dict[str, JsonValue]
    expected: JsonValue
    # What the addresses the tool reads answer in this case. Tests use no network.
    responses: Annotated[dict[str, JsonValue], Field(max_length=4)] = {}


class Draft(Record):
    name: Annotated[str, Field(pattern=r"^[a-z][a-z0-9_]{0,63}$")]
    description: Annotated[str, Field(min_length=1, max_length=512)]
    source: Annotated[str, Field(min_length=1, max_length=8192)]
    cases: Annotated[tuple[Case, ...], Field(min_length=1, max_length=8)]
    # Hosts it reads from, as "https://api.example.org".
    permissions: Annotated[tuple[HostPermission, ...], Field(max_length=4)] = ()


class Version(Draft):
    number: int
    input_schema: dict
    output_schema: dict
    created_at: datetime = Field(default_factory=now)
    change: str = Field(max_length=512)
    dependencies: tuple[str, ...] = ()
    validated: Literal[True] = True


class Publication(Record):
    version: int
    scope: SharedScope


class ApprovedPublication(Publication):
    allowed_users: frozenset[str] = Field(default_factory=frozenset, max_length=100)
    approved_at: datetime = Field(default_factory=now)


class Tool(Record):
    id: str
    owner: Principal
    revision: int = 0
    versions: tuple[Version, ...]
    active: int
    pending: Publication | None = None
    published: ApprovedPublication | None = None
    created_at: datetime = Field(default_factory=now)
    updated_at: datetime = Field(default_factory=now)

    def version(self, number: int) -> Version:
        if not 1 <= number <= len(self.versions):
            raise ValueError("unknown version")
        return self.versions[number - 1]

    def owns(self, principal: Principal) -> bool:
        return (
            self.owner.workspace == principal.workspace
            and self.owner.user == principal.user
            and self.owner.agent == principal.agent
            and self.owner.team == principal.team
        )

    def visible_version(self, principal: Principal) -> int | None:
        if self.owns(principal):
            return self.active
        return self.published_version(principal)

    def published_version(self, principal: Principal) -> int | None:
        """The approved version, even for the owner, whose active one may be unreviewed."""
        publication = self.published
        if (
            publication
            and self.owner.workspace == principal.workspace
            and (
                self.owner.user == principal.user
                or principal.user in publication.allowed_users
            )
            and (publication.scope == "workspace" or self.owner.team == principal.team)
        ):
            return publication.version
        return None


class Registry(Protocol):
    async def get(self, identifier: str) -> Tool | None: ...
    async def search(
        self, principal: Principal, query: str, limit: int, after: str = ""
    ) -> list[Tool]: ...
    async def save(self, tool: Tool, expected: int | None) -> bool: ...
    async def record(self, identifier: str, version: int, success: bool) -> None: ...
    async def metrics(self, identifier: str, version: int) -> dict[str, int]: ...


class SQLiteRegistry:
    def __init__(self, path: Path):
        self.path = path

    def connect(self) -> sqlite3.Connection:
        db = sqlite3.connect(self.path)
        db.execute(
            "CREATE TABLE IF NOT EXISTS tools (id TEXT PRIMARY KEY, revision INTEGER, "
            "workspace TEXT, user TEXT, payload TEXT)"
        )
        db.execute(
            "CREATE TABLE IF NOT EXISTS metrics (id TEXT, version INTEGER, success INTEGER, "
            "failure INTEGER, PRIMARY KEY(id, version))"
        )
        return db

    async def get(self, identifier: str) -> Tool | None:
        def read():
            with closing(self.connect()) as db, db:
                row = db.execute(
                    "SELECT payload FROM tools WHERE id = ?", (identifier,)
                ).fetchone()
                return Tool.model_validate_json(row[0]) if row else None

        return await asyncio.to_thread(read)

    async def search(
        self, principal: Principal, query: str, limit: int, after: str = ""
    ) -> list[Tool]:
        def read():
            matches = []
            with closing(self.connect()) as db, db:
                rows = db.execute(
                    "SELECT payload FROM tools WHERE workspace=? AND id>? ORDER BY id",
                    (principal.workspace, after),
                )
                for (payload,) in rows:
                    tool = Tool.model_validate_json(payload)
                    if matches_query(tool, principal, query):
                        matches.append(tool)
                        if len(matches) >= limit:
                            break
            return matches

        return await asyncio.to_thread(read)

    async def save(self, tool: Tool, expected: int | None) -> bool:
        def write():
            payload = tool.model_dump_json()
            with closing(self.connect()) as db, db:
                if expected is None:
                    cursor = db.execute(
                        "INSERT OR IGNORE INTO tools VALUES (?, ?, ?, ?, ?)",
                        (
                            tool.id,
                            tool.revision,
                            tool.owner.workspace,
                            tool.owner.user,
                            payload,
                        ),
                    )
                else:
                    cursor = db.execute(
                        "UPDATE tools SET revision=?, payload=? WHERE id=? AND revision=?",
                        (tool.revision, payload, tool.id, expected),
                    )
                return cursor.rowcount == 1

        return await asyncio.to_thread(write)

    async def record(self, identifier: str, version: int, success: bool) -> None:
        def write():
            with closing(self.connect()) as db, db:
                db.execute(
                    "INSERT INTO metrics VALUES (?, ?, ?, ?) ON CONFLICT(id, version) "
                    "DO UPDATE SET success=success+excluded.success, failure=failure+excluded.failure",
                    (identifier, version, int(success), int(not success)),
                )

        await asyncio.to_thread(write)

    async def metrics(self, identifier: str, version: int) -> dict[str, int]:
        def read():
            with closing(self.connect()) as db, db:
                row = db.execute(
                    "SELECT success, failure FROM metrics WHERE id=? AND version=?",
                    (identifier, version),
                ).fetchone()
                success, failure = row or (0, 0)
                return {
                    "executions": success + failure,
                    "success": success,
                    "failure": failure,
                }

        return await asyncio.to_thread(read)


def matches_query(tool: Tool, principal: Principal, query: str) -> bool:
    number = tool.visible_version(principal)
    if number is None:
        return False
    version = tool.version(number)
    return query.casefold() in f"{version.name} {version.description}".casefold()


def json_size(value: JsonValue) -> int:
    return len(json.dumps(value, allow_nan=False).encode())
