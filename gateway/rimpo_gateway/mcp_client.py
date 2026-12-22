"""Tools of MCP servers that the operator listed.

A server is trusted with its own credential and with the arguments an administrator approved,
and with nothing else: what it says about its tools and what they answer is untrusted."""

import asyncio
import ipaddress
import json
import logging
import re
import socket
from collections.abc import AsyncIterator, Awaitable, Callable
from dataclasses import dataclass
from hashlib import sha256
from pathlib import Path
from typing import Annotated, Any

import httpx2
from mcp import ClientSession
from mcp.client.streamable_http import streamable_http_client
from mcp.shared.exceptions import MCPError
from mcp_types import (
    INVALID_PARAMS,
    METHOD_NOT_FOUND,
    CallToolResult,
    Implementation,
    PaginatedRequestParams,
    TextContent,
)
from mcp_types import Tool as McpTool
from pydantic import JsonValue, StringConstraints

from .autonomous_tools.network import HOST, permission
from .github import HIDDEN, Check, Unconfirmed
from .integrations import read_secret
from .visible_text import visible, visible_json

# The SDK writes messages, answers and parsing errors with their content to these.
for logger in ("mcp.client", "mcp.shared", "client"):
    logging.getLogger(logger).setLevel(logging.CRITICAL + 1)
logging.getLogger("httpcore2").setLevel(logging.INFO)

CALL_SECONDS = 20
TOO_SLOW = "the server took too long to answer"
MAX_RESPONSE_BYTES = 2 * 1024 * 1024
MAX_PAGES = 20
MAX_TOOLS = 500
# As escaped for the model. A definition and an answer fit in one run's context.
MAX_DEFINITION_BYTES = 8192
MAX_OUTPUT_BYTES = 8192
# The model has to repeat an approved call, so it must fit in what it is shown of those.
MAX_ARGUMENT_BYTES = 3000

SERVER_NAME = re.compile(r"[a-z0-9][a-z0-9_-]{0,63}")
ServerName = Annotated[str, StringConstraints(pattern=rf"^{SERVER_NAME.pattern}$")]
ToolName = Annotated[str, StringConstraints(pattern=r"^[A-Za-z0-9_.-]{1,128}$")]
Digest = Annotated[str, StringConstraints(pattern=r"^[0-9a-f]{64}$")]
Resolve = Callable[[str, int], Awaitable[list[str]]]


class McpError(ValueError):
    """A call that had no effect. The text is ours, never the server's."""


class NotAccepted(McpError):
    """The server turned the call down before doing anything."""


class DefinitionChanged(McpError):
    """The tool is not the one an administrator reviewed."""

    def __init__(self, reason: str):
        self.reason = reason
        super().__init__(
            f"the server {reason} this tool since it was allowed. It is stopped until an "
            "administrator reviews it"
        )


@dataclass(frozen=True)
class Server:
    name: str
    url: httpx2.URL
    # Whether it may be inside the operator's network.
    private: bool = False

    @property
    def permission(self) -> str:
        port = f":{self.url.port}" if self.url.port else ""
        return permission(self.url.host) + port


def parse_servers(raw: str, private: str = "") -> dict[str, Server]:
    """`name=https://host/path` entries, and the hosts that may have a private address."""
    private_hosts = {
        item.strip().lower() for item in private.split(",") if item.strip()
    }
    servers = {}
    for item in filter(None, (item.strip() for item in raw.split(","))):
        name, _, address = item.partition("=")
        try:
            url = httpx2.URL(address)
        except (httpx2.InvalidURL, TypeError, ValueError):
            raise ValueError("invalid MCP server address") from None
        if (
            not SERVER_NAME.fullmatch(name)
            or name in servers
            or url.scheme != "https"
            or not HOST.fullmatch(url.host)
            or url.userinfo
            or url.query
            or url.fragment
        ):
            raise ValueError("MCP servers must be name=https://host/path")
        servers[name] = Server(name, url, url.host in private_hosts)
    if private_hosts - {server.url.host for server in servers.values()}:
        raise ValueError("a private MCP host has no server")
    return servers


# --- The connection


async def resolve_host(host: str, port: int) -> list[str]:
    loop = asyncio.get_running_loop()
    found = await loop.getaddrinfo(host, port, type=socket.SOCK_STREAM)
    return [str(item[4][0]) for item in found]


NAT64 = ipaddress.ip_network("64:ff9b::/96")


def reachable(address: str, private: bool) -> bool:
    """Whether a server may have this address. Metadata services never may."""
    ip = ipaddress.ip_address(address.partition("%")[0])
    if isinstance(ip, ipaddress.IPv6Address):
        inner = ip.ipv4_mapped or ip.sixtofour
        if inner is None and ip in NAT64:
            inner = ipaddress.IPv4Address(int(ip) & 0xFFFFFFFF)
        if ip.teredo:
            return False
        ip = inner or ip
    if ip.is_link_local or ip.is_multicast or ip.is_unspecified:
        return False
    return private or ip.is_global


class Limited(httpx2.AsyncByteStream):
    def __init__(self, stream: Any, transport: "PinnedTransport"):
        self.stream = stream
        self.transport = transport

    async def __aiter__(self) -> AsyncIterator[bytes]:
        size = 0
        chunks = aiter(self.stream)
        while True:
            try:
                async with asyncio.timeout_at(self.transport.deadline):
                    chunk = await anext(chunks)
            except StopAsyncIteration:
                return
            except TimeoutError:
                raise self.transport.refuse(TOO_SLOW) from None
            size += len(chunk)
            if size > MAX_RESPONSE_BYTES:
                raise self.transport.refuse("the server's answer is too large")
            yield chunk

    async def aclose(self):
        await self.stream.aclose()


class PinnedTransport(httpx2.AsyncBaseTransport):
    """Sends to the listed address and nowhere else.

    The name is looked up here and the connection made to the address that was checked, so
    a second lookup can't lead elsewhere. The certificate is still checked for the name."""

    def __init__(
        self, server: Server, inner: httpx2.AsyncBaseTransport, resolve: Resolve
    ):
        self.server = server
        self.inner = inner
        self.resolve = resolve
        # The SDK lets a request it already started go on after it is cancelled. Nothing
        # may be sent once the caller was told how the call ended.
        self.deadline = asyncio.get_running_loop().time() + CALL_SECONDS
        # Why a request was refused. The SDK reports only that it failed.
        self.problem: str | None = None

    def refuse(self, problem: str) -> httpx2.ConnectError:
        self.problem = problem
        return httpx2.ConnectError(problem)

    async def handle_async_request(self, request: httpx2.Request) -> httpx2.Response:
        try:
            async with asyncio.timeout_at(self.deadline):
                return await self.send(request)
        except TimeoutError:
            raise self.refuse(TOO_SLOW) from None

    async def send(self, request: httpx2.Request) -> httpx2.Response:
        if request.method == "GET":
            # A stream for messages the server starts, or to resume one. Not used.
            return httpx2.Response(405)
        if request.url != self.server.url or request.method not in ("POST", "DELETE"):
            raise self.refuse("the server asked for another address")
        host = self.server.url.host
        try:
            addresses = await self.resolve(host, self.server.url.port or 443)
        except OSError:
            addresses = []
        if not addresses:
            raise self.refuse("the server's name was not found")
        if not all(reachable(item, self.server.private) for item in addresses):
            raise self.refuse("the server has a private address")
        headers = request.headers.copy()
        headers["Accept-Encoding"] = "identity"
        response = await self.inner.handle_async_request(
            httpx2.Request(
                request.method,
                request.url.copy_with(host=addresses[0]),
                headers=headers,
                stream=request.stream,
                extensions={**request.extensions, "sni_hostname": host},
            )
        )
        problem = None
        if 300 <= response.status_code < 400:
            problem = "the server answered with a redirect"
        elif response.headers.get("content-encoding", "identity") != "identity":
            problem = "the server's answer is compressed"
        elif response.status_code in (401, 403):
            problem = "the server refused the credential"
        if problem:
            await response.aclose()
            raise self.refuse(problem)
        return httpx2.Response(
            response.status_code,
            headers=response.headers,
            stream=Limited(response.stream, self),
            extensions=response.extensions,
        )

    async def aclose(self):
        await self.inner.aclose()


# --- Definitions and answers


def definition(tool: McpTool) -> dict[str, JsonValue]:
    """All that the server says the tool is. Pictures and private metadata are left out."""
    return tool.model_dump(
        mode="json", by_alias=True, exclude_none=True, exclude={"meta", "icons"}
    )


def digest(definition: dict[str, JsonValue]) -> str:
    return sha256(json.dumps(definition, sort_keys=True).encode()).hexdigest()


def described(definition: dict[str, Any]) -> dict[str, JsonValue]:
    """What the model gets. The server's hints about effects are of no use to it."""
    return {
        name: definition[name]
        for name in ("name", "description", "inputSchema")
        if name in definition
    }


def problem_with(definition: dict[str, Any]) -> str | None:
    """Why this tool can't be allowed, if it can't."""
    text = json.dumps(definition)
    # Line endings may differ. Anything else that is invisible has no good reason.
    plain = json.loads(text.replace("\\r\\n", "\\n").replace("\\r", "\\n"))
    if visible_json(plain) != plain:
        return "its definition has invisible characters"
    if len(json.dumps(described(definition)).encode()) > MAX_DEFINITION_BYTES:
        return "its definition is too long"
    return None


def check_arguments(definition: dict[str, Any], arguments: dict[str, JsonValue]):
    """Catches what would waste an approval. The server checks the rest: its schema is
    not run here, since it can hold patterns that never end and references elsewhere."""
    schema = definition.get("inputSchema", {})
    required, known = schema.get("required"), schema.get("properties")
    if isinstance(required, list):
        for name in required:
            if isinstance(name, str) and name not in arguments:
                raise McpError("a required argument is missing: see the description")
    if (
        schema.get("additionalProperties") is False
        and isinstance(known, dict)
        and arguments.keys() - known.keys()
    ):
        raise McpError("unknown argument: see the description")
    if len(json.dumps(arguments).encode()) > MAX_ARGUMENT_BYTES:
        raise McpError("the arguments are too long")


def answered(result: CallToolResult) -> dict[str, JsonValue]:
    """The text of an answer, cut to what fits."""
    texts = [item.text for item in result.content if isinstance(item, TextContent)]
    if not texts and result.structured_content is not None:
        texts = [json.dumps(result.structured_content)]
    whole = "\n".join(texts)
    text = visible(HIDDEN.sub("", whole[: MAX_OUTPUT_BYTES * 2]))
    cut = len(whole) > MAX_OUTPUT_BYTES * 2
    while len(json.dumps(text).encode()) > MAX_OUTPUT_BYTES:
        text, cut = text[: len(text) * 3 // 4], True
    left_out = sorted(
        {item.type for item in result.content if not isinstance(item, TextContent)}
    )
    return {
        "text": text,
        **({"truncated": True} if cut else {}),
        **({"left_out": list(left_out)} if left_out else {}),
        **({"tool_reported_an_error": True} if result.is_error else {}),
    }


def direct() -> httpx2.AsyncBaseTransport:
    # Ignores proxy settings: a proxy would look the name up again.
    return httpx2.AsyncHTTPTransport(trust_env=False)


class McpClient:
    def __init__(
        self,
        servers: dict[str, Server],
        keys: Path | None,
        connect: Callable[[], httpx2.AsyncBaseTransport] = direct,
        resolve: Resolve = resolve_host,
    ):
        self.servers = servers
        self.keys = keys
        self.connect = connect
        self.resolve = resolve

    def server(self, name: str) -> Server:
        server = self.servers.get(name)
        if server is None:
            raise McpError("the operator has not listed that server")
        return server

    def credential(self, name: str) -> str:
        """Named after the server, so an administrator can't send it to another one."""
        try:
            if self.keys is None:
                raise ValueError
            return read_secret(self.keys / f"{name}.mcp.token")
        except (OSError, ValueError):
            raise McpError(
                "the credential of this server is missing or invalid"
            ) from None

    async def session[T](
        self, name: str, work: Callable[[ClientSession], Awaitable[T]]
    ) -> T:
        """Do something in a session of its own. It offers the server nothing: no
        sampling, elicitation or roots."""
        server = self.server(name)
        token = self.credential(name)
        transport = PinnedTransport(server, self.connect(), self.resolve)
        result: T | None = None
        failure: ValueError | None = None
        try:
            async with (
                asyncio.timeout(CALL_SECONDS),
                httpx2.AsyncClient(
                    transport=transport,
                    trust_env=False,
                    timeout=CALL_SECONDS,
                    headers={
                        "Authorization": f"Bearer {token}",
                        "User-Agent": "rimpo-agent-gateway",
                    },
                ) as http,
                streamable_http_client(
                    str(server.url),
                    http_client=http,
                    max_sse_event_size=MAX_RESPONSE_BYTES,
                    keep_open_on_network_error=True,
                ) as (reader, writer),
                ClientSession(
                    reader,
                    writer,
                    client_info=Implementation(name="rimpo-agent-gateway", version="1"),
                    validate_tool_results=False,
                ) as session,
            ):
                try:
                    await session.initialize()
                    result = await work(session)
                except (McpError, Unconfirmed) as error:
                    # Raised below: the task groups in between would wrap it.
                    failure = error
        except TimeoutError:
            if result is None and failure is None:
                failure = McpError(TOO_SLOW)
        except Exception:  # noqa: BLE001 - its text can be the server's
            if result is None and failure is None:
                failure = McpError(transport.problem or "the server could not be used")
        if failure is not None:
            raise failure
        return result  # type: ignore[return-value]

    @staticmethod
    async def listed(session: ClientSession) -> dict[str, dict[str, JsonValue] | None]:
        """Every definition by name; None where a name is given to two tools."""
        found: dict[str, dict[str, JsonValue] | None] = {}
        cursor = None
        for _ in range(MAX_PAGES):
            page = await session.list_tools(
                params=PaginatedRequestParams(cursor=cursor) if cursor else None
            )
            for tool in page.tools:
                found[tool.name] = None if tool.name in found else definition(tool)
            cursor = page.next_cursor
            if len(found) > MAX_TOOLS:
                break
            if not cursor:
                return found
        raise McpError("the server has too many tools")

    async def tools(self, name: str) -> dict[str, dict[str, JsonValue] | None]:
        return await self.session(name, self.listed)

    async def call(
        self,
        name: str,
        tool: str,
        pinned: str,
        arguments: dict[str, JsonValue],
        check: Check,
    ) -> dict[str, JsonValue]:
        """Compare the tool with the one that was reviewed and call it, in one session.
        Unconfirmed means that it may have had an effect; McpError, that it had none."""
        sent = False

        async def work(session: ClientSession) -> dict[str, JsonValue]:
            nonlocal sent
            tools = await self.listed(session)
            if tool not in tools:
                raise DefinitionChanged("removed")
            current = tools[tool]
            if current is None or digest(current) != pinned:
                raise DefinitionChanged("changed")
            try:
                await check()
            except ValueError as error:
                raise McpError(str(error)) from None
            sent = True
            try:
                result = await session.call_tool(tool, arguments)
            except MCPError as error:
                if error.error.code in (INVALID_PARAMS, METHOD_NOT_FOUND):
                    raise NotAccepted(
                        "the server did not accept these arguments"
                    ) from None
                raise
            try:
                await check()
            except ValueError:
                raise Unconfirmed(
                    "the connection changed or was revoked during the call, which may "
                    "have taken effect"
                ) from None
            return answered(result)

        await check()
        try:
            return await self.session(name, work)
        except NotAccepted:
            raise
        except McpError:
            if not sent:
                raise
            raise Unconfirmed(
                "the server did not confirm the call, which may have taken effect. Don't "
                "ask for it again: tell the person to look there first"
            ) from None
