"""Records what administrators change through the API."""

import logging

from fastapi import Request

from .approvals import OPERATOR, AuditEntry

audit_log = logging.getLogger("uvicorn.error")


async def audit(request: Request, action: str, target: str, **fields):
    """Record an administrator's action under the identity checked for this request."""
    entry = AuditEntry(
        actor=getattr(request.state, "workspace_admin", OPERATOR),
        action=action,
        target=target,
        **fields,
    )
    audit_log.info(
        "%s by %r on %s: %s", entry.action, entry.actor, entry.target, entry.outcome
    )
    await request.app.state.store.audit.add(entry)
