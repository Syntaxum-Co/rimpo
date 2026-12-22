"""Administration of connected services. The routes are included where access is checked."""

from typing import Any

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel

from .admin_audit import audit
from .connections import (
    CALL_PREFIX,
    CONNECTION,
    ConnectionId,
    ConnectionStatus,
)
from .mcp_client import McpError, ServerName, digest, problem_with

router = APIRouter()


@router.get("/connections", response_model=list[ConnectionStatus])
async def list_connections(request: Request):
    connections = request.app.state.worker.connections
    return [connections.status(saved) for saved in await connections.records.all()]


@router.put("/connections/{connection_id}", response_model=ConnectionStatus)
async def save_connection(connection_id: ConnectionId, request: Request):
    # As for agents: an error never repeats what was sent, in case it holds a credential.
    try:
        connection = CONNECTION.validate_python(await request.json())
    except ValueError:
        raise HTTPException(422, "invalid connection") from None
    if connection.id != connection_id:
        raise HTTPException(422, "connection id mismatch")
    store = request.app.state.store
    # Turning a connection off always works, also after one of its agents is gone.
    if connection.enabled and connection.agents - {
        agent.id for agent in await store.list_agents()
    }:
        raise HTTPException(422, "unknown agent")
    connections = request.app.state.worker.connections
    try:
        saved = await connections.save(connection)
    except ValueError as error:
        raise HTTPException(422, str(error)) from None
    await store.approvals.withdraw(CALL_PREFIX + connection_id)
    await audit(
        request,
        "connection.save",
        connection_id,
        details={
            **connection.model_dump(mode="json", exclude={"id"}),
            "revision": saved.revision,
        },
    )
    return connections.status(saved)


@router.delete("/connections/{connection_id}", status_code=204)
async def delete_connection(connection_id: ConnectionId, request: Request):
    if not await request.app.state.worker.connections.delete(connection_id):
        raise HTTPException(404, "connection not found")
    await request.app.state.store.approvals.withdraw(CALL_PREFIX + connection_id)
    await audit(request, "connection.delete", connection_id)


class ServerSummary(BaseModel):
    name: str
    address: str
    credential_ready: bool


class ListedTool(BaseModel):
    """A tool as its server describes it, which is untrusted text. Allowing it with this
    digest allows this definition and no other."""

    name: str
    digest: str
    definition: dict[str, Any]
    # Why it can't be allowed.
    problem: str | None


@router.get("/mcp-servers", response_model=list[ServerSummary])
async def list_servers(request: Request):
    mcp = request.app.state.worker.connections.mcp

    def ready(name: str) -> bool:
        try:
            mcp.credential(name)
        except McpError:
            return False
        return True

    return [
        ServerSummary(
            name=server.name,
            address=str(server.url),
            credential_ready=ready(server.name),
        )
        for server in mcp.servers.values()
    ]


@router.get("/mcp-servers/{name}/tools", response_model=list[ListedTool])
async def list_server_tools(name: ServerName, request: Request):
    """Asks the server now, for an administrator to review its tools."""
    mcp = request.app.state.worker.connections.mcp
    if name not in mcp.servers:
        raise HTTPException(404, "server not found")
    try:
        tools = await mcp.tools(name)
    except McpError as error:
        raise HTTPException(502, str(error)) from None
    return [
        ListedTool(
            name=tool,
            digest=digest(definition),
            definition=definition,
            problem=problem_with(definition),
        )
        for tool, definition in tools.items()
        if definition is not None
    ]
