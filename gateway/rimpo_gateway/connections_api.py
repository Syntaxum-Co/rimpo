"""Administration of connected services. The routes are included where access is checked."""

from fastapi import APIRouter, HTTPException, Request

from .admin_audit import audit
from .connections import (
    CALL_PREFIX,
    Connection,
    ConnectionId,
    ConnectionStatus,
)
from .github import GitHubError

router = APIRouter()


@router.get("/connections", response_model=list[ConnectionStatus])
async def list_connections(request: Request):
    connections = request.app.state.worker.connections
    return [connections.status(saved) for saved in await connections.records.all()]


@router.put("/connections/{connection_id}", response_model=ConnectionStatus)
async def save_connection(connection_id: ConnectionId, request: Request):
    # As for agents: an error never repeats what was sent, in case it holds a credential.
    try:
        connection = Connection.model_validate(await request.json())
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
    except GitHubError as error:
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
