from datetime import timedelta
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

MAX_QUEUE_AGE = timedelta(minutes=10)

AgentId = Annotated[str, StringConstraints(pattern=r"^[a-z0-9][a-z0-9_-]{0,63}$")]
MatrixId = Annotated[
    str, StringConstraints(pattern=r"^@[^\s:]+:[^\s/]+$", max_length=255)
]
RoomId = Annotated[str, StringConstraints(pattern=r"^![^\s/]+$", max_length=255)]


class RoomPolicy(BaseModel):
    model_config = ConfigDict(extra="forbid")

    share_with_openrouter: Literal[True]
    allowed_senders: set[MatrixId] = Field(min_length=1, max_length=100)


class Agent(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: AgentId
    matrix_user_id: MatrixId
    name: str = Field(min_length=1, max_length=80)
    description: str = Field(default="", max_length=2000)
    system_prompt: str = Field(min_length=1, max_length=8000)
    model: str = Field(min_length=1, max_length=128)
    provider: Literal["openrouter"] = "openrouter"
    temperature: float = Field(default=0.4, ge=0, le=2)
    max_tokens: int = Field(default=512, ge=16, le=4096)
    daily_request_limit: int = Field(default=20, ge=1, le=1000)
    enabled: bool = False
    rooms: dict[RoomId, RoomPolicy] = Field(default_factory=dict, max_length=50)


class RoomAgentSummary(BaseModel):
    matrixUserId: MatrixId
    name: str


class Invocation(BaseModel):
    event_id: str = Field(min_length=1, max_length=255)
    room_id: RoomId
    sender: MatrixId
    prompt: str = Field(min_length=1, max_length=4000)


class Completion(BaseModel):
    text: str = Field(min_length=1, max_length=24000)
    prompt_tokens: int | None = Field(default=None, ge=0)
    completion_tokens: int | None = Field(default=None, ge=0)
    cost_usd: float | None = Field(default=None, ge=0, allow_inf_nan=False)


class Report(BaseModel):
    version: Literal[1] = 1
    execution_id: str
    status: Literal["completed"] = "completed"
    provider: Literal["openrouter"] = "openrouter"
    model: str
