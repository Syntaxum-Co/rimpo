from typing import Literal

from pydantic import BaseModel, ConfigDict


class AutonomousTools(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    enabled: bool = True
    auto_create: bool = True
    auto_improve: bool = True
    auto_reuse: bool = True
    sharing: Literal["private", "team_approved", "workspace_approved"] = (
        "workspace_approved"
    )
    sandbox: Literal["monty"] = "monty"
