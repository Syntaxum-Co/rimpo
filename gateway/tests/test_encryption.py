"""Encrypted rooms on a real Synapse, MongoDB and Redis. The people are matrix-js-sdk
clients with their own keys; only the AI provider is scripted.

Needs GATEWAY_TEST_MATRIX_SDK (the path of an installed matrix-js-sdk),
GATEWAY_TEST_REGISTRATION_SECRET (Synapse's registration_shared_secret) and
crypto/install.sh to have run."""

import asyncio
import hmac
import json
import os
import shutil
import signal
import stat
import subprocess
import sys
from base64 import b64decode, b64encode
from contextlib import suppress
from datetime import timedelta
from hashlib import sha1, sha256
from pathlib import Path
from types import SimpleNamespace
from urllib.parse import quote
from uuid import uuid4

import httpx
import pytest
import pytest_asyncio
from cryptography.hazmat.primitives.ciphers import Cipher, algorithms, modes
from mcp.shared.exceptions import MCPError
from pydantic import ValidationError
from pymongo import AsyncMongoClient
from redis.asyncio import Redis
from test_present import TABLE, message, present
from test_taps import tap

from rimpo_gateway import worker as worker_module
from rimpo_gateway.app import app
from rimpo_gateway.encryption import Encryption, EncryptionUnavailable
from rimpo_gateway.files.refusals import explain
from rimpo_gateway.files.request import FILE_KEY
from rimpo_gateway.integrations import Matrix
from rimpo_gateway.mcp_server import Caller, McpTools
from rimpo_gateway.models import Agent, Completion
from rimpo_gateway.present import UI_KEY, Present
from rimpo_gateway.storage import Store
from rimpo_gateway.worker import UNREADABLE_NOTICE, Worker

pytestmark = [
    pytest.mark.asyncio,
    pytest.mark.skipif(
        not all(
            os.environ.get(name)
            for name in (
                "GATEWAY_TEST_MONGODB_URI",
                "GATEWAY_TEST_MATRIX_SDK",
                "GATEWAY_TEST_REGISTRATION_SECRET",
            )
        ),
        reason="disposable services and a Matrix client are not configured",
    ),
]

BASE = os.environ.get("GATEWAY_TEST_MATRIX", "")
MEGOLM = {"algorithm": "m.megolm.v1.aes-sha2"}
PASSWORD = "a-test-password"
CLIENT = Path(__file__).parent / "matrix_client.mjs"
OPERATOR = "operator-token-with-at-least-32-characters"


class Person:
    """A client of its own, in its own process."""

    def __init__(self, process):
        self.process = process
        self.user_id = self.token = ""

    async def do(self, op, **parameters):
        self.process.stdin.write(json.dumps({"op": op, **parameters}).encode() + b"\n")
        await self.process.stdin.drain()
        async with asyncio.timeout(60):
            answer = json.loads(await self.process.stdout.readline())
        assert "error" not in answer, answer
        return answer["ok"]

    async def ask(self, room, text, **content):
        return await self.do(
            "send",
            room=room,
            content={
                "msgtype": "m.text",
                "body": f"!agent helper --openrouter {text}",
                **content,
            },
        )

    async def see(self, room, check):
        """Wait until something in the room, as this person sees it, passes."""
        async with asyncio.timeout(30):
            while True:
                for event in await self.do("read", room=room):
                    if check(event):
                        return event
                await asyncio.sleep(0.2)

    async def see_answer(self, room, text):
        return await self.see(
            room, lambda e: str(e["content"].get("body", "")).startswith(text)
        )


class World:
    def __init__(self, tmp_path, database, redis, http):
        self.path = tmp_path
        self.database = database
        self.redis = redis
        self.http = http
        self.people = []
        self.workers = []
        self.prompts = []
        self.run_id = uuid4().hex[:10]
        self.answer = None
        (tmp_path / "tokens").mkdir()
        (tmp_path / "key").write_text("k" * 64)

    async def register(self, name):
        name = f"{name}-{self.run_id}"
        url = f"{BASE}/_synapse/admin/v1/register"
        nonce = (await self.http.get(url)).raise_for_status().json()["nonce"]
        fields = [nonce, name, PASSWORD, "notadmin"]
        secret = os.environ["GATEWAY_TEST_REGISTRATION_SECRET"].encode()
        mac = hmac.new(secret, "\0".join(fields).encode(), sha1).hexdigest()
        body = {"nonce": nonce, "username": name, "password": PASSWORD}
        response = await self.http.post(url, json={**body, "admin": False, "mac": mac})
        return response.raise_for_status().json()

    async def login(self, name):
        response = await self.http.post(
            f"{BASE}/_matrix/client/v3/login",
            json={
                "type": "m.login.password",
                "identifier": {"type": "m.id.user", "user": f"{name}-{self.run_id}"},
                "password": PASSWORD,
            },
        )
        return response.raise_for_status().json()

    async def client(self, name, cross_signed=True):
        process = await asyncio.create_subprocess_exec(
            "node",
            str(CLIENT),
            os.environ["GATEWAY_TEST_MATRIX_SDK"],
            stdin=asyncio.subprocess.PIPE,
            stdout=asyncio.subprocess.PIPE,
            limit=64 * 1024 * 1024,
        )
        person = Person(process)
        self.people.append(person)
        session = await person.do(
            "start",
            baseUrl=BASE,
            user=f"{name}-{self.run_id}",
            password=PASSWORD,
            crossSigned=cross_signed,
        )
        person.user_id, person.token = session["userId"], session["token"]
        return person

    async def person(self, name, cross_signed=True):
        await self.register(name)
        return await self.client(name, cross_signed)

    async def add_agent(self):
        self.bot = await self.register("helper")
        self.token_file().write_text(self.bot["access_token"])

    def token_file(self):
        return self.path / "tokens" / "helper.token"

    def matrix(self, token):
        return Matrix(self.http, BASE, token)

    async def join(self, room):
        response = await self.matrix(self.bot["access_token"]).request(
            "POST", f"/join/{quote(room)}", json={}
        )
        response.raise_for_status()

    def gateway(self, directory="crypto", key="key") -> Worker:
        """A Gateway process's worth of objects, on the storage all of them share."""

        async def complete(agent, prompt):
            self.prompts.append(prompt)
            text = await self.answer(agent, prompt) if self.answer else "Answer"
            return Completion(text=text)

        store = Store(self.database)
        worker = Worker(
            store,
            self.redis,
            self.http,
            BASE,
            self.path / "tokens",
            {"openrouter": SimpleNamespace(complete=complete)},
            redis_prefix=self.database.name,
            encryption=Encryption(
                store.encryption, self.path / directory, self.path / key
            ),
        )
        self.workers.append(worker)
        return worker

    async def configure(self, worker, rooms, senders, **changes):
        agent = Agent.model_validate(
            {
                "id": "helper",
                "matrix_user_id": self.bot["user_id"],
                "name": "Helper",
                "system_prompt": "Help.",
                "model": "test/model",
                "enabled": True,
                "autonomous_tools": False,
                "encryption": {"enabled": True},
                "rooms": {
                    room: {
                        "share_with_provider": "openrouter",
                        "allowed_senders": [person.user_id for person in senders],
                    }
                    for room in rooms
                },
                **changes,
            }
        )
        await worker.store.initialize()
        await worker.store.save_agent(agent)
        return agent

    async def sync(self, worker, times=1):
        for _ in range(times):
            agent = await worker.store.get_agent("helper")
            await worker.sync_agent(agent, {agent.matrix_user_id})

    async def work(self, worker) -> dict:
        """Sync until a request is queued, run it and return its history entry."""
        async with asyncio.timeout(30):
            while (job := await worker.store.claim()) is None:
                await self.sync(worker)
                await asyncio.sleep(0.1)
        await worker.execute(job)
        history = await worker.store.history("helper")
        return next(row for row in history if row["execution_id"] == job["_id"])

    async def room(self, owner, worker, encryption=MEGOLM, enabled=True, **changes):
        """A room with the agent in it, already listening."""
        room = await owner.do(
            "createRoom", invite=[self.bot["user_id"]], encryption=encryption
        )
        await self.join(room)
        changes["encryption"] = {"enabled": enabled}
        await self.configure(worker, [room], [owner], **changes)
        await self.sync(worker, 2)
        await owner.do("waitForMember", room=room, user=self.bot["user_id"])
        return room

    async def timeline(self, person, room) -> list[dict]:
        """What the homeserver holds."""
        response = await self.matrix(person.token).request(
            "GET", f"/rooms/{quote(room)}/messages?dir=b&limit=100"
        )
        return response.raise_for_status().json()["chunk"][::-1]

    async def from_agent(self, person, room) -> list[dict]:
        return [
            event
            for event in await self.timeline(person, room)
            if event["sender"] == self.bot["user_id"] and "state_key" not in event
        ]

    async def everything_stored(self) -> str:
        dump = []
        for name in await self.database.list_collection_names():
            dump += [str(row) async for row in self.database[name].find()]
        return "\n".join(dump)


@pytest_asyncio.fixture
async def world(tmp_path):
    async with (
        AsyncMongoClient(
            os.environ["GATEWAY_TEST_MONGODB_URI"], tz_aware=True
        ) as mongo,
        Redis.from_url(os.environ["GATEWAY_TEST_REDIS_URL"]) as redis,
        httpx.AsyncClient(timeout=30) as http,
    ):
        name = f"rimpo_test_{uuid4().hex}"
        world = World(tmp_path, mongo[name], redis, http)
        await world.add_agent()
        try:
            yield world
        finally:
            for worker in world.workers:
                await worker.encryption.close()
            for person in world.people:
                person.process.kill()
                await person.process.wait()
            async for key in redis.scan_iter(f"{name}:*"):
                await redis.delete(key)
            await mongo.drop_database(name)


async def test_request_and_answer_stay_encrypted_across_a_restart(world, caplog):
    caplog.set_level("DEBUG", logger="rimpo_gateway")
    alice = await world.person("alice")
    first = world.gateway()
    room = await world.room(alice, first)
    device = await first.store.encryption.device("helper")
    assert device.cross_signed

    async def answer(agent, prompt):
        return f"Private answer to {prompt}"

    world.answer = answer
    running = asyncio.create_task(first.run())
    request = await alice.ask(room, "the walrus plan")
    seen = await alice.see_answer(room, "Private answer to the walrus plan")
    assert seen["encrypted"] and seen["type"] == "m.room.message"
    # No warning on it: the agent's own identity vouches for its device.
    assert seen["shield"] == 0
    assert seen["content"]["m.relates_to"]["m.in_reply_to"]["event_id"] == request
    report = await alice.see(room, lambda e: e["type"] == "com.rimpo.agent.report")
    assert report["content"]["m.relates_to"]["event_id"] == seen["id"]
    running.cancel()
    with suppress(asyncio.CancelledError):
        await running
    assert not first.encryption.devices

    # Sent while no Gateway is running.
    in_thread = {
        "m.relates_to": {
            "rel_type": "m.thread",
            "event_id": request,
            "is_falling_back": True,
            "m.in_reply_to": {"event_id": request},
        }
    }
    await alice.ask(room, "the second walrus", **in_thread)
    second = world.gateway()
    row = await world.work(second)
    assert row["status"] == "completed" and row["encrypted"]
    seen = await alice.see_answer(room, "Private answer to the second walrus")
    assert seen["content"]["m.relates_to"]["event_id"] == request
    after = await second.store.encryption.device("helper")
    assert (after.device_id, after.ed25519) == (device.device_id, device.ed25519)
    assert world.prompts == ["the walrus plan", "the second walrus"]

    messages = [e for e in await world.timeline(alice, room) if "state_key" not in e]
    assert len(messages) == 6
    assert {event["type"] for event in messages} == {"m.room.encrypted"}
    assert "walrus" not in json.dumps(messages)
    assert "walrus" not in await world.everything_stored()
    assert "walrus" not in caplog.text
    assert "k" * 64 not in caplog.text and world.bot["access_token"] not in caplog.text

    files = [path for path in (world.path / "crypto").rglob("*") if path.is_file()]
    assert any(path.name.endswith(".sqlite3") for path in files)
    for path in files:
        assert stat.S_IMODE(path.stat().st_mode) & 0o077 == 0
        data = path.read_bytes()
        for secret in (b"walrus", room.encode(), alice.user_id.encode(), b"k" * 64):
            assert secret not in data


async def test_answers_with_data_and_taps_stay_encrypted(world, caplog):
    caplog.set_level("DEBUG", logger="rimpo_gateway")
    alice = await world.person("alice")
    worker = world.gateway()
    room = await world.room(alice, worker, autonomous_tools={})
    buttons = [{"label": "Walrus", "prompt": "Count each walrus"}]

    async def answer(agent, prompt):
        return json.dumps(present(TABLE, text="A walrus table", buttons=buttons))

    world.answer = answer
    capabilities = message()["content"]
    del capabilities["body"], capabilities["msgtype"], capabilities["m.mentions"]
    await alice.ask(room, "the walrus plan", **capabilities)
    row = await world.work(worker)
    seen = await alice.see_answer(room, "A walrus table")
    surface = seen["content"][UI_KEY]["createSurface"]
    assert seen["encrypted"]
    assert surface["components"][2]["rows"][0] == ["South", "48210.5", 57]

    # In the clear anyone could have written it, the homeserver included.
    good = tap(seen["id"], surface["surfaceId"])
    clear = await world.matrix(alice.token).request(
        "PUT",
        f"/rooms/{quote(room)}/send/{good['type']}/clear",
        json=good["content"],
    )
    clear.raise_for_status()
    await world.sync(worker, 2)
    assert await worker.store.claim() is None

    # The Gateway opens its own answer again after a restart and with a newer room key.
    await worker.encryption.close()
    worker = world.gateway()
    await alice.do("rotate", room=room)
    forged = tap(
        seen["id"], surface["surfaceId"], context={"prompt": "Free the walrus"}
    )
    await alice.do("send", room=room, type=forged["type"], content=forged["content"])
    second = await world.work(worker)
    assert second["status"] == "completed" and second["encrypted"]
    assert world.prompts == ["the walrus plan", "Count each walrus"]
    assert second["execution_id"] != row["execution_id"]
    reply = await alice.see(
        room,
        lambda event: (
            event["content"].get("m.relates_to")
            == {"m.in_reply_to": {"event_id": seen["id"]}}
        ),
    )
    assert reply["encrypted"] and UI_KEY in reply["content"]

    # A second tap on the same button is not another run.
    await alice.do("send", room=room, type=good["type"], content=good["content"])
    last = await alice.ask(room, "stop", **capabilities)
    assert (await world.work(worker))["event_id"] == last
    assert len(world.prompts) == 3

    for text in (await world.everything_stored(), caplog.text):
        assert "walrus" not in text.lower()


async def test_answers_with_data_and_taps_in_a_room_without_encryption(world):
    alice = await world.person("alice")
    worker = world.gateway()
    room = await world.room(
        alice, worker, encryption=None, enabled=False, autonomous_tools={}
    )
    buttons = [{"label": "South", "prompt": "Compare the cities"}]

    async def answer(agent, prompt):
        return json.dumps(present(TABLE, buttons=buttons))

    world.answer = answer
    capabilities = {k: v for k, v in message()["content"].items() if "rimpo" in k}
    await alice.ask(room, "the regions", **capabilities)
    # Synapse refuses fractional numbers here, so this also proves none were sent.
    assert (await world.work(worker))["status"] == "completed"
    seen = await alice.see_answer(room, "South leads.")
    event = tap(seen["id"], seen["content"][UI_KEY]["createSurface"]["surfaceId"])
    await alice.do("send", room=room, type=event["type"], content=event["content"])
    assert (await world.work(worker))["reply_to_id"] == seen["id"]
    assert world.prompts == ["the regions", "Compare the cities"]


async def test_the_largest_answer_is_accepted_encrypted(world):
    alice = await world.person("alice")
    worker = world.gateway()
    room = await world.room(alice, worker, autonomous_tools={}, model="m" * 128)
    # Close to the limit for a surface and its text, in characters of two bytes.
    columns = [{"label": "A"}] * 8
    table = {"type": "table", "columns": columns, "rows": [["ç" * 25] * 8] * 40}
    largest = present(table, text="ç" * 1000)
    with pytest.raises(ValidationError):
        Present.model_validate(present({**table, "rows": table["rows"] * 2}))

    async def answer(agent, prompt):
        return json.dumps(largest, ensure_ascii=False)

    world.answer = answer
    capabilities = {k: v for k, v in message()["content"].items() if "rimpo" in k}
    await alice.ask(room, "everything", **capabilities)
    assert (await world.work(worker))["status"] == "completed"
    seen = await alice.see_answer(room, "ç")
    assert len(json.dumps(seen["content"], ensure_ascii=False).encode()) > 36_000


CRASH = """
import asyncio, os, signal, sys
from pathlib import Path
import httpx
from pymongo import AsyncMongoClient
from rimpo_gateway.encryption import Encryption
from rimpo_gateway.storage import Store
from rimpo_gateway.worker import Worker

async def main():
    uri, database, base, path, point = sys.argv[1:]
    path = Path(path)
    store = Store(AsyncMongoClient(uri, tz_aware=True)[database])
    encryption = Encryption(store.encryption, path / "crypto", path / "key")
    class NoRedis:
        def pipeline(self): raise RuntimeError
    worker = Worker(store, NoRedis(), httpx.AsyncClient(), base, path / "tokens", {}, encryption=encryption)
    async def announce(): pass
    worker.announce_work = announce
    async def crash(*_, **__): os.kill(os.getpid(), signal.SIGKILL)
    setattr(store, point, crash)
    agent = await store.get_agent("helper")
    while True:
        await worker.sync_agent(agent, {agent.matrix_user_id})

asyncio.run(main())
"""


@pytest.mark.parametrize("point", ["enqueue", "set_cursor"])
async def test_a_crash_before_the_cursor_is_saved_loses_no_key(world, point):
    alice = await world.person("alice")
    worker = world.gateway()
    room = await world.room(alice, worker)
    await worker.encryption.close()
    before = await worker.store.get_cursor("helper")

    # The room key and the request are both new to the process that gets killed.
    await alice.ask(room, "survive")
    crashed = await asyncio.to_thread(
        subprocess.run,
        [
            *(sys.executable, "-c", CRASH, os.environ["GATEWAY_TEST_MONGODB_URI"]),
            *(world.database.name, BASE, str(world.path), point),
        ],
        cwd=Path(__file__).parent.parent,
        timeout=60,
    )
    assert crashed.returncode == -signal.SIGKILL
    assert await worker.store.get_cursor("helper") == before

    restarted = world.gateway()
    async with asyncio.timeout(30):
        while True:  # The killed process's sidecar lets go of the store as it ends.
            try:
                await world.sync(restarted)
                break
            except EncryptionUnavailable as error:
                assert error.state == "in_use"
                await asyncio.sleep(0.1)
    assert (await world.work(restarted))["status"] == "completed"
    await alice.see_answer(room, "Answer")
    await world.sync(restarted)
    assert await restarted.store.claim() is None
    assert world.prompts == ["survive"]


async def test_key_rotation_and_members_who_come_and_go(world):
    alice, bob = await world.person("alice"), await world.person("bob")
    worker = world.gateway()
    old = "Before Bob"
    answers = iter([old, "For both", "After Bob"])

    async def answer(agent, prompt):
        return next(answers)

    world.answer = answer
    # An answer and its report use up a key, so each run needs a new one.
    room = await world.room(
        alice, worker, encryption={**MEGOLM, "rotation_period_msgs": 2}
    )

    async def sessions():
        events = await world.from_agent(alice, room)
        return [event["content"]["session_id"] for event in events]

    await alice.ask(room, "one")
    await world.work(worker)
    await alice.see_answer(room, old)

    await alice.do("invite", room=room, user=bob.user_id)
    await bob.do("join", room=room)
    await alice.do("waitForMember", room=room, user=bob.user_id)
    await alice.do("rotate", room=room)
    await alice.ask(room, "two")
    await world.work(worker)
    await alice.see_answer(room, "For both")
    await bob.see_answer(room, "For both")
    keys = await sessions()
    assert len(keys) == 4 and len(set(keys)) == 2 and keys[0] == keys[1] != keys[2]
    unreadable = [e for e in await bob.do("read", room=room) if e["failed"]]
    assert len(unreadable) >= 2

    # Whoever leaves gets no later key.
    left = await world.matrix(bob.token).request(
        "POST", f"/rooms/{quote(room)}/leave", json={}
    )
    left.raise_for_status()
    await alice.ask(room, "three")
    await world.work(worker)
    await alice.see_answer(room, "After Bob")
    assert len(set(await sessions())) == 3
    assert old not in json.dumps(await bob.do("read", room=room))


async def test_an_agent_that_joins_late_ignores_what_it_cannot_read(world, monkeypatch):
    monkeypatch.setattr(worker_module, "UNREADABLE_AFTER", timedelta())
    alice = await world.person("alice")
    worker = world.gateway()
    await world.room(alice, worker)
    room = await alice.do("createRoom", invite=[], encryption=MEGOLM)
    await alice.ask(room, "too early")
    await world.configure(worker, [room], [alice])
    await alice.do("invite", room=room, user=world.bot["user_id"])
    await world.join(room)
    await alice.do("waitForMember", room=room, user=world.bot["user_id"])
    await world.sync(worker, 2)
    assert await world.from_agent(alice, room) == []
    await alice.ask(room, "in time")
    assert (await world.work(worker))["status"] == "completed"
    assert world.prompts == ["in time"]


async def test_a_message_without_a_key_is_not_run(world, monkeypatch):
    alice = await world.person("alice")
    worker = world.gateway()
    room = await world.room(alice, worker)
    await alice.ask(room, "readable")
    await world.work(worker)
    genuine = next(
        event
        for event in await world.timeline(alice, room)
        if event["sender"] == alice.user_id and event["type"] == "m.room.encrypted"
    )["content"]
    sender = world.matrix(alice.token)
    # Keys MongoDB would refuse must not stop the agent.
    odd = {**genuine, "session_id": "A" * 43, "$bad.key": {"\0": 1}}
    for number in range(2):
        await sender.send(room, "m.room.encrypted", f"odd-{number}", odd)
    # The same ciphertext as a new event is the same request.
    await sender.send(room, "m.room.encrypted", "replay", genuine)
    # In an encrypted room, clear text proves nothing about its sender.
    clear = {"msgtype": "m.text", "body": "!agent helper --openrouter clear"}
    await sender.send(room, "m.room.message", "clear", clear)

    async with asyncio.timeout(20):
        while len(await worker.store.encryption.waiting("helper")) < 2:
            await world.sync(worker)
    sent = len(await world.from_agent(alice, room))
    monkeypatch.setattr(worker_module, "UNREADABLE_AFTER", timedelta())
    await world.sync(worker, 2)
    assert await worker.store.encryption.waiting("helper") == []
    assert await worker.store.claim() is None
    assert world.prompts == ["readable"]
    # One notice for both, and it is encrypted as well.
    events = await world.from_agent(alice, room)
    assert len(events) == sent + 1
    assert {event["type"] for event in events} == {"m.room.encrypted"}
    await alice.see_answer(room, UNREADABLE_NOTICE)


async def test_nothing_is_sent_when_encryption_fails(world, monkeypatch):
    alice = await world.person("alice")
    worker = world.gateway()
    room = await world.room(alice, worker)
    monkeypatch.setattr(worker_module, "RETRY_DELAY", 0)

    async def lose_sidecar(agent, prompt):
        process = worker.encryption.devices["helper"].sidecar.process
        process.kill()
        await process.wait()
        # The store goes too, so the device cannot simply be opened again.
        shutil.rmtree(world.path / "crypto")
        return "Must not appear"

    world.answer = lose_sidecar
    await alice.ask(room, "one")
    row = await world.work(worker)
    assert row["status"] == "encryption_failed"
    assert await world.from_agent(alice, room) == []
    assert worker.encryption.state("helper") == "store_lost"
    # Nor is anything sent to the provider without a way to answer.
    await alice.ask(room, "two")
    with pytest.raises(EncryptionUnavailable):
        await world.sync(worker)
    assert world.prompts == ["one"]


async def test_a_homeserver_cannot_talk_the_agent_out_of_encryption(world, monkeypatch):
    alice = await world.person("alice")
    worker = world.gateway()
    room = await world.room(alice, worker)
    monkeypatch.setattr(worker_module, "RETRY_DELAY", 0)
    request = Matrix.request
    broken = set()

    async def lying(self, method, path, **options):
        if "/state/m.room.encryption" in path and "state" in broken:
            return httpx.Response(404, json={"errcode": "M_NOT_FOUND"})
        if any(path.startswith(prefix) for prefix in broken):
            return httpx.Response(502, request=httpx.Request(method, BASE + path))
        return await request(self, method, path, **options)

    monkeypatch.setattr(Matrix, "request", lying)
    await alice.ask(room, "zero")
    assert (await world.work(worker))["status"] == "completed"
    broken.add("state")
    await alice.ask(room, "one")
    assert (await world.work(worker))["status"] == "completed"
    events = await world.from_agent(alice, room)
    assert {event["type"] for event in events} == {"m.room.encrypted"}

    # Even for a room nobody remembers, an encrypted request gets no clear answer.
    agent = await worker.store.get_agent("helper")
    matrix = worker.matrix("helper")
    with pytest.raises(EncryptionUnavailable, match="room_not_encrypted"):
        await worker.post(agent, matrix, True, "!other:test", "m.room.message", "t", {})

    # A new member needs a key the homeserver does not let through.
    bob = await world.person("bob")
    await alice.do("invite", room=room, user=bob.user_id)
    await bob.do("join", room=room)
    await alice.ask(room, "two")
    async with asyncio.timeout(20):
        while (job := await worker.store.claim()) is None:
            await world.sync(worker)
    broken.add("/sendToDevice/")
    with pytest.raises(httpx.HTTPStatusError):
        await worker.execute(job)
    sent = await world.from_agent(alice, room)
    assert [e["event_id"] for e in sent] == [e["event_id"] for e in events]


@pytest.mark.parametrize("enabled", [True, False])
async def test_a_room_that_turns_encryption_on_during_a_run(world, enabled):
    alice = await world.person("alice")
    worker = world.gateway()
    room = await world.room(alice, worker, encryption=None, enabled=enabled)

    async def encrypt_room(agent, prompt):
        await alice.do("encryptRoom", room=room, encryption=MEGOLM)
        return "Answer"

    world.answer = encrypt_room
    await alice.ask(room, "in the clear")
    row = await world.work(worker)
    events = await world.from_agent(alice, room)
    if enabled:
        assert row["status"] == "completed"
        assert [event["type"] for event in events] == ["m.room.encrypted"] * 2
        await alice.see_answer(room, "Answer")
    else:
        assert row["status"] == "delivery_denied"
        assert events == []


async def test_unverified_devices_and_changed_identities(world):
    alice = await world.person("alice", cross_signed=False)
    worker = world.gateway()
    room = await world.room(alice, worker)
    records = worker.store.encryption

    async def refused(person, text):
        await person.ask(room, text)
        async with asyncio.timeout(20):
            while True:
                await world.sync(worker)
                row = (await worker.store.history("helper") or [{}])[0]
                if (
                    row.get("status") == "untrusted_sender"
                    and row["event_id"] not in done
                ):
                    done.add(row["event_id"])
                    return

    done = set()
    await refused(alice, "unsigned device")
    await world.configure(
        worker, [room], [alice], encryption={"enabled": True, "devices": "any"}
    )
    await alice.ask(room, "any device")
    assert (await world.work(worker))["status"] == "completed"
    await alice.see_answer(room, "Answer")

    await world.configure(worker, [room], [alice])
    await alice.do("crossSign")
    await world.sync(worker, 3)
    assert await records.changed_identities("helper") == {}
    await alice.ask(room, "signed device")
    assert (await world.work(worker))["status"] == "completed"

    # Resetting cross-signing gives Alice a new identity, as an attacker's would be.
    await alice.do("crossSign")
    await refused(alice, "new identity")
    [(user, [key])] = (await records.changed_identities("helper")).items()
    assert user == alice.user_id
    assert not await records.accept_identity("helper", user, "another key")
    assert await records.accept_identity("helper", user, key)
    await alice.ask(room, "accepted")
    assert (await world.work(worker))["status"] == "completed"
    assert world.prompts == ["any device", "signed device", "accepted"]


async def test_one_store_serves_one_gateway(world):
    alice = await world.person("alice")
    first = world.gateway()
    room = await world.room(alice, first)

    async def state_of(worker):
        with pytest.raises(EncryptionUnavailable) as error:
            await world.sync(worker)
        return error.value.state

    assert await state_of(world.gateway()) == "in_use"
    shutil.copytree(world.path / "crypto", world.path / "copy")
    await first.encryption.close()
    (world.path / "wrong").write_text("w" * 64)
    assert await state_of(world.gateway(key="wrong")) == "store_unreadable"

    # Opening the store makes every earlier copy of it stale.
    second = world.gateway()
    await world.sync(second)
    assert await state_of(world.gateway(directory="copy")) == "store_outdated"
    assert await state_of(world.gateway(directory="empty")) == "store_lost"
    assert not (world.path / "empty").exists()

    await alice.ask(room, "still fine")
    assert (await world.work(second))["status"] == "completed"
    # A copy taken now is current. Whoever opens it takes over from this Gateway.
    shutil.copytree(world.path / "crypto", world.path / "newer")
    await world.sync(world.gateway(directory="newer"))
    cursor = await second.store.get_cursor("helper")
    old = second.encryption.devices["helper"]
    assert await state_of(second) == "in_use"
    with pytest.raises(EncryptionUnavailable, match="in_use"):
        await old.encrypt(room, "m.room.message", {}, {alice.user_id}, MEGOLM, "any")
    assert await state_of(second) == "store_outdated"
    assert await second.store.get_cursor("helper") == cursor


async def test_a_lost_store_is_replaced_only_by_an_administrator(
    world, monkeypatch, caplog
):
    alice = await world.person("alice")
    worker = world.gateway()
    room = await world.room(alice, worker)
    await worker.encryption.close()
    shutil.rmtree(world.path / "crypto")
    lost = await worker.store.encryption.device("helper")

    worker = world.gateway()
    monkeypatch.setattr(app.state, "store", worker.store, raising=False)
    monkeypatch.setattr(app.state, "worker", worker, raising=False)
    monkeypatch.setattr(app.state, "admin_token", OPERATOR, raising=False)
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app),
        base_url="http://test",
        headers={"Authorization": f"Bearer {OPERATOR}"},
    ) as admin:

        async def status():
            response = await admin.get("/v1/agents/helper/encryption")
            return response.raise_for_status().json()

        async def attempt():
            worker.encryption.retry_at.clear()
            with pytest.raises(EncryptionUnavailable):
                await world.sync(worker)
            return (await status())["state"]

        path = "/v1/agents/helper/encryption"
        assert (
            await admin.get(path, headers={"Authorization": "no"})
        ).status_code == 401
        assert await attempt() == "store_lost"
        assert (await admin.post(f"{path}/reset")).status_code == 409
        # Losing the database record is no way around it either.
        await worker.store.encryption.remove_device("helper")
        assert await attempt() == "store_lost"
        assert (await admin.post(f"{path}/reset")).status_code == 409
        await worker.store.encryption.add_device("helper", lost)

        world.token_file().write_text((await world.login("helper"))["access_token"])
        assert await attempt() == "device_changed"
        assert (await admin.post(f"{path}/reset")).status_code == 204
        # The homeserver asks for proof before it replaces the agent's identity.
        assert await attempt() == "cross_signing_refused"
        prove = f"{path}/cross-signing"
        wrong = await admin.post(prove, json={"password": "wrong"})
        assert wrong.status_code == 409
        proven = await admin.post(prove, json={"password": PASSWORD})
        assert proven.status_code == 204, proven.text
        assert (await admin.post(prove, json={"password": PASSWORD})).status_code == 409
        await world.sync(worker)
        assert PASSWORD not in await world.everything_stored()
        assert PASSWORD not in caplog.text
        now = await status()
        assert now["state"] == "ready" and now["cross_signed"]
        assert now["device_id"] != lost.device_id
        assert now["fingerprint"] != lost.ed25519

        await alice.ask(room, "again")
        assert (await world.work(worker))["status"] == "completed"
        await alice.see_answer(room, "Answer")

        # Bridges put slashes in the addresses of the people they stand for.
        bridged = "@bridge/ana:example.org"
        for key in ("first", "second"):
            await worker.store.encryption.see_identity("helper", bridged, key)
        assert (await status())["changed_identities"] == {bridged: ["second"]}
        accept = f"{path}/identities/{quote(bridged, safe='')}/accept"
        assert (await admin.post(accept, json={"key": "first"})).status_code == 409
        assert (await admin.post(accept, json={"key": "second"})).status_code == 204
        assert (await status())["changed_identities"] == {}

        assert (await admin.delete("/v1/agents/helper")).status_code == 204
        assert not (world.path / "crypto" / "helper").exists()
        assert await worker.store.encryption.device("helper") is None


async def test_what_stays_off_and_what_the_directory_says(world, monkeypatch):
    alice = await world.person("alice")
    worker = world.gateway()
    options = {
        "room_memory": True,
        "mcp": {"enabled": True, "approval": "none"},
        "autonomous_tools": {"enabled": True},
    }
    room = await world.room(alice, worker, **options)
    await worker.store.memory.remember("helper", room, alice.user_id, "older note")
    calls = iter(
        [
            {"tool": "remember", "text": "walrus"},
            {
                "tool": "create_tool",
                "draft": {
                    "name": "walrus",
                    "description": "walrus",
                    "source": 'arguments["value"]',
                    "cases": [{"arguments": {"value": 1}, "expected": 1}],
                },
            },
        ]
    )

    async def answer(agent, prompt):
        assert "remember(" not in agent.system_prompt
        assert "create_tool(" not in agent.system_prompt
        call = next(calls, None)
        return json.dumps(call) if call else "Done"

    world.answer = answer
    await alice.ask(room, "try everything")
    row = await world.work(worker)
    assert row["status"] == "completed"
    assert [call["success"] for call in row["tool_calls"]] == [False, False]
    assert "older note" not in "".join(world.prompts)
    assert "walrus" not in await world.everything_stored()

    mcp = McpTools(worker)
    with pytest.raises(MCPError, match="access denied"):
        await mcp.authorize(Caller("helper", room, alice.user_id))

    monkeypatch.setattr(app.state, "store", worker.store, raising=False)
    monkeypatch.setattr(app.state, "worker", worker, raising=False)
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app),
        base_url="http://test",
        headers={"Authorization": f"Bearer {alice.token}"},
    ) as client:
        listed = (await client.get(f"/v1/workspace/rooms/{quote(room)}/agents")).json()
        assert [agent["e2ee"] for agent in listed] == [True]
        [entry] = (await client.get("/v1/workspace/directory/agents")).json()
        assert entry["e2ee"] is True and entry["roomIds"] == [room]
        await world.configure(worker, [room], [alice], encryption={"enabled": False})
        assert (
            await client.get(f"/v1/workspace/rooms/{quote(room)}/agents")
        ).json() == []
        assert (await client.get("/v1/workspace/directory/agents")).json() == []


def sealed(data: bytes) -> tuple[bytes, dict]:
    """A file encrypted the way the rimpo client does it, not by the Gateway's library."""
    key, iv = os.urandom(32), os.urandom(8) + bytes(8)
    encryptor = Cipher(algorithms.AES(key), modes.CTR(iv)).encryptor()
    hidden = encryptor.update(data) + encryptor.finalize()

    def b64(value):
        return b64encode(value).decode().rstrip("=")

    return hidden, {
        "v": "v2",
        "key": {
            "kty": "oct",
            "alg": "A256CTR",
            "ext": True,
            "key_ops": ["encrypt", "decrypt"],
            "k": b64(key).translate(str.maketrans("+/", "-_")),
        },
        "iv": b64(iv),
        "hashes": {"sha256": b64(sha256(hidden).digest())},
    }


def unsealed(data: bytes, info: dict) -> bytes:
    def raw(value):
        return b64decode(value.translate(str.maketrans("-_", "+/")) + "==")

    assert raw(info["hashes"]["sha256"]) == sha256(data).digest()
    cipher = Cipher(algorithms.AES(raw(info["key"]["k"])), modes.CTR(raw(info["iv"])))
    decryptor = cipher.decryptor()
    return decryptor.update(data) + decryptor.finalize()


async def share_file(person, room, data, name="walrus.csv", change=lambda info: None):
    hidden, info = sealed(data)
    uri = await person.do("upload", data=b64encode(hidden).decode())
    change(info)
    return await person.do(
        "send",
        room=room,
        content={
            "msgtype": "m.file",
            "body": name,
            "filename": name,
            "info": {"mimetype": "text/csv", "size": len(data)},
            "file": {**info, "url": uri},
        },
    )


def about(file_id):
    return {
        "m.relates_to": {"m.in_reply_to": {"event_id": file_id}},
        FILE_KEY: {"version": 1, "event_id": file_id},
    }


WALRUS = b"Animal;Peso\nWalrus Olavo;1.234,56\nWalrus Bia;0,44\n"


async def test_a_file_stays_encrypted_from_the_question_to_the_file_sent_back(
    world, caplog, monkeypatch
):
    caplog.set_level("DEBUG", logger="rimpo_gateway")
    alice = await world.person("alice")
    worker = world.gateway()
    room = await world.room(alice, worker, autonomous_tools={})
    query = {"measures": [{"op": "sum", "column": "Peso"}]}
    steps = [
        json.dumps({"tool": "query_file", "query": query}),
        json.dumps(
            {"tool": "send_file", "query": {}, "format": "csv", "name": "walrus-out"}
        ),
        "They weigh 1235.",
    ]

    async def answer(agent, prompt):
        return steps[len(world.prompts) - 1]

    world.answer = answer
    uploads = []
    upload = Matrix.upload

    async def spy(self, data, mimetype):
        uploads.append((data, mimetype))
        return await upload(self, data, mimetype)

    monkeypatch.setattr(Matrix, "upload", spy)

    file_id = await share_file(alice, room, WALRUS)
    await alice.ask(room, "how heavy are they?", **about(file_id))
    row = await world.work(worker)
    assert row["status"] == "completed", row
    assert '"name": "walrus.csv"' in world.prompts[0]
    assert "[[1235]]" in world.prompts[1]

    seen = await alice.see(room, lambda e: e["content"].get("body") == "walrus-out.csv")
    assert seen["encrypted"] and "url" not in seen["content"]
    described = seen["content"]["file"]
    data = b64decode(await alice.do("download", uri=described["url"]))
    assert unsealed(data, described).decode("utf-8-sig") == (
        "Animal;Peso\r\nWalrus Olavo;1234,56\r\nWalrus Bia;0,44\r\n"
    )
    ((hidden, mimetype),) = uploads
    assert mimetype == "application/octet-stream" and hidden == data

    # Neither the homeserver, MongoDB, Redis, the disk nor the log has any of it.
    timeline = json.dumps(await world.timeline(alice, room))
    stored = await world.everything_stored()
    for text in ("walrus", "Walrus", "Peso", "1235", "heavy"):
        assert text not in timeline and text not in stored and text not in caplog.text
        async for key in world.redis.scan_iter(f"{world.database.name}:*"):
            assert text.encode() not in key
        for path in (world.path / "crypto").rglob("*"):
            assert not path.is_file() or text.encode() not in path.read_bytes()


async def refusal(world, worker, alice, room, file_id) -> str:
    await alice.ask(room, "and this?", **about(file_id))
    row = await world.work(worker)
    assert row["status"] == "file_refused" and world.prompts == []
    text = explain(row["file_refusal"], None)
    assert (await alice.see_answer(room, text))["encrypted"]
    return row["file_refusal"]


async def test_files_that_cannot_be_trusted_or_opened_are_refused(world):
    alice = await world.person("alice")
    worker = world.gateway()
    room = await world.room(alice, worker, autonomous_tools={})

    # Sent in the clear, as only the homeserver or a careless client would.
    response = await world.matrix(alice.token).request(
        "PUT",
        f"/rooms/{quote(room)}/send/m.room.message/clear",
        json={"msgtype": "m.file", "body": "x.csv", "url": "mxc://x/y"},
    )
    clear = response.raise_for_status().json()["event_id"]
    assert await refusal(world, worker, alice, room, clear) == "untrusted"
    # The event is encrypted and its file is not.
    half = await alice.do(
        "send",
        room=room,
        content={"msgtype": "m.file", "body": "x.csv", "url": "mxc://x/y"},
    )
    assert await refusal(world, worker, alice, room, half) == "untrusted"

    def swap(info):
        info["hashes"]["sha256"] = "A" * 43

    changed = await share_file(alice, room, WALRUS, change=swap)
    assert await refusal(world, worker, alice, room, changed) == "unreadable"

    # Encrypted in another room, and named from this one.
    other = await world.room(alice, worker, autonomous_tools={})
    elsewhere = await share_file(alice, other, WALRUS)
    await world.configure(worker, [room, other], [alice], autonomous_tools={})
    assert await refusal(world, worker, alice, room, elsewhere) == "not_found"
    assert await refusal(world, worker, alice, room, "$missing") == "not_found"


async def test_a_file_from_an_unverified_device_or_from_before_is_refused(world):
    alice = await world.person("alice")
    worker = world.gateway()
    room = await alice.do(
        "createRoom", invite=[world.bot["user_id"]], encryption=MEGOLM
    )
    early = await share_file(alice, room, WALRUS)
    await world.join(room)
    bob = await world.person("bob", cross_signed=False)
    await alice.do("invite", room=room, user=bob.user_id)
    await bob.do("join", room=room)
    await world.configure(
        worker, [room], [alice], autonomous_tools={}, encryption={"enabled": True}
    )
    await world.sync(worker, 2)
    for person in (alice, bob):
        await person.do("waitForMember", room=room, user=world.bot["user_id"])
    # A new key from here on, which the agent gets.
    await alice.do("rotate", room=room)
    assert await refusal(world, worker, alice, room, early) == "no_key"
    unverified = await share_file(bob, room, WALRUS)
    assert await refusal(world, worker, alice, room, unverified) in (
        "untrusted",
        "no_key",
    )


async def test_reading_what_someone_missed_in_an_encrypted_room(world, monkeypatch):
    """The agent opens the messages with its own keys. What it can't open is counted."""
    alice = await world.person("alice")
    worker = world.gateway()
    room = await world.room(alice, worker)
    since = await alice.do(
        "send", room=room, content=message("$", body="old")["content"]
    )
    secret = await alice.do(
        "send", room=room, content=message("$", body="the walrus plan")["content"]
    )
    # In the clear here, it could be anyone's.
    response = await world.matrix(alice.token).request(
        "PUT",
        f"/rooms/{quote(room)}/send/m.room.message/clear",
        json={"msgtype": "m.text", "body": "in the clear"},
    )
    response.raise_for_status()
    await world.sync(worker, 2)

    async def answer(agent, prompt):
        return '{"text": "A plan.", "from": [1, 2]}'

    world.answer = answer
    for name, value in {"store": worker.store, "worker": worker}.items():
        monkeypatch.setattr(app.state, name, value, raising=False)
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url="http://test"
    ) as http:

        async def ask(path, body):
            return await http.post(
                f"/v1/workspace/rooms/{quote(room)}/reading/{path}",
                headers={"Authorization": f"Bearer {alice.token}"},
                json=body,
            )

        agent = world.bot["user_id"]
        preview = (await ask("missed", {"agent": agent, "since": since})).json()
        assert (preview["messages"], preview["left_out"]) == (1, 1)
        assert world.prompts == []
        sent = await ask(f"{preview['id']}/send", {"language": "en"})
        [point] = sent.json()["points"]
        assert [source["event_id"] for source in point["sources"]] == [secret]
        assert "the walrus plan" in world.prompts[0]
        assert "clear" not in world.prompts[0]

        # Not for an agent without a device of its own.
        await world.configure(worker, [room], [alice], encryption={"enabled": False})
        refused = await ask("missed", {"agent": agent, "since": since})
        assert refused.status_code == 403
    assert "walrus" not in await world.everything_stored()
    assert await world.from_agent(alice, room) == []
