from datetime import timedelta
from typing import Annotated, Literal

from pydantic import (
    AfterValidator,
    BaseModel,
    ConfigDict,
    Field,
    StringConstraints,
    model_validator,
)

from .autonomous_tools.config import AutonomousTools
from .files.request import FileRequest

MAX_QUEUE_AGE = timedelta(minutes=10)
# Whose devices an agent reads from and writes to in encrypted rooms: those their owner
# signed with a cross-signing identity, or any device the homeserver lists.
DeviceTrust = Literal["cross_signed", "any"]
ProviderId = Literal["openrouter", "openai", "anthropic", "qwen", "deepseek"]
PROVIDER_NAMES: dict[ProviderId, str] = {
    "openrouter": "OpenRouter",
    "openai": "OpenAI",
    "anthropic": "Anthropic",
    "qwen": "Qwen (Alibaba Cloud)",
    "deepseek": "DeepSeek",
}

# The phone client routes `/agents-manage/new/`; an agent with that ID, or one named like
# the former `/agents/manage/` page, could not be told apart in a link.
RESERVED_AGENT_IDS = frozenset({"manage", "new"})


def _not_reserved(value: str) -> str:
    if value in RESERVED_AGENT_IDS:
        raise ValueError("agent id is reserved")
    return value


# Any stored or requested agent ID. Reading, listing and deleting accept every ID of this
# shape, so an agent saved before an ID was reserved still loads and can be removed.
AgentId = Annotated[str, StringConstraints(pattern=r"^[a-z0-9][a-z0-9_-]{0,63}$")]
# The ID of an agent being saved: reserved IDs are refused only on write.
WritableAgentId = Annotated[AgentId, AfterValidator(_not_reserved)]
MatrixId = Annotated[
    str, StringConstraints(pattern=r"^@[^\s:]+:[^\s/]+$", max_length=255)
]
RoomId = Annotated[str, StringConstraints(pattern=r"^![^\s/]+$", max_length=255)]
EventId = Annotated[str, StringConstraints(pattern=r"^\$\S{1,254}$")]


class RoomPolicy(BaseModel):
    model_config = ConfigDict(extra="forbid")

    share_with_provider: ProviderId
    allowed_senders: set[MatrixId] = Field(min_length=1, max_length=100)

    @model_validator(mode="before")
    @classmethod
    def accept_legacy_openrouter_policy(cls, value):
        if isinstance(value, dict) and value.get("share_with_openrouter") is True:
            if "share_with_provider" not in value:
                return {
                    **{
                        key: item
                        for key, item in value.items()
                        if key != "share_with_openrouter"
                    },
                    "share_with_provider": "openrouter",
                }
        return value


class McpAccess(BaseModel):
    """Whether the agent's approved tools can be called by external MCP clients."""

    model_config = ConfigDict(extra="forbid")

    enabled: bool = False
    # Who decides on each call: an administrator, or the policy checks alone.
    approval: Literal["each_call", "none"] = "each_call"


class EncryptedRooms(BaseModel):
    """Whether the agent keeps its own Matrix device to serve encrypted rooms."""

    model_config = ConfigDict(extra="forbid")

    enabled: bool = False
    devices: DeviceTrust = "cross_signed"


class Agent(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: AgentId
    matrix_user_id: MatrixId
    name: str = Field(min_length=1, max_length=80)
    description: str = Field(default="", max_length=2000)
    system_prompt: str = Field(min_length=1, max_length=8000)
    model: str = Field(min_length=1, max_length=128)
    provider: ProviderId = "openrouter"
    temperature: float = Field(default=0.4, ge=0, le=2)
    max_tokens: int = Field(default=512, ge=16, le=4096)
    daily_request_limit: int = Field(default=20, ge=1, le=1000)
    enabled: bool = False
    autonomous_tools: AutonomousTools | Literal[False] = Field(
        default_factory=AutonomousTools
    )
    # Agents this one may hand work to, in the rooms and for the senders both allow.
    delegates: set[AgentId] = Field(default_factory=set, max_length=10)
    room_memory: bool = False
    mcp: McpAccess = Field(default_factory=McpAccess)
    encryption: EncryptedRooms = Field(default_factory=EncryptedRooms)
    rooms: dict[RoomId, RoomPolicy] = Field(default_factory=dict, max_length=50)


class RoomAgentSummary(BaseModel):
    matrixUserId: MatrixId
    name: str
    provider: ProviderId
    # Reads and answers in encrypted rooms. Left out of the response when false.
    e2ee: bool = False
    # Can be asked about a CSV or XLSX file. Left out as well.
    files: bool = False
    # Can summarize what someone missed, and find tasks in a transcript, for them alone.
    reads: bool = False


class AgentDirectoryEntry(BaseModel):
    id: AgentId
    name: str
    matrixUserId: MatrixId
    description: str
    provider: ProviderId
    model: str
    roomIds: list[RoomId]
    e2ee: bool = False


class Invocation(BaseModel):
    event_id: str = Field(min_length=1, max_length=255)
    room_id: RoomId
    sender: MatrixId
    prompt: str = Field(min_length=1, max_length=4000)
    provider: ProviderId = "openrouter"
    # Root of the m.thread the request was sent in; the answer is posted there too.
    thread_root_id: EventId | None = None
    # The sender's client draws surfaces, so the answer may carry one.
    surfaces: bool = False
    # For a tap: the answer it was on, which the new one replies to, and the button.
    reply_to_id: EventId | None = None
    button: str | None = None
    # The file the request is about, which its message replies to.
    file: FileRequest | None = None


class Completion(BaseModel):
    text: str = Field(min_length=1, max_length=24000)
    prompt_tokens: int | None = Field(default=None, ge=0)
    completion_tokens: int | None = Field(default=None, ge=0)
    cost_usd: float | None = Field(default=None, ge=0, allow_inf_nan=False)


class Report(BaseModel):
    version: Literal[1] = 1
    execution_id: str
    status: Literal["completed"] = "completed"
    provider: ProviderId = "openrouter"
    model: str
