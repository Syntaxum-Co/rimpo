from pathlib import Path
from typing import Protocol
from urllib.parse import quote

import httpx
from pydantic import BaseModel, Field

from .models import Agent, Completion

REPORT_EVENT = "com.rimpo.agent.report"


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

    async def whoami(self) -> str:
        response = await self.request("GET", "/account/whoami")
        return response.raise_for_status().json()["user_id"]

    async def sync(self, since: str | None) -> dict:
        params = {
            "timeout": 0,
            "filter": '{"presence":{"types":[]},"account_data":{"types":[]},'
            '"room":{"ephemeral":{"types":[]},"state":{"types":[]},'
            '"timeline":{"types":["m.room.message","m.room.encrypted"],"limit":50}}}',
        }
        if since is not None:
            params["since"] = since
        response = await self.request("GET", "/sync", params=params)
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

    async def joined_members(self, room_id: str) -> set[str]:
        response = await self.request(
            "GET", f"/rooms/{quote(room_id, safe='')}/joined_members"
        )
        return set(response.raise_for_status().json()["joined"])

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


class OpenRouter:
    def __init__(self, http: httpx.AsyncClient, api_key: str):
        self.http = http
        self.api_key = api_key

    async def complete(self, agent: Agent, prompt: str) -> Completion:
        response = await self.http.post(
            "https://openrouter.ai/api/v1/chat/completions",
            headers={"Authorization": f"Bearer {self.api_key}"},
            json={
                "model": agent.model,
                "temperature": agent.temperature,
                "max_tokens": agent.max_tokens,
                "provider": {"require_parameters": True, "data_collection": "deny"},
                "messages": [
                    {"role": "system", "content": agent.system_prompt},
                    {"role": "user", "content": prompt},
                ],
            },
        )
        result = ChatResponse.model_validate(response.raise_for_status().json())
        return Completion(
            text=result.choices[0].message.content,
            prompt_tokens=result.usage.prompt_tokens,
            completion_tokens=result.usage.completion_tokens,
            cost_usd=result.usage.cost,
        )
