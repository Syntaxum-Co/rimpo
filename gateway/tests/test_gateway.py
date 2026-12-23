import json

import httpx
import pytest
from pydantic import ValidationError

from rimpo_gateway.integrations import Matrix, OpenRouter
from rimpo_gateway.models import Agent, RoomPolicy
from rimpo_gateway.worker import answer_relation, invocation_from_event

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


def encryption_collections():
    from types import SimpleNamespace
    from unittest.mock import AsyncMock

    names = ("agent_known_identities", "undecrypted_events")
    return {
        "agent_devices": SimpleNamespace(
            delete_one=AsyncMock(return_value=SimpleNamespace(deleted_count=0))
        ),
        **{name: SimpleNamespace(delete_many=AsyncMock()) for name in names},
        "issue_writes": SimpleNamespace(),
        "webhooks": SimpleNamespace(delete_many=AsyncMock()),
        "reading_confirmations": SimpleNamespace(),
        "calendar_accounts": SimpleNamespace(),
        "calendar_sign_ins": SimpleNamespace(),
        "webhook_deliveries": SimpleNamespace(),
        "schedules": SimpleNamespace(delete_many=AsyncMock()),
        "encrypted_rooms": SimpleNamespace(),
        "unreadable_notices": SimpleNamespace(),
    }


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
    from rimpo_gateway.app import app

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


@pytest.mark.asyncio
async def test_workspace_admin_uses_matrix_identity_for_list_and_save(
    monkeypatch, agent
):
    from types import SimpleNamespace
    from unittest.mock import AsyncMock

    from rimpo_gateway.app import app

    admin_id = "@admin:example.org"
    stored = agent.model_copy(update={"enabled": False})
    store = SimpleNamespace(
        list_agents=AsyncMock(return_value=[stored]),
        save_agent=AsyncMock(),
        audit=AsyncMock(),
        delete_agent=AsyncMock(return_value=True),
        get_agent=AsyncMock(return_value=stored),
        history=AsyncMock(
            return_value=[{"execution_id": "execution", "status": "completed"}]
        ),
    )

    def identify(request):
        assert (
            request.url == "https://matrix.example.org/_matrix/client/v3/account/whoami"
        )
        token = request.headers.get("Authorization")
        if token == "Bearer matrix-admin":
            return httpx.Response(200, json={"user_id": admin_id})
        if token == "Bearer matrix-member":
            return httpx.Response(200, json={"user_id": ALICE})
        return httpx.Response(401, json={"errcode": "M_UNKNOWN_TOKEN"})

    async with (
        httpx.AsyncClient(transport=httpx.MockTransport(identify)) as matrix_http,
        httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url="http://test"
        ) as client,
    ):
        monkeypatch.setattr(app.state, "admin_token", "shared-token", raising=False)
        monkeypatch.setattr(app.state, "workspace_admins", {admin_id}, raising=False)
        monkeypatch.setattr(app.state, "store", store, raising=False)
        monkeypatch.setattr(
            app.state,
            "worker",
            SimpleNamespace(
                encryption=None,
                matrix_http=matrix_http,
                homeserver="https://matrix.example.org",
                providers={"openrouter": object()},
            ),
            raising=False,
        )
        path = "/v1/workspace/agents"
        admin = {"Authorization": "Bearer matrix-admin"}
        member = {"Authorization": "Bearer matrix-member"}
        assert (await client.get(path)).status_code == 401
        assert (await client.get(path, headers=member)).status_code == 403
        assert (
            await client.get(path, headers={"Authorization": "Bearer shared-token"})
        ).status_code == 401
        assert (await client.get("/v1/agents", headers=admin)).status_code == 401
        assert (await client.get(path, headers=admin)).json()[0]["id"] == agent.id

        data = stored.model_dump(mode="json")
        assert (
            await client.put(f"{path}/{agent.id}", headers=member, json=data)
        ).status_code == 403
        assert (
            await client.get(f"{path}/{agent.id}/executions", headers=member)
        ).status_code == 403
        store.save_agent.assert_not_awaited()
        store.history.assert_not_awaited()
        assert (
            await client.put(f"{path}/{agent.id}", headers=admin, json=data)
        ).status_code == 200
        store.save_agent.assert_awaited_once_with(stored)
        assert (
            await client.get(f"{path}/{agent.id}/executions", headers=admin)
        ).json()[0]["status"] == "completed"

        # Deleting is an admin action too, and an unknown agent is a 404.
        assert (
            await client.delete(f"{path}/{agent.id}", headers=member)
        ).status_code == 403
        store.delete_agent.assert_not_awaited()
        assert (
            await client.delete(f"{path}/{agent.id}", headers=admin)
        ).status_code == 204
        store.delete_agent.assert_awaited_once_with(agent.id)
        store.delete_agent.return_value = False
        assert (
            await client.delete(f"{path}/missing", headers=admin)
        ).status_code == 404

        monkeypatch.setattr(app.state, "workspace_admins", set())
        assert (await client.get(path, headers=admin)).status_code == 404


@pytest.mark.asyncio
async def test_room_directory_enforces_matrix_membership_and_sender_policy(
    monkeypatch, agent
):
    from types import SimpleNamespace
    from unittest.mock import AsyncMock
    from urllib.parse import unquote

    from rimpo_gateway.app import app

    outsider = "@outsider:example.org"
    other_member = "@member:example.org"
    state = {"encrypted": False, "joined": {AGENT}}
    answers = {
        "alice": ALICE,
        "outsider": outsider,
        "member": other_member,
        "bot": AGENT,
    }
    disabled = agent.model_copy(update={"enabled": False, "id": "disabled"})
    store = SimpleNamespace(
        list_agents=AsyncMock(return_value=[agent, disabled]),
        is_agent_account=AsyncMock(side_effect=lambda identity: identity == AGENT),
    )

    def matrix_response(request):
        token = request.headers["Authorization"].removeprefix("Bearer ")
        identity = answers.get(token)
        path = unquote(request.url.path)
        if path.endswith("/account/whoami"):
            return (
                httpx.Response(200, json={"user_id": identity})
                if identity
                else httpx.Response(401, json={"errcode": "M_UNKNOWN_TOKEN"})
            )
        if "/state/m.room.member/" in path:
            assert path.endswith(identity)
            return httpx.Response(
                200, json={"membership": "leave" if identity == outsider else "join"}
            )
        if path.endswith("/state/m.room.encryption"):
            if state["encrypted"]:
                return httpx.Response(200, json={"algorithm": "m.megolm.v1.aes-sha2"})
            return httpx.Response(404, json={"errcode": "M_NOT_FOUND"})
        if path.endswith("/joined_members"):
            assert identity == ALICE
            return httpx.Response(
                200, json={"joined": {member: {} for member in state["joined"]}}
            )
        raise AssertionError(path)

    async with (
        httpx.AsyncClient(
            transport=httpx.MockTransport(matrix_response)
        ) as matrix_http,
        httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url="http://test"
        ) as client,
    ):
        monkeypatch.setattr(app.state, "store", store, raising=False)
        monkeypatch.setattr(
            app.state,
            "worker",
            SimpleNamespace(
                matrix_http=matrix_http,
                homeserver="https://matrix.example.org",
                providers={"openrouter": object()},
            ),
            raising=False,
        )
        path = f"/v1/workspace/rooms/{ROOM}/agents"

        async def get(token):
            return await client.get(path, headers={"Authorization": "Bearer " + token})

        assert (await get("invalid")).status_code == 401
        assert (await get("outsider")).status_code == 403
        assert (await get("member")).json() == []
        assert (await get("bot")).json() == []
        assert (await get("alice")).json() == [
            {
                "matrixUserId": AGENT,
                "name": agent.name,
                "provider": "openrouter",
                "files": True,
                "reads": True,
            }
        ]
        state["joined"].clear()
        assert (await get("alice")).json() == []
        state["joined"].add(AGENT)
        state["encrypted"] = True
        assert (await get("alice")).json() == []


@pytest.mark.asyncio
async def test_user_directory_lists_only_callable_agents_per_room(monkeypatch, agent):
    from types import SimpleNamespace
    from unittest.mock import AsyncMock
    from urllib.parse import unquote

    from rimpo_gateway.app import app

    room2, room3 = "!second:example.org", "!third:example.org"
    policy = RoomPolicy(share_with_provider="openrouter", allowed_senders={ALICE})
    callable_agent = agent.model_copy(
        update={
            "description": "Takes notes.",
            "rooms": {ROOM: policy, room2: policy},
        }
    )
    disabled = callable_agent.model_copy(update={"enabled": False, "id": "disabled"})
    unconfigured = callable_agent.model_copy(
        update={
            "id": "claude",
            "matrix_user_id": "@claude:example.org",
            "provider": "anthropic",
            "rooms": {
                ROOM: policy.model_copy(update={"share_with_provider": "anthropic"}),
            },
        }
    )
    store = SimpleNamespace(
        list_agents=AsyncMock(return_value=[callable_agent, disabled, unconfigured]),
        is_agent_account=AsyncMock(side_effect=lambda identity: identity == AGENT),
    )
    answers = {"alice": ALICE, "bot": AGENT}
    members = {ROOM: {ALICE, AGENT}, room2: {ALICE, AGENT}, room3: {ALICE}}
    queried = []

    def matrix_response(request):
        token = request.headers["Authorization"].removeprefix("Bearer ")
        identity = answers.get(token)
        path = unquote(request.url.path)
        if path.endswith("/account/whoami"):
            return (
                httpx.Response(200, json={"user_id": identity})
                if identity
                else httpx.Response(401, json={"errcode": "M_UNKNOWN_TOKEN"})
            )
        if path.endswith("/joined_rooms"):
            return httpx.Response(200, json={"joined_rooms": [ROOM, room2, room3]})
        room = next((room for room in members if f"/rooms/{room}/" in path), None)
        queried.append(path)
        if path.endswith("/state/m.room.encryption"):
            if room == room2:
                return httpx.Response(200, json={"algorithm": "m.megolm.v1.aes-sha2"})
            return httpx.Response(404, json={"errcode": "M_NOT_FOUND"})
        if path.endswith("/joined_members"):
            return httpx.Response(
                200, json={"joined": {member: {} for member in members[room]}}
            )
        raise AssertionError(path)

    async with (
        httpx.AsyncClient(
            transport=httpx.MockTransport(matrix_response)
        ) as matrix_http,
        httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url="http://test"
        ) as client,
    ):
        monkeypatch.setattr(app.state, "store", store, raising=False)
        monkeypatch.setattr(
            app.state,
            "worker",
            SimpleNamespace(
                matrix_http=matrix_http,
                homeserver="https://matrix.example.org",
                providers={"openrouter": object()},
            ),
            raising=False,
        )

        async def get(token):
            return await client.get(
                "/v1/workspace/directory/agents",
                headers={"Authorization": "Bearer " + token},
            )

        assert (await get("invalid")).status_code == 401
        assert (await get("bot")).json() == []
        assert (await get("alice")).json() == [
            {
                "id": "helper",
                "name": "Helper",
                "matrixUserId": AGENT,
                "description": "Takes notes.",
                "provider": "openrouter",
                "model": "example/model",
                "roomIds": [ROOM],
            }
        ]
        assert not any(room3 in path for path in queried)
        members[ROOM].discard(AGENT)
        assert (await get("alice")).json() == []


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("provider", "endpoint", "key_field", "token_field"),
    [
        (
            "openai",
            "https://api.openai.com/v1/chat/completions",
            "Authorization",
            "max_completion_tokens",
        ),
        (
            "anthropic",
            "https://api.anthropic.com/v1/messages",
            "x-api-key",
            "max_tokens",
        ),
        (
            "qwen",
            "https://dashscope-us.aliyuncs.com/compatible-mode/v1/chat/completions",
            "Authorization",
            "max_tokens",
        ),
        (
            "deepseek",
            "https://api.deepseek.com/chat/completions",
            "Authorization",
            "max_tokens",
        ),
    ],
)
async def test_direct_provider_contracts(
    monkeypatch, tmp_path, agent, provider, endpoint, key_field, token_field
):
    from rimpo_gateway.integrations import configured_providers

    monkeypatch.setenv("RIMPO_PROVIDER_KEYS_DIR", str(tmp_path))
    monkeypatch.setenv("RIMPO_QWEN_REGION", "us")
    (tmp_path / f"{provider}.token").write_text("fixture-key", encoding="utf-8")

    def respond(request):
        assert str(request.url) == endpoint
        assert request.headers[key_field] == (
            "fixture-key" if provider == "anthropic" else "Bearer fixture-key"
        )
        data = json.loads(request.content)
        assert data["model"] == agent.model
        assert data[token_field] == agent.max_tokens
        assert data["messages"][-1] == {"role": "user", "content": "Summary"}
        assert "provider" not in data
        if provider == "anthropic":
            assert request.headers["anthropic-version"] == "2023-06-01"
            assert data["system"] == agent.system_prompt
            return httpx.Response(
                200,
                json={
                    "content": [{"type": "text", "text": "Result"}],
                    "usage": {"input_tokens": 10, "output_tokens": 3},
                },
            )
        assert data["messages"][0] == {"role": "system", "content": agent.system_prompt}
        return httpx.Response(
            200,
            json={
                "choices": [{"message": {"content": "Result"}}],
                "usage": {"prompt_tokens": 10, "completion_tokens": 3},
            },
        )

    async with httpx.AsyncClient(transport=httpx.MockTransport(respond)) as http:
        providers = configured_providers(http)
        assert provider in providers
        result = await providers[provider].complete(agent, "Summary")
    assert result.text == "Result"
    assert result.prompt_tokens == 10
    assert result.completion_tokens == 3
    assert result.cost_usd is None


@pytest.mark.asyncio
async def test_provider_change_requires_room_and_message_consent(agent):
    from unittest.mock import AsyncMock
    from types import SimpleNamespace

    from rimpo_gateway.models import RoomPolicy
    from rimpo_gateway.worker import Worker

    changed = agent.model_copy(update={"provider": "anthropic"})
    marker = event("!agent helper --anthropic Summarize")
    assert invocation_from_event(changed, ROOM, marker, {AGENT}) is None
    consent = RoomPolicy(share_with_provider="anthropic", allowed_senders={ALICE})
    changed = changed.model_copy(update={"rooms": {ROOM: consent}})
    assert (
        invocation_from_event(
            changed, ROOM, event("!agent helper --openrouter Summarize"), {AGENT}
        )
        is None
    )
    assert invocation_from_event(changed, ROOM, marker, {AGENT}).provider == "anthropic"

    worker = Worker(
        SimpleNamespace(
            is_agent_account=AsyncMock(return_value=False),
            tool_registry=None,
            connections=None,
            calendars=None,
        ),
        None,
        None,
        "",
        None,
        {},
    )
    matrix = SimpleNamespace(
        whoami=AsyncMock(return_value=AGENT),
        is_joined=AsyncMock(return_value=True),
        is_plaintext=AsyncMock(return_value=True),
    )
    assert not await worker.authorized(
        changed, matrix, {"room_id": ROOM, "sender": ALICE}
    )
    assert await worker.authorized(
        changed, matrix, {"room_id": ROOM, "sender": ALICE, "provider": "anthropic"}
    )


@pytest.mark.asyncio
async def test_workspace_cors_allows_only_listed_origins(monkeypatch):
    from rimpo_gateway.app import app

    origins = frozenset({"https://tauri.localhost"})
    monkeypatch.setattr(app.state, "allowed_origins", origins, raising=False)
    path = "/v1/workspace/directory/agents"
    preflight = {"Access-Control-Request-Method": "GET"}
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url="http://test"
    ) as client:
        allowed = await client.options(
            path, headers={"Origin": "https://tauri.localhost", **preflight}
        )
        assert allowed.status_code == 204
        assert (
            allowed.headers["access-control-allow-origin"] == "https://tauri.localhost"
        )
        assert (
            allowed.headers["access-control-allow-methods"] == "GET, POST, PUT, DELETE"
        )
        assert (
            allowed.headers["access-control-allow-headers"]
            == "Authorization, Content-Type"
        )
        assert allowed.headers["access-control-max-age"] == "600"
        assert allowed.headers["vary"] == "Origin"
        assert "access-control-allow-credentials" not in allowed.headers

        denied = await client.options(
            path, headers={"Origin": "https://evil.example", **preflight}
        )
        assert denied.status_code == 403
        assert "access-control-allow-origin" not in denied.headers

        actual = await client.get(path, headers={"Origin": "https://tauri.localhost"})
        assert actual.status_code == 401
        assert (
            actual.headers["access-control-allow-origin"] == "https://tauri.localhost"
        )
        assert actual.headers["vary"] == "Origin"

        other = await client.get(path, headers={"Origin": "https://evil.example"})
        assert "access-control-allow-origin" not in other.headers


@pytest.mark.asyncio
async def test_admin_api_never_sends_cors_headers(monkeypatch):
    from rimpo_gateway.app import app

    origins = frozenset({"https://tauri.localhost"})
    monkeypatch.setattr(app.state, "allowed_origins", origins, raising=False)
    monkeypatch.setattr(app.state, "admin_token", "admin-test-token", raising=False)
    headers = {"Origin": "https://tauri.localhost"}
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url="http://test"
    ) as client:
        preflight = await client.options(
            "/v1/agents",
            headers={**headers, "Access-Control-Request-Method": "GET"},
        )
        actual = await client.get("/v1/agents", headers=headers)
    assert "access-control-allow-origin" not in preflight.headers
    assert "access-control-allow-origin" not in actual.headers


def test_allowed_origins_parsing(monkeypatch):
    from rimpo_gateway.cors import allowed_origins_from_env

    monkeypatch.delenv("RIMPO_GATEWAY_ALLOWED_ORIGINS", raising=False)
    assert allowed_origins_from_env() == {
        "https://tauri.localhost",
        "tauri://localhost",
    }
    monkeypatch.setenv(
        "RIMPO_GATEWAY_ALLOWED_ORIGINS", " https://a.example, ,tauri://x "
    )
    assert allowed_origins_from_env() == {"https://a.example", "tauri://x"}
    monkeypatch.setenv("RIMPO_GATEWAY_ALLOWED_ORIGINS", "https://a.example,*")
    with pytest.raises(ValueError):
        allowed_origins_from_env()


@pytest.mark.asyncio
@pytest.mark.parametrize("reserved", ["manage", "new"])
async def test_reserved_agent_ids_are_refused_on_save_only(
    monkeypatch, agent, reserved
):
    from types import SimpleNamespace
    from unittest.mock import AsyncMock

    from rimpo_gateway.app import app

    # Stored before the ID was reserved: it still reads, lists and can be deleted.
    data = {**agent.model_dump(mode="json"), "id": reserved}
    assert Agent.model_validate(data).id == reserved
    with pytest.raises(ValidationError):
        Agent.model_validate({**data, "id": "Not An Id"})

    store = SimpleNamespace(
        list_agents=AsyncMock(return_value=[Agent.model_validate(data)]),
        save_agent=AsyncMock(),
        audit=AsyncMock(),
        delete_agent=AsyncMock(return_value=True),
    )
    monkeypatch.setattr(app.state, "admin_token", "admin-test-token", raising=False)
    monkeypatch.setattr(app.state, "store", store, raising=False)
    monkeypatch.setattr(
        app.state, "worker", SimpleNamespace(encryption=None), raising=False
    )
    headers = {"Authorization": "Bearer admin-test-token"}
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url="http://test"
    ) as client:
        listed = await client.get("/v1/agents", headers=headers)
        assert listed.status_code == 200
        assert listed.json()[0]["id"] == reserved
        saved = await client.put(f"/v1/agents/{reserved}", headers=headers, json=data)
        assert saved.status_code == 422
        store.save_agent.assert_not_awaited()
        deleted = await client.delete(f"/v1/agents/{reserved}", headers=headers)
        assert deleted.status_code == 204
        store.delete_agent.assert_awaited_once_with(reserved)


@pytest.mark.asyncio
async def test_store_lists_an_agent_stored_under_a_reserved_id(agent):
    from types import SimpleNamespace
    from unittest.mock import AsyncMock

    from rimpo_gateway.storage import Store

    document = {**agent.model_dump(mode="json"), "id": "manage"}

    class Cursor:
        def sort(self, *_):
            return self

        def __aiter__(self):
            async def documents():
                yield document

            return documents()

    database = SimpleNamespace(
        agents=SimpleNamespace(find=lambda *_: Cursor()),
        sync_cursors=SimpleNamespace(),
        executions=SimpleNamespace(),
        autonomous_tools=SimpleNamespace(),
        autonomous_tool_metrics=SimpleNamespace(),
        approvals=SimpleNamespace(),
        audit_log=SimpleNamespace(),
        connections=SimpleNamespace(),
        **encryption_collections(),
        agent_memory=SimpleNamespace(
            delete_many=AsyncMock(return_value=SimpleNamespace(deleted_count=0))
        ),
    )
    assert [stored.id for stored in await Store(database).list_agents()] == ["manage"]


@pytest.mark.asyncio
async def test_admin_cli_delete_requires_the_administrator_token(monkeypatch):
    from types import SimpleNamespace
    from unittest.mock import AsyncMock

    from rimpo_gateway.app import app

    store = SimpleNamespace(
        delete_agent=AsyncMock(return_value=True), audit=AsyncMock()
    )
    monkeypatch.setattr(app.state, "admin_token", "admin-test-token", raising=False)
    monkeypatch.setattr(app.state, "store", store, raising=False)
    monkeypatch.setattr(
        app.state, "worker", SimpleNamespace(encryption=None), raising=False
    )
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url="http://test"
    ) as client:
        assert (await client.delete("/v1/agents/helper")).status_code == 401
        wrong = {"Authorization": "Bearer not-the-token"}
        assert (
            await client.delete("/v1/agents/helper", headers=wrong)
        ).status_code == 401
        store.delete_agent.assert_not_awaited()
        right = {"Authorization": "Bearer admin-test-token"}
        assert (
            await client.delete("/v1/agents/helper", headers=right)
        ).status_code == 204
        store.delete_agent.assert_awaited_once_with("helper")


@pytest.mark.asyncio
async def test_store_delete_agent_removes_the_agent_and_its_cursor():
    from types import SimpleNamespace
    from unittest.mock import AsyncMock

    from rimpo_gateway.storage import Store

    database = SimpleNamespace(
        agents=SimpleNamespace(
            delete_one=AsyncMock(return_value=SimpleNamespace(deleted_count=1))
        ),
        sync_cursors=SimpleNamespace(delete_one=AsyncMock()),
        executions=SimpleNamespace(),
        autonomous_tools=SimpleNamespace(),
        autonomous_tool_metrics=SimpleNamespace(),
        approvals=SimpleNamespace(),
        audit_log=SimpleNamespace(),
        connections=SimpleNamespace(),
        **encryption_collections(),
        agent_memory=SimpleNamespace(
            delete_many=AsyncMock(return_value=SimpleNamespace(deleted_count=0))
        ),
    )
    store = Store(database)
    assert await store.delete_agent("helper") is True
    database.agents.delete_one.assert_awaited_once_with({"_id": "helper"})
    database.sync_cursors.delete_one.assert_awaited_once_with({"_id": "helper"})
    database.agents.delete_one.return_value = SimpleNamespace(deleted_count=0)
    assert await store.delete_agent("helper") is False


def test_thread_requests_are_answered_in_the_same_thread(agent):
    mention = {"m.mentions": {"user_ids": [AGENT]}}
    in_thread = {
        "m.relates_to": {
            "rel_type": "m.thread",
            "event_id": "$root",
            "is_falling_back": True,
            "m.in_reply_to": {"event_id": "$root"},
        }
    }
    invocation = invocation_from_event(
        agent, ROOM, event("--openrouter Summarize", **mention, **in_thread), {AGENT}
    )
    assert invocation.thread_root_id == "$root"
    assert answer_relation(invocation.model_dump()) == {
        "rel_type": "m.thread",
        "event_id": "$root",
        "is_falling_back": False,
        "m.in_reply_to": {"event_id": "$msg"},
    }

    plain = invocation_from_event(
        agent, ROOM, event("--openrouter Summarize", **mention), {AGENT}
    )
    assert plain.thread_root_id is None
    assert answer_relation(plain.model_dump()) == {
        "m.in_reply_to": {"event_id": "$msg"}
    }

    bad_root = {"m.relates_to": {"rel_type": "m.thread", "event_id": "not-an-event"}}
    assert (
        invocation_from_event(
            agent, ROOM, event("--openrouter Summarize", **mention, **bad_root), {AGENT}
        )
        is None
    )
