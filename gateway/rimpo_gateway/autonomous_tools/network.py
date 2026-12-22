"""Reading JSON over HTTPS for approved tools, from hosts the operator listed."""

import json
import re
from collections.abc import Awaitable, Callable, Iterable
from http.cookiejar import CookieJar, DefaultCookiePolicy

import httpx
from pydantic import JsonValue

from .sandbox import SandboxError

HOST = re.compile(
    r"(?=.{4,253}\Z)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]*[a-z0-9]"
)
MAX_URL = 2048
MAX_RESPONSE_BYTES = 65536
REQUEST_SECONDS = 5

Fetch = Callable[[str], Awaitable[JsonValue]]


def parse_hosts(raw: str) -> frozenset[str]:
    """Exact names only. An address or a wildcard could reach the internal network."""
    hosts = frozenset(item.strip().lower() for item in raw.split(",") if item.strip())
    for host in hosts:
        if not HOST.fullmatch(host):
            raise ValueError("tool hosts must be exact DNS names")
    return hosts


def permission(host: str) -> str:
    return f"https://{host}"


def checked_url(url: str, permissions: Iterable[str]) -> httpx.URL:
    """The URL as it will be requested, so that nothing is parsed twice."""
    try:
        parsed = httpx.URL(url)
    except (httpx.InvalidURL, TypeError, ValueError):
        raise SandboxError("invalid address") from None
    if (
        len(str(parsed)) > MAX_URL
        or parsed.scheme != "https"
        or parsed.port is not None
        or parsed.userinfo
        or parsed.fragment
        or permission(parsed.host) not in permissions
    ):
        raise SandboxError("the tool may not read that address")
    return parsed


def network_client() -> httpx.AsyncClient:
    """Keeps no cookies, so one call leaves nothing behind for the next."""
    return httpx.AsyncClient(
        timeout=REQUEST_SECONDS,
        follow_redirects=False,
        cookies=CookieJar(DefaultCookiePolicy(allowed_domains=[])),
        headers={"Accept": "application/json", "User-Agent": "rimpo-agent-gateway"},
    )


class Network:
    def __init__(self, http: httpx.AsyncClient, hosts: frozenset[str]):
        self.http = http
        self.permissions = frozenset(permission(host) for host in hosts)

    def reader(self, permissions: Iterable[str]) -> Fetch:
        """Reads for one run: both the version and the operator must allow the host."""
        granted = self.permissions.intersection(permissions)

        async def fetch(url: str) -> JsonValue:
            address = checked_url(url, granted)
            body = bytearray()
            try:
                async with self.http.stream("GET", address) as response:
                    if response.status_code != 200:
                        raise SandboxError(
                            f"the address answered with status {response.status_code}"
                        )
                    async for chunk in response.aiter_bytes():
                        body += chunk
                        if len(body) > MAX_RESPONSE_BYTES:
                            raise SandboxError("the response is too large")
            except httpx.HTTPError:
                raise SandboxError("the address could not be read") from None
            try:
                return json.loads(body)
            except (ValueError, RecursionError):
                raise SandboxError("the response is not JSON") from None

        return fetch


def recorded(responses: dict[str, JsonValue], permissions: Iterable[str]) -> Fetch:
    """Answers a test case from its own recorded responses, without any network."""

    async def fetch(url: str) -> JsonValue:
        address = str(checked_url(url, permissions))
        for known, value in responses.items():
            if str(checked_url(known, permissions)) == address:
                return value
        raise SandboxError("the test case has no response for an address it reads")

    return fetch
