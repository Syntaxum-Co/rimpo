import asyncio
import os
import secrets
from contextlib import asynccontextmanager, suppress
from pathlib import Path
from typing import Annotated
from urllib.parse import urlsplit

import httpx
from fastapi import Depends, FastAPI, Header, HTTPException, Request
from pymongo import AsyncMongoClient
from pymongo.errors import DuplicateKeyError
from redis.asyncio import Redis

from .integrations import OpenRouter, read_secret
from .models import Agent, AgentId
from .storage import Store
from .worker import Worker


def homeserver_url() -> str:
    url = os.environ["MATRIX_HOMESERVER"].rstrip("/")
    parts = urlsplit(url)
    if (
        not parts.hostname
        or parts.username
        or parts.password
        or parts.query
        or parts.fragment
    ):
        raise ValueError("invalid Matrix homeserver URL")
    if parts.scheme == "https" or (
        parts.scheme == "http" and parts.hostname in {"127.0.0.1", "localhost", "::1"}
    ):
        return url
    raise ValueError("Matrix homeserver requires HTTPS outside loopback")


@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.admin_token = read_secret(Path(os.environ["GATEWAY_ADMIN_TOKEN_FILE"]))
    if len(app.state.admin_token) < 32:
        raise ValueError("administrator token must have at least 32 characters")
    provider_key = read_secret(Path(os.environ["OPENROUTER_API_KEY_FILE"]))
    secret_dir = Path(os.environ["MATRIX_TOKEN_DIR"])
    url = homeserver_url()
    async with (
        AsyncMongoClient(
            os.environ["MONGODB_URI"], tz_aware=True, serverSelectionTimeoutMS=5000
        ) as mongo,
        Redis.from_url(os.environ["REDIS_URL"], socket_timeout=5) as redis,
        httpx.AsyncClient(timeout=10, follow_redirects=False) as matrix_http,
        httpx.AsyncClient(timeout=35, follow_redirects=False) as provider_http,
    ):
        store = Store(mongo.get_default_database())
        await store.initialize()
        await redis.ping()
        worker = Worker(
            store,
            redis,
            matrix_http,
            url,
            secret_dir,
            {"openrouter": OpenRouter(provider_http, provider_key)},
            redis_prefix=os.environ.get("RIMPO_REDIS_PREFIX", "rimpo"),
        )
        app.state.store = store
        app.state.worker = worker
        task = asyncio.create_task(worker.run())
        try:
            yield
        finally:
            task.cancel()
            with suppress(asyncio.CancelledError):
                await task


app = FastAPI(
    title="rimpo Agent Gateway",
    lifespan=lifespan,
    docs_url=None,
    redoc_url=None,
    openapi_url=None,
)


def require_admin(
    request: Request, authorization: Annotated[str | None, Header()] = None
):
    expected = f"Bearer {request.app.state.admin_token}"
    if authorization is None or not secrets.compare_digest(
        authorization.encode(), expected.encode()
    ):
        raise HTTPException(401, "invalid administrator credentials")


admin = [Depends(require_admin)]


@app.get("/health")
async def health(request: Request):
    try:
        await request.app.state.store.jobs.database.command("ping")
        await request.app.state.worker.redis.ping()
    except Exception:
        raise HTTPException(503, "storage unavailable") from None
    return {"status": "ok"}


@app.put("/v1/agents/{agent_id}", dependencies=admin, response_model=Agent)
async def save_agent(agent_id: AgentId, request: Request):
    # Return field-independent errors so accidental credentials in extra fields are never echoed.
    try:
        agent = Agent.model_validate(await request.json())
    except ValueError:
        raise HTTPException(422, "invalid agent configuration") from None
    if agent.id != agent_id:
        raise HTTPException(422, "agent id mismatch")
    if agent.enabled:
        try:
            identity = await request.app.state.worker.matrix(agent.id).whoami()
        except (OSError, ValueError, httpx.HTTPError, KeyError):
            raise HTTPException(422, "could not verify Matrix credentials") from None
        if identity != agent.matrix_user_id:
            raise HTTPException(422, "Matrix account differs from configured identity")
    try:
        await request.app.state.store.save_agent(agent)
    except DuplicateKeyError:
        raise HTTPException(
            409, "agent id and Matrix identity must be unique and stable"
        ) from None
    return agent


@app.get("/v1/agents", dependencies=admin, response_model=list[Agent])
async def list_agents(request: Request):
    return await request.app.state.store.list_agents()


@app.get("/v1/agents/{agent_id}/executions", dependencies=admin)
async def history(agent_id: AgentId, request: Request):
    if not await request.app.state.store.get_agent(agent_id):
        raise HTTPException(404, "agent not found")
    return await request.app.state.store.history(agent_id)
