import os
from collections.abc import Callable

DEFAULT_ORIGINS = "https://tauri.localhost,tauri://localhost"
WORKSPACE_PREFIX = "/v1/workspace/"


def allowed_origins_from_env() -> frozenset[str]:
    raw = os.environ.get("RIMPO_GATEWAY_ALLOWED_ORIGINS", DEFAULT_ORIGINS)
    origins = frozenset(item.strip() for item in raw.split(",") if item.strip())
    if "*" in origins:
        raise ValueError("RIMPO_GATEWAY_ALLOWED_ORIGINS does not accept '*'")
    return origins


class WorkspaceCors:
    """CORS for the Matrix-session workspace API only; never for admin routes."""

    def __init__(self, app, allowed_origins: Callable[[], frozenset[str]]):
        self.app = app
        self.allowed_origins = allowed_origins

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or not scope["path"].startswith(WORKSPACE_PREFIX):
            await self.app(scope, receive, send)
            return

        headers = {key.lower(): value for key, value in scope["headers"]}
        origin = headers.get(b"origin", b"").decode("latin-1")
        if not origin:
            await self.app(scope, receive, send)
            return
        allowed = origin in self.allowed_origins()

        if scope["method"] == "OPTIONS" and b"access-control-request-method" in headers:
            if allowed:
                response = [
                    (b"access-control-allow-origin", origin.encode("latin-1")),
                    (b"access-control-allow-methods", b"GET, POST, PUT, DELETE"),
                    (b"access-control-allow-headers", b"Authorization, Content-Type"),
                    (b"access-control-max-age", b"600"),
                    (b"vary", b"Origin"),
                    (b"content-length", b"0"),
                ]
                status = 204
            else:
                response = [(b"content-length", b"0")]
                status = 403
            await send(
                {"type": "http.response.start", "status": status, "headers": response}
            )
            await send({"type": "http.response.body", "body": b""})
            return

        if not allowed:
            await self.app(scope, receive, send)
            return

        async def send_with_cors(message):
            if message["type"] == "http.response.start":
                message["headers"] = [
                    *message.get("headers", []),
                    (b"access-control-allow-origin", origin.encode("latin-1")),
                    (b"vary", b"Origin"),
                ]
            await send(message)

        await self.app(scope, receive, send_with_cors)
