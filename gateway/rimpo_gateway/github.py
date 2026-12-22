"""A few fixed reads from GitHub, and creating an issue, for one connection."""

import asyncio
import json
import re
from collections.abc import Awaitable, Callable
from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta
from hashlib import sha256
from pathlib import Path
from typing import Annotated, Any, ClassVar, Literal

import httpx
import jwt
from cryptography.exceptions import UnsupportedAlgorithm
from pydantic import (
    AfterValidator,
    AwareDatetime,
    BaseModel,
    ConfigDict,
    Field,
    StringConstraints,
    ValidationError,
)

from .integrations import read_secret

API = "https://api.github.com"
READ_SECONDS = 15
MAX_RESPONSE_BYTES = 2 * 1024 * 1024
# What reaches the model, as it is escaped there. Two reads fit in one run's context.
MAX_OUTPUT_BYTES = 8192
MAX_ITEMS = 20
MAX_BODY = 4000
# Asked for by name, so that a token never carries what else the App was granted.
PERMISSIONS = {
    name: "read"
    for name in (
        "actions",
        "checks",
        "issues",
        "metadata",
        "pull_requests",
        "statuses",
    )
}
# For creating one issue, in one repository. Never mixed with the token for reads.
WRITE_PERMISSIONS = {"issues": "write", "metadata": "read"}
MAX_ISSUE_TITLE = 256
MAX_ISSUE_BODY = 8000
RENEW_BEFORE = timedelta(minutes=5)
MAX_RATE_WAIT = timedelta(hours=1)
# Text that GitHub's own pages do not show: comments, and invisible tag characters.
HIDDEN = re.compile(r"<!--.*?(?:-->|\Z)|[\U000E0000-\U000E007F]", re.DOTALL)

Check = Callable[[], Awaitable[None]]


class GitHubError(ValueError):
    """A request that did not work. The text is ours, never GitHub's."""


class Unavailable(GitHubError):
    """Not there, or not readable with this credential: GitHub does not say which."""


class NotSent(GitHubError):
    """GitHub never got the request."""


class RateLimited(GitHubError):
    """GitHub took no request, or turned this one away."""


class Unconfirmed(ValueError):
    """The request left, and nothing says whether it had an effect."""


def _not_dots(value: str) -> str:
    if value.partition("/")[2] in (".", ".."):
        raise ValueError("invalid repository")
    return value


Repository = Annotated[
    str,
    StringConstraints(
        pattern=r"^[A-Za-z0-9][A-Za-z0-9_-]{0,99}/[A-Za-z0-9._-]{1,100}$"
    ),
    AfterValidator(_not_dots),
]
Number = Annotated[int, Field(ge=1, le=2**31 - 1)]
# A comma would separate two labels.
Label = Annotated[str, StringConstraints(pattern=r"^[^,\x00-\x1f]{1,50}$")]


# What GitHub would read as a mention once it has drawn the text, also when the sign or
# the name is written as an HTML entity.
MENTION = re.compile(
    r"(?<![A-Za-z0-9])(@|&#0*64;|&#[xX]0*40;|&commat;)(?=[A-Za-z0-9&])"
)


def without_mentions(text: str) -> str:
    """A visible space keeps GitHub from notifying anyone, also inside code."""
    return MENTION.sub(r"\1 ", text)


def _one_line(value: str) -> str:
    if not value.strip() or "\n" in value:
        raise ValueError("invalid title")
    return value


class NewIssue(BaseModel):
    """An issue exactly as it is approved and posted."""

    model_config = ConfigDict(extra="forbid")

    repository: Repository
    title: Annotated[
        str, StringConstraints(max_length=MAX_ISSUE_TITLE), AfterValidator(_one_line)
    ]
    body: str = Field(max_length=MAX_ISSUE_BODY)
    labels: list[Label] = Field(default_factory=list, max_length=5)


class GitHubApp(BaseModel):
    """Identifies the App and its installation. Its private key is in a file."""

    model_config = ConfigDict(extra="forbid")

    id: Number
    installation_id: Number


# --- What GitHub answers, as far as it is used


class Answer(BaseModel):
    pass


class User(Answer):
    login: str


class Named(Answer):
    name: str


class Ref(Answer):
    ref: str
    sha: str = Field(pattern=r"^[0-9a-f]{40,64}$")


class RepositoryAnswer(Answer):
    full_name: str
    description: str | None = None
    private: bool
    archived: bool = False
    default_branch: str
    language: str | None = None
    topics: list[str] = []
    open_issues_count: int
    pushed_at: str | None = None


class PullAnswer(Answer):
    number: int
    title: str
    user: User | None = None
    state: str
    draft: bool = False
    created_at: str
    updated_at: str
    head: Ref
    base: Ref


class PullDetailAnswer(PullAnswer):
    body: str | None = None
    merged: bool = False
    mergeable: bool | None = None
    commits: int
    changed_files: int
    additions: int
    deletions: int


class ReviewAnswer(Answer):
    user: User | None = None
    state: str


class CheckRunAnswer(Answer):
    name: str
    status: str
    conclusion: str | None = None


class CheckRunsAnswer(Answer):
    total_count: int
    check_runs: list[CheckRunAnswer]


class StatusAnswer(Answer):
    context: str
    state: str


class StatusesAnswer(Answer):
    total_count: int
    statuses: list[StatusAnswer]


class IssueAnswer(Answer):
    number: int
    title: str
    user: User | None = None
    state: str
    state_reason: str | None = None
    labels: list[Named | str] = []
    assignees: list[User] | None = None
    comments: int = 0
    created_at: str
    updated_at: str
    body: str | None = None
    # GitHub lists pull requests as issues too.
    pull_request: dict | None = None


class CreatedAnswer(Answer):
    number: Number


class RunAnswer(Answer):
    name: str | None = None
    display_title: str = ""
    run_number: int
    event: str
    head_branch: str | None = None
    status: str | None = None
    conclusion: str | None = None
    created_at: str


class RunsAnswer(Answer):
    workflow_runs: list[RunAnswer]


class InstallationAnswer(Answer):
    class Item(Answer):
        full_name: str

    token: str = Field(pattern=r"^[\x21-\x7e]+$", repr=False)
    expires_at: AwareDatetime
    permissions: dict[str, str] = {}
    repositories: list[Item] = []


# --- What the model gets from it


def shown(text: str | None, limit: int = 200) -> str | None:
    return None if text is None else HIDDEN.sub("", text).strip()[:limit]


def login(user: User | None) -> str | None:
    return shown(user.login) if user else None


def pull(item: PullAnswer) -> dict:
    return {
        "number": item.number,
        "title": shown(item.title),
        "author": login(item.user),
        "draft": item.draft,
        "from": shown(item.head.ref),
        "into": shown(item.base.ref),
        "created_at": item.created_at,
        "updated_at": item.updated_at,
    }


def issue(item: IssueAnswer) -> dict:
    labels = [x if isinstance(x, str) else x.name for x in item.labels]
    return {
        "number": item.number,
        "title": shown(item.title),
        "author": login(item.user),
        "state": item.state,
        "labels": [shown(label, 50) for label in labels[:10]],
        "assignees": [login(user) for user in (item.assignees or [])[:10]],
        "comments": item.comments,
        "created_at": item.created_at,
        "updated_at": item.updated_at,
    }


def with_body(data: dict, body: str | None) -> dict:
    text = shown(body, MAX_BODY + 1) or ""
    return {
        **data,
        "body": text[:MAX_BODY],
        **({"truncated": True} if len(text) > MAX_BODY else {}),
    }


def bounded(data: dict) -> dict:
    """Shorten a long body first, then drop items from the end of the longest list."""
    while len(json.dumps(data).encode()) > MAX_OUTPUT_BYTES:
        data["truncated"] = True
        lists = [value for value in data.values() if isinstance(value, list) and value]
        if len(data.get("body", "")) > (1000 if lists else 0):
            data["body"] = data["body"][: len(data["body"]) // 2]
        elif lists:
            max(lists, key=len).pop()
        else:
            raise GitHubError("GitHub's answer is too large")
    return data


# --- The operations. Their names and arguments are all a model can choose.


class Reader:
    """Reads for one call: one connection, one of its repositories."""

    def __init__(self, get: Callable[..., Awaitable[Any]], repository: str):
        self._get = get
        self._base = f"/repos/{repository}"

    async def get[T: Answer](self, shape: type[T], path: str = "", **params) -> T:
        return parse(shape, await self._get(self._base + path, params))

    async def list[T: Answer](self, shape: type[T], path: str, **params) -> list[T]:
        items = await self._get(self._base + path, params)
        if not isinstance(items, list):
            raise GitHubError("GitHub's answer was not understood")
        return [parse(shape, item) for item in items]


def parse[T: Answer](shape: type[T], data: Any) -> T:
    try:
        return shape.model_validate(data)
    except ValidationError:
        # The original error repeats the answer.
        raise GitHubError("GitHub's answer was not understood") from None


class Operation(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: ClassVar[str]
    usage: ClassVar[str]

    repository: Repository

    async def read(self, github: Reader) -> dict:
        raise NotImplementedError


class Overview(Operation):
    name = "repository_overview"
    usage = "repository_overview(repository)"

    async def read(self, github: Reader) -> dict:
        found = await github.get(RepositoryAnswer)
        return {
            "repository": found.full_name,
            "description": shown(found.description, 500),
            "private": found.private,
            "archived": found.archived,
            "default_branch": shown(found.default_branch),
            "language": found.language,
            "topics": [shown(topic, 50) for topic in found.topics[:MAX_ITEMS]],
            "open_issues_and_pull_requests": found.open_issues_count,
            "last_push": found.pushed_at,
        }


class OpenPullRequests(Operation):
    name = "open_pull_requests"
    usage = "open_pull_requests(repository)"

    async def read(self, github: Reader) -> dict:
        found = await github.list(
            PullAnswer,
            "/pulls",
            state="open",
            sort="updated",
            direction="desc",
            per_page=MAX_ITEMS + 1,
        )
        return {
            "pull_requests": [pull(item) for item in found[:MAX_ITEMS]],
            "more": len(found) > MAX_ITEMS,
        }


class PullRequest(Operation):
    name = "pull_request"
    usage = "pull_request(repository, number)"

    number: Number

    async def read(self, github: Reader) -> dict:
        found = await github.get(PullDetailAnswer, f"/pulls/{self.number}")
        data = {
            **pull(found),
            "state": "merged" if found.merged else found.state,
            "mergeable": found.mergeable,
            "commits": found.commits,
            "changed_files": found.changed_files,
            "additions": found.additions,
            "deletions": found.deletions,
        }
        unavailable = []
        try:
            data |= await self.reviews(github)
        except Unavailable:
            unavailable.append("reviews")
        try:
            data |= await self.checks(github, found.head.sha)
        except Unavailable:
            # Fine-grained tokens have no permission for check runs.
            unavailable.append("checks")
        try:
            data |= await self.statuses(github, found.head.sha)
        except Unavailable:
            unavailable.append("statuses")
        if unavailable:
            data["could_not_read"] = unavailable
        return with_body(data, found.body)

    async def reviews(self, github: Reader) -> dict:
        found = await github.list(
            ReviewAnswer, f"/pulls/{self.number}/reviews", per_page=100
        )
        latest = {}
        for review in found:
            # A later comment does not take back an approval or a request for changes.
            if review.state != "COMMENTED" or login(review.user) not in latest:
                latest[login(review.user)] = review.state.lower()
        return {
            "reviews": [
                {"reviewer": reviewer, "state": state}
                for reviewer, state in list(latest.items())[:MAX_ITEMS]
            ],
            "more_reviews": len(latest) > MAX_ITEMS or len(found) == 100,
        }

    async def checks(self, github: Reader, sha: str) -> dict:
        found = await github.get(
            CheckRunsAnswer, f"/commits/{sha}/check-runs", per_page=50
        )
        # The ones that did not pass come first, so that they are never cut.
        runs = sorted(found.check_runs, key=lambda run: run.conclusion == "success")
        return {
            "checks": [
                {
                    "name": shown(run.name, 100),
                    "result": run.conclusion or run.status,
                }
                for run in runs[:MAX_ITEMS]
            ],
            "checks_total": found.total_count,
        }

    async def statuses(self, github: Reader, sha: str) -> dict:
        found = await github.get(StatusesAnswer, f"/commits/{sha}/status", per_page=50)
        items = sorted(found.statuses, key=lambda item: item.state == "success")
        return {
            "statuses": [
                {"name": shown(item.context, 100), "result": item.state}
                for item in items[:MAX_ITEMS]
            ],
            "statuses_total": found.total_count,
        }


class Issues(Operation):
    name = "issues"
    usage = "issues(repository, state=open|closed|all, labels=[])"

    state: Literal["open", "closed", "all"] = "open"
    labels: list[Label] = Field(default_factory=list, max_length=5)

    async def read(self, github: Reader) -> dict:
        page = 50
        found = await github.list(
            IssueAnswer,
            "/issues",
            state=self.state,
            sort="updated",
            direction="desc",
            per_page=page,
            **({"labels": ",".join(self.labels)} if self.labels else {}),
        )
        issues = [item for item in found if item.pull_request is None]
        return {
            "issues": [issue(item) for item in issues[:MAX_ITEMS]],
            "more": len(issues) > MAX_ITEMS or len(found) == page,
        }


class Issue(Operation):
    name = "issue"
    usage = "issue(repository, number)"

    number: Number

    async def read(self, github: Reader) -> dict:
        found = await github.get(IssueAnswer, f"/issues/{self.number}")
        if found.pull_request is not None:
            raise GitHubError("that number is a pull request; use pull_request")
        return with_body(
            {**issue(found), "state_reason": found.state_reason}, found.body
        )


class WorkflowRuns(Operation):
    name = "workflow_runs"
    usage = "workflow_runs(repository)"

    async def read(self, github: Reader) -> dict:
        found = await github.get(
            RunsAnswer,
            "/actions/runs",
            per_page=MAX_ITEMS,
            exclude_pull_requests="true",
        )
        return {
            "workflow_runs": [
                {
                    "workflow": shown(run.name, 100),
                    "title": shown(run.display_title),
                    "number": run.run_number,
                    "event": run.event,
                    "branch": shown(run.head_branch),
                    "result": run.conclusion or run.status,
                    "created_at": run.created_at,
                }
                for run in found.workflow_runs[:MAX_ITEMS]
            ]
        }


OPERATIONS: dict[str, type[Operation]] = {
    operation.name: operation
    for operation in (
        Overview,
        OpenPullRequests,
        PullRequest,
        Issues,
        Issue,
        WorkflowRuns,
    )
}


# --- The connection to GitHub


@dataclass(frozen=True)
class Access:
    """What a request needs to know about its connection."""

    id: str
    revision: int
    repositories: tuple[str, ...]
    app: GitHubApp | None


@dataclass(frozen=True)
class Minted:
    revision: int
    key: bytes
    expires_at: datetime
    token: str = field(repr=False)


class GitHub:
    def __init__(self, http: httpx.AsyncClient, keys: Path | None):
        """`http` must not follow redirects or keep cookies."""
        self.http = http
        self.keys = keys
        self.minted: dict[str, Minted] = {}
        self.limited: dict[str, datetime] = {}

    def forget(self, connection_id: str):
        self.minted.pop(connection_id, None)
        self.limited.pop(connection_id, None)

    def credential(self, access: Access) -> str:
        """The App's private key or the token, read anew so that removing it is enough."""
        try:
            if self.keys is None:
                raise ValueError
            if access.app is None:
                return self.personal(f"{access.id}.token")
            pem = (self.keys / f"{access.id}.pem").read_text(encoding="utf-8")
            self.assertion(access.app, pem)
            return pem
        except (
            OSError,
            TypeError,
            ValueError,
            jwt.PyJWTError,
            UnsupportedAlgorithm,
        ):
            raise GitHubError(
                "the credential of this connection is missing or invalid"
            ) from None

    def personal(self, name: str) -> str:
        """A token someone made on GitHub."""
        if self.keys is None:
            raise ValueError
        token = read_secret(self.keys / name)
        # Classic tokens reach everything their owner does, and can write.
        if not token.startswith("github_pat_"):
            raise ValueError
        return token

    def write_credential(self, access: Access) -> str:
        """As above, for creating issues. A token for reads is never used for it."""
        if access.app is not None:
            return self.credential(access)
        try:
            return self.personal(f"{access.id}.write.token")
        except (OSError, ValueError):
            raise GitHubError(
                "the write credential of this connection is missing or invalid"
            ) from None

    @staticmethod
    def assertion(app: GitHubApp, pem: str) -> str:
        now = datetime.now(UTC)
        return jwt.encode(
            {
                # Allows for a clock ahead of GitHub's.
                "iat": now - timedelta(seconds=60),
                "exp": now + timedelta(minutes=8),
                "iss": str(app.id),
            },
            pem,
            algorithm="RS256",
        )

    def check_limit(self, access: Access):
        until = self.limited.get(access.id)
        if until and until > datetime.now(UTC):
            raise RateLimited(
                f"GitHub's request limit was reached; try again after {until:%H:%M} UTC"
            )

    async def read(self, access: Access, operation: Operation, check: Check) -> dict:
        """`check` raises once the connection no longer allows this; it runs before every
        request, and again before the answer is used."""

        async def get(path: str, params: dict) -> Any:
            return await self.get(access, path, params, check)

        try:
            async with asyncio.timeout(READ_SECONDS):
                data = await operation.read(Reader(get, operation.repository))
        except TimeoutError:
            raise GitHubError("GitHub took too long to answer") from None
        await check()
        return bounded(data)

    async def get(self, access: Access, path: str, params: dict, check: Check) -> Any:
        async def attempt() -> tuple[int, Any]:
            await check()
            token = await self.token(access)
            # Getting a token can take a request of its own.
            await check()
            return await self.send(access, "GET", path, token, params=params)

        status, data = await attempt()
        if status == 401 and access.app is not None:
            # Expired or revoked early. A new one is worth one more try.
            self.minted.pop(access.id, None)
            status, data = await attempt()
        if status == 200:
            return data
        if status == 401:
            raise GitHubError("GitHub refused the credential of this connection")
        if status in (403, 404, 410):
            raise Unavailable("not found, or this connection may not read it")
        if 300 <= status < 400:
            raise GitHubError(
                "the repository moved; an administrator has to update the connection"
            )
        raise GitHubError(f"GitHub answered with status {status}")

    async def token(self, access: Access) -> str:
        credential = self.credential(access)
        if access.app is None:
            return credential
        key = sha256(credential.encode()).digest()
        minted = self.minted.get(access.id)
        if (
            minted
            and (minted.revision, minted.key) == (access.revision, key)
            and minted.expires_at - RENEW_BEFORE > datetime.now(UTC)
        ):
            return minted.token
        answer = await self.mint(
            access, access.app, credential, access.repositories, PERMISSIONS
        )
        self.minted[access.id] = Minted(
            access.revision, key, answer.expires_at, answer.token
        )
        return answer.token

    async def mint(
        self,
        access: Access,
        app: GitHubApp,
        credential: str,
        repositories: tuple[str, ...],
        permissions: dict[str, str],
    ) -> InstallationAnswer:
        status, data = await self.send(
            access,
            "POST",
            f"/app/installations/{app.installation_id}/access_tokens",
            self.assertion(app, credential),
            json={
                "repositories": [name.partition("/")[2] for name in repositories],
                "permissions": permissions,
            },
        )
        if status != 201:
            raise GitHubError(
                "GitHub gave no access: check the App's key, installation, "
                "repositories and permissions"
            )
        answer = parse(InstallationAnswer, data)
        asked = {name.casefold() for name in repositories}
        if any(
            level != "read" and permissions.get(name) != level
            for name, level in answer.permissions.items()
        ) or any(
            item.full_name.casefold() not in asked for item in answer.repositories
        ):
            raise GitHubError("GitHub gave more access than this connection allows")
        return answer

    async def create_issue(self, access: Access, issue: NewIssue, check: Check) -> int:
        """Post it once, and return its number. Unconfirmed means that it may exist;
        any other error, that it doesn't."""
        sent = False
        try:
            async with asyncio.timeout(READ_SECONDS):
                await check()
                token = self.write_credential(access)
                if access.app is not None:
                    # Used once and not kept.
                    repository = (issue.repository,)
                    token = (
                        await self.mint(
                            access, access.app, token, repository, WRITE_PERMISSIONS
                        )
                    ).token
                await check()
                sent = True
                status, data = await self.send(
                    access,
                    "POST",
                    f"/repos/{issue.repository}/issues",
                    token,
                    json=issue.model_dump(exclude={"repository"}),
                )
                if status == 201:
                    return parse(CreatedAnswer, data).number
        except (NotSent, RateLimited):
            raise
        except (GitHubError, TimeoutError) as error:
            if sent:
                raise Unconfirmed("GitHub did not confirm the issue") from None
            if isinstance(error, TimeoutError):
                raise GitHubError("GitHub took too long to answer") from None
            raise
        if status == 401:
            raise GitHubError("GitHub refused the credential of this connection")
        if status in (403, 404, 410):
            raise GitHubError(
                "the repository was not found, has issues turned off, or this "
                "connection may not write there"
            )
        if 300 <= status < 400:
            raise GitHubError(
                "the repository moved; an administrator has to update the connection"
            )
        if 400 <= status < 500 and status != 408:
            raise GitHubError(f"GitHub did not take the issue (status {status})")
        raise Unconfirmed("GitHub did not confirm the issue")

    async def send(
        self, access: Access, method: str, path: str, token: str, **options
    ) -> tuple[int, Any]:
        self.check_limit(access)
        body = bytearray()
        try:
            async with self.http.stream(
                method,
                API + path,
                headers={
                    "Authorization": f"Bearer {token}",
                    "Accept": "application/vnd.github+json",
                    "X-GitHub-Api-Version": "2022-11-28",
                },
                **options,
            ) as response:
                async for chunk in response.aiter_bytes():
                    body += chunk
                    if len(body) > MAX_RESPONSE_BYTES:
                        raise Unavailable("GitHub's answer is too large")
        except (httpx.ConnectError, httpx.ConnectTimeout, httpx.PoolTimeout):
            raise NotSent("GitHub could not be reached") from None
        except httpx.HTTPError:
            raise GitHubError("GitHub could not be reached") from None
        self.note_limit(access, response, body)
        if response.status_code not in (200, 201):
            return response.status_code, None
        try:
            return response.status_code, json.loads(body)
        except (ValueError, RecursionError):
            raise GitHubError("GitHub's answer was not understood") from None

    def note_limit(self, access: Access, response: httpx.Response, body: bytearray):
        """Stop asking until GitHub says so, instead of making the limit worse."""
        headers = response.headers
        retry, spent = (
            headers.get("retry-after"),
            headers.get("x-ratelimit-remaining") == "0",
        )
        if response.status_code != 429 and not (
            response.status_code == 403
            and (retry or spent or b"rate limit" in body.lower())
        ):
            return
        now = datetime.now(UTC)
        wait = timedelta(minutes=1)
        try:
            if retry:
                wait = timedelta(seconds=int(retry))
            elif spent:
                reset = int(headers.get("x-ratelimit-reset", ""))
                wait = datetime.fromtimestamp(reset, UTC) - now
        except (ValueError, OverflowError, OSError):
            pass
        wait = min(max(wait, timedelta(seconds=1)), MAX_RATE_WAIT)
        self.limited[access.id] = now + wait
        self.check_limit(access)
