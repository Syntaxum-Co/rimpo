import json

import httpx
import pytest
from pydantic import ValidationError

from syntaxum_gateway.integrations import Matrix, OpenRouter
from syntaxum_gateway.models import Agent
from syntaxum_gateway.worker import invocation_from_event

ROOM = "!test:example.org"
ALICE = "@alice:example.org"
AGENT = "@helper:example.org"


@pytest.fixture
def agent():
    return Agent(
        id="helper",
        matrix_user_id=AGENT,
        name="Helper",
        system_prompt="Help with notes.",
        model="example/model",
        enabled=True,
        rooms={ROOM: {"share_with_openrouter": True, "allowed_senders": [ALICE]}},
    )


def event(body, **content):
    return {
        "type": "m.room.message",
        "event_id": "$msg",
        "sender": ALICE,
        "content": {"msgtype": "m.text", "body": body, **content},
    }


def test_command_and_structured_mention_require_acknowledgment(agent):
    assert (
        invocation_from_event(
            agent, ROOM, event("!agent helper --openrouter Summarize"), {AGENT}
        ).prompt
        == "Summarize"
    )
    mention = {"m.mentions": {"user_ids": [AGENT]}}
    assert (
        invocation_from_event(
            agent, ROOM, event("--openrouter Summarize", **mention), {AGENT}
        ).prompt
        == "Summarize"
    )
    assert (
        invocation_from_event(agent, ROOM, event("!agent helper Summarize"), {AGENT})
        is None
    )
    assert (
        invocation_from_event(agent, ROOM, event("Summarize", **mention), {AGENT})
        is None
    )


@pytest.mark.parametrize(
    "change",
    [
        {"sender": "@guest:example.org"},
        {"sender": []},
        {"type": "m.room.encrypted"},
        {"content": "malformed"},
        {
            "content": {
                "msgtype": "m.notice",
                "body": "!agent helper --openrouter Summary",
            }
        },
        {
            "content": {
                "msgtype": "m.text",
                "body": "!agent helper --openrouter Summary",
                "m.relates_to": {"rel_type": "m.replace"},
            }
        },
    ],
)
def test_ignores_non_invocations(agent, change):
    message = event("!agent helper --openrouter Summary")
    message.update(change)
    assert invocation_from_event(agent, ROOM, message, {AGENT}) is None


def test_denies_unlisted_room_and_agent_sender(agent):
    message = event("!agent helper --openrouter Summary")
    assert (
        invocation_from_event(agent, "!unknown:example.org", message, {AGENT}) is None
    )
    assert invocation_from_event(agent, ROOM, message, {AGENT, ALICE}) is None


def test_configuration_forbids_credentials(agent):
    with pytest.raises(ValidationError):
        Agent.model_validate({**agent.model_dump(), "api_key": "secret"})


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "status, body, plain",
    [
        (200, {"algorithm": "m.megolm.v1.aes-sha2"}, False),
        (404, {"errcode": "M_NOT_FOUND"}, True),
        (404, {"errcode": "M_UNRECOGNIZED"}, False),
    ],
)
async def test_encryption_requires_explicit_absence(status, body, plain):
    transport = httpx.MockTransport(lambda _: httpx.Response(status, json=body))
    async with httpx.AsyncClient(transport=transport) as http:
        assert (
            await Matrix(http, "https://matrix.example.org", "token").is_plaintext(ROOM)
            is plain
        )


@pytest.mark.asyncio
async def test_openrouter_sends_only_requested_text_and_no_tools(agent):
    def respond(request):
        assert request.url == "https://openrouter.ai/api/v1/chat/completions"
        data = json.loads(request.content)
        assert data["provider"]["data_collection"] == "deny"
        assert data["max_tokens"] == agent.max_tokens
        assert data["messages"] == [
            {"role": "system", "content": agent.system_prompt},
            {"role": "user", "content": "Summary"},
        ]
        assert "tools" not in data
        return httpx.Response(
            200,
            json={
                "choices": [{"message": {"content": "Result"}}],
                "usage": {"prompt_tokens": 10, "completion_tokens": 3, "cost": 0.001},
            },
        )

    async with httpx.AsyncClient(transport=httpx.MockTransport(respond)) as http:
        completion = await OpenRouter(http, "test-key").complete(agent, "Summary")
    assert completion.text == "Result"
    assert completion.cost_usd == 0.001


@pytest.mark.asyncio
async def test_admin_api_denies_missing_token_and_redacts_invalid_fields(
    monkeypatch, agent
):
    from syntaxum_gateway.app import app

    monkeypatch.setattr(app.state, "admin_token", "admin-test-token", raising=False)
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app),
        base_url="http://test",
    ) as client:
        assert (await client.get("/v1/agents")).status_code == 401
        response = await client.put(
            "/v1/agents/helper",
            headers={"Authorization": "Bearer admin-test-token"},
            json={**agent.model_dump(mode="json"), "api_key": "never-echo-this"},
        )
        assert response.status_code == 422
        assert "never-echo-this" not in response.text
