import os
import re
from pathlib import Path
from typing import Protocol
from urllib.parse import quote

import httpx
from pydantic import BaseModel, Field

from .models import PROVIDER_NAMES, Agent, Completion, ProviderId

REPORT_EVENT = "com.rimpo.agent.report"
STEPS_KEY = "com.rimpo.agent.steps"
APPROVAL_KEY = "com.rimpo.agent.approval"


MEDIA = re.compile(r"mxc://([^/\s?#]{1,255})/([A-Za-z0-9_.~=-]{1,255})")


class MediaTooLarge(ValueError):
    pass


def read_secret(path: Path) -> str:
    value = path.read_text(encoding="utf-8").strip()
    if (
        not value
        or not value.isascii()
        or any(character.isspace() for character in value)
    ):
        raise ValueError("invalid secret file")
    return value


class Matrix:
    def __init__(self, http: httpx.AsyncClient, base_url: str, access_token: str):
        self.http = http
        self.base_url = base_url
        self.headers = {"Authorization": f"Bearer {access_token}"}

    async def request(self, method: str, path: str, **kwargs) -> httpx.Response:
        return await self.http.request(
            method,
            f"{self.base_url}/_matrix/client/v3{path}",
            headers=self.headers,
            **kwargs,
        )

    async def session(self) -> dict:
        response = await self.request("GET", "/account/whoami")
        return response.raise_for_status().json()

    async def whoami(self) -> str:
        return (await self.session())["user_id"]

    async def device_key(self, user_id: str, device_id: str) -> str | None:
        """The identity key the homeserver has published for a device, if any."""
        response = await self.request(
            "POST", "/keys/query", json={"device_keys": {user_id: [device_id]}}
        )
        devices = response.raise_for_status().json().get("device_keys", {})
        keys = devices.get(user_id, {}).get(device_id, {}).get("keys", {})
        return keys.get(f"ed25519:{device_id}")

    async def sync(self, since: str | None) -> dict:
        params = {
            "timeout": 0,
            "filter": '{"presence":{"types":[]},"account_data":{"types":[]},'
            '"room":{"ephemeral":{"types":[]},"state":{"types":[]},'
            '"timeline":{"types":["m.room.message","m.room.encrypted",'
            '"com.rimpo.agent.action"],"limit":50}}}',
        }
        if since is not None:
            params["since"] = since
        response = await self.request("GET", "/sync", params=params)
        return response.raise_for_status().json()

    async def event(self, room_id: str, event_id: str) -> dict | None:
        """An event of a room, or None if this account cannot see one there."""
        response = await self.request(
            "GET", f"/rooms/{quote(room_id, safe='')}/event/{quote(event_id, safe='')}"
        )
        if response.status_code in (403, 404):
            return None
        return response.raise_for_status().json()

    async def is_joined(self, room_id: str, user_id: str) -> bool:
        room = quote(room_id, safe="")
        user = quote(user_id, safe="")
        response = await self.request(
            "GET", f"/rooms/{room}/state/m.room.member/{user}"
        )
        if response.status_code in (403, 404):
            return False
        return response.raise_for_status().json().get("membership") == "join"

    async def joined_rooms(self) -> set[str]:
        response = await self.request("GET", "/joined_rooms")
        return set(response.raise_for_status().json()["joined_rooms"])

    async def joined_members(self, room_id: str) -> set[str]:
        response = await self.request(
            "GET", f"/rooms/{quote(room_id, safe='')}/joined_members"
        )
        return set(response.raise_for_status().json()["joined"])

    async def member_names(self, room_id: str) -> dict[str, str | None]:
        response = await self.request(
            "GET", f"/rooms/{quote(room_id, safe='')}/joined_members"
        )
        joined = response.raise_for_status().json()["joined"]
        return {user: member.get("display_name") for user, member in joined.items()}

    async def messages(self, room_id: str, start: str | None, limit: int) -> dict:
        """A page of the room's history as this account sees it, newest first."""
        params = {"dir": "b", "limit": str(limit), **({"from": start} if start else {})}
        response = await self.request(
            "GET", f"/rooms/{quote(room_id, safe='')}/messages", params=params
        )
        return response.raise_for_status().json()

    async def is_plaintext(self, room_id: str) -> bool:
        response = await self.request(
            "GET", f"/rooms/{quote(room_id, safe='')}/state/m.room.encryption"
        )
        if response.status_code == 404:
            return response.json().get("errcode") == "M_NOT_FOUND"
        if response.status_code == 403:
            return False
        response.raise_for_status()
        return False

    async def encryption(self, room_id: str) -> dict | None:
        """The room's encryption settings, or None only if it certainly has none."""
        response = await self.request(
            "GET", f"/rooms/{quote(room_id, safe='')}/state/m.room.encryption"
        )
        if (
            response.status_code == 404
            and response.json().get("errcode") == "M_NOT_FOUND"
        ):
            return None
        return response.raise_for_status().json()

    async def download(self, uri: str, limit: int) -> bytes | None:
        """A file from the homeserver, or None if it has none there. Never keeps more
        than `limit`, whatever the event or the homeserver says about its size."""
        match = MEDIA.fullmatch(uri)
        if match is None:
            return None
        media = "/".join(quote(part, safe="") for part in match.groups())
        # The second address is for homeservers older than Matrix 1.11.
        for path in ("client/v1/media/download", "media/v3/download"):
            async with self.http.stream(
                "GET", f"{self.base_url}/_matrix/{path}/{media}", headers=self.headers
            ) as response:
                if response.status_code in (400, 403, 404, 405):
                    continue
                response.raise_for_status()
                data = bytearray()
                async for chunk in response.aiter_bytes():
                    data += chunk
                    if len(data) > limit:
                        raise MediaTooLarge
                return bytes(data)
        return None

    async def upload(self, data: bytes, mimetype: str) -> str:
        """Without a file name, which would end up in the logs of what is in between."""
        response = await self.http.post(
            f"{self.base_url}/_matrix/media/v3/upload",
            headers={**self.headers, "Content-Type": mimetype},
            content=data,
        )
        uri = response.raise_for_status().json()["content_uri"]
        if not isinstance(uri, str) or not MEDIA.fullmatch(uri):
            raise ValueError("invalid media address")
        return uri

    async def send(
        self, room_id: str, event_type: str, txn_id: str, content: dict
    ) -> str:
        response = await self.request(
            "PUT",
            f"/rooms/{quote(room_id, safe='')}/send/{event_type}/{txn_id}",
            json=content,
        )
        return response.raise_for_status().json()["event_id"]


class Provider(Protocol):
    async def complete(self, agent: Agent, prompt: str) -> Completion: ...


class Choice(BaseModel):
    class Message(BaseModel):
        content: str

    message: Message


class Usage(BaseModel):
    prompt_tokens: int | None = None
    completion_tokens: int | None = None
    cost: float | None = None


class ChatResponse(BaseModel):
    choices: list[Choice] = Field(min_length=1)
    usage: Usage = Field(default_factory=Usage)


class ChatCompletions:
    def __init__(
        self,
        http: httpx.AsyncClient,
        api_key: str,
        endpoint: str,
        provider: ProviderId,
    ):
        self.http = http
        self.api_key = api_key
        self.endpoint = endpoint
        self.provider = provider

    async def complete(self, agent: Agent, prompt: str) -> Completion:
        token_field = (
            "max_completion_tokens" if self.provider == "openai" else "max_tokens"
        )
        reasoning = self.provider == "openai" and agent.model.startswith(
            ("gpt-5", "o1", "o3", "o4")
        )
        payload = {
            "model": agent.model,
            token_field: agent.max_tokens,
            "messages": [
                {
                    "role": "developer" if reasoning else "system",
                    "content": agent.system_prompt,
                },
                {"role": "user", "content": prompt},
            ],
        }
        if not reasoning:
            payload["temperature"] = agent.temperature
        if self.provider == "openrouter":
            payload["provider"] = {
                "require_parameters": True,
                "data_collection": "deny",
            }
        response = await self.http.post(
            self.endpoint,
            headers={"Authorization": f"Bearer {self.api_key}"},
            json=payload,
        )
        result = ChatResponse.model_validate(response.raise_for_status().json())
        return Completion(
            text=result.choices[0].message.content,
            prompt_tokens=result.usage.prompt_tokens,
            completion_tokens=result.usage.completion_tokens,
            cost_usd=result.usage.cost if self.provider == "openrouter" else None,
        )


class OpenRouter(ChatCompletions):
    def __init__(self, http: httpx.AsyncClient, api_key: str):
        super().__init__(
            http, api_key, "https://openrouter.ai/api/v1/chat/completions", "openrouter"
        )


class Anthropic:
    def __init__(self, http: httpx.AsyncClient, api_key: str):
        self.http = http
        self.api_key = api_key

    async def complete(self, agent: Agent, prompt: str) -> Completion:
        response = await self.http.post(
            "https://api.anthropic.com/v1/messages",
            headers={"x-api-key": self.api_key, "anthropic-version": "2023-06-01"},
            json={
                "model": agent.model,
                "max_tokens": agent.max_tokens,
                "temperature": agent.temperature,
                "system": agent.system_prompt,
                "messages": [{"role": "user", "content": prompt}],
            },
        )
        result = response.raise_for_status().json()
        return Completion(
            text="\n".join(
                block["text"] for block in result["content"] if block["type"] == "text"
            ),
            prompt_tokens=result["usage"]["input_tokens"],
            completion_tokens=result["usage"]["output_tokens"],
        )


def configured_providers(http: httpx.AsyncClient) -> dict[str, Provider]:
    qwen_hosts = {
        "international": "dashscope-intl.aliyuncs.com",
        "us": "dashscope-us.aliyuncs.com",
        "china": "dashscope.aliyuncs.com",
    }
    region = os.environ.get("RIMPO_QWEN_REGION", "international")
    endpoints = {
        "openai": "https://api.openai.com/v1/chat/completions",
        "deepseek": "https://api.deepseek.com/chat/completions",
    }
    providers: dict[str, Provider] = {}
    secret_dir = os.environ.get("RIMPO_PROVIDER_KEYS_DIR")
    for name in PROVIDER_NAMES:
        key_file = os.environ.get(f"{name.upper()}_API_KEY_FILE")
        path = Path(key_file) if key_file else None
        if path is None and secret_dir:
            candidate = Path(secret_dir) / f"{name}.token"
            if candidate.exists():
                path = candidate
        if path is None:
            continue

        key = read_secret(path)
        if name == "anthropic":
            providers[name] = Anthropic(http, key)
        elif name == "openrouter":
            providers[name] = OpenRouter(http, key)
        else:
            if name == "qwen":
                if region not in qwen_hosts:
                    raise ValueError("invalid Qwen region")
                endpoint = (
                    f"https://{qwen_hosts[region]}/compatible-mode/v1/chat/completions"
                )
            else:
                endpoint = endpoints[name]
            providers[name] = ChatCompletions(http, key, endpoint, name)
    return providers
