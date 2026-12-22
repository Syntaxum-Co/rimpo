# Autonomous Python tools

Rimpo can discover, create, test, execute, revise and share small Python tools. The
Gateway enables the feature by default for registered agents. Set
`"autonomous_tools": false` in an agent's configuration to keep the original
single-turn provider call. The Web Agent Manager preserves settings configured
through the API.

```python
from rimpo_gateway.autonomous_tools import AutonomousTools
from rimpo_gateway.models import Agent

agent = Agent(
    id="analyst",
    name="Analyst",
    matrix_user_id="@analyst:example.org",
    system_prompt="Help with calculations and data transformations.",
    provider="deepseek",
    model="deepseek-chat",
    autonomous_tools=AutonomousTools(
        enabled=True,
        auto_create=True,
        auto_improve=True,
        auto_reuse=True,
        sharing="workspace_approved",
        sandbox="monty",
    ),
)
```

Configure the account, room and sender grants before enabling the Gateway agent.
For a direct DeepSeek call the model is `deepseek-chat`. For OpenRouter use
`provider="openrouter"` and its catalog ID `deepseek/deepseek-chat`. The room's
provider flag covers the original request and any tool results or contracts
sent back to that provider during the run.

## Run the standalone example

From `gateway/` on Linux with Python 3.12 or later:

```sh
python -m pip install -r requirements-sdk.txt
PYTHONPATH=. python examples/shared_tool.py
```

Two scripted agents use a temporary SQLite registry and the real Monty
sandbox. The first searches, creates and requests team publication of a
conversion tool. The operator approves the request. The second agent opens the
registry independently, discovers the approved version and computes
`25 °C = 77.0 °F`. The script needs no provider keys, Matrix account or Gateway
services.

The reusable Python API is `rimpo_gateway.autonomous_tools.AutonomousToolEngine`.
It accepts a `Registry` and a `Sandbox`, and its methods take a trusted
`Principal`. The caller authenticates principals and approvers. The companion
`run_with_tools` loop accepts a model callback and authorization, reservation
and usage callbacks. The Gateway adapts its existing provider interfaces to
this contract. Its JSON envelope works through ordinary text completions on
OpenRouter, OpenAI, Anthropic, Qwen and DeepSeek.

## Discovery, execution and revisions

The loop advertises `search_tools`, `list_tools`, `describe_tool`, `create_tool`,
`test_tool`, `execute_tool`, `update_tool` and `publish_tool`, subject to the
agent configuration. It asks the model to search first and passes up to eight
identifiers and descriptions per query. Pass the last ID as `after` to read
the next page. The loop loads the contract on request.
Creation reuses a visible exact-name match and an atomic registry key prevents
concurrent duplicate names within the same owner scope. Models compose tools
by passing the result of one call as arguments to another.

A draft supplies a Python snippet and example inputs with expected outputs.
The snippet reads a dictionary called `arguments` and returns the value of its
trailing expression. The engine infers JSON Schemas from the examples and
validates both input and output. An update preserves the original contract and
runs the earlier regression examples along with its new examples. The active
version changes only after successful validation and an atomic registry write.
An update leaves any already approved shared version pinned. If execution
fails, the model sees a redacted error and can inspect the source of its own
tool, propose a revision and add a regression case. The registry retains up
to 24 validated versions with at most 32 distinct regression cases and counts successes and failures by version.

## Access and approvals

A Gateway deployment and its registry database form a workspace boundary. Set
`RIMPO_TOOL_WORKSPACE` to a stable ID for direct deployments, and provision separate
Gateway databases and admin credentials per organization. In the Gateway a team
is a Matrix room. The request's authenticated Matrix sender forms a user
boundary. An administrator can grant additional users access to shared tools
by including their full Matrix IDs in `allowed_users` during review. Each user
still needs the calling agent's normal sender and room authorization.

| Scope     | Who can execute                                                           |
| --------- | ------------------------------------------------------------------------- |
| Private   | The creator agent for the same sender and room.                           |
| Team      | Agents authorized for an approved sender in the creator's room.           |
| Workspace | Agents authorized for an approved sender in a room in the same workspace. |

Set `sharing` to `private`, `team_approved` or `workspace_approved` to control
which scopes the agent can request. Shared publication requires an
administrator. Use the existing operator API under `/v1` or the Matrix
workspace administrator API under `/v1/workspace`:

- `GET /tools/{id}` for the pending request, exact source, regression examples,
  version history and metrics.
- `POST /tools/{id}/approve` with `{"version": 1, "scope": "team"}` to approve
  the specific pending version and scope. Optional `allowed_users` grants access
  to other authorized senders.
- `POST /tools/{id}/rollback` with `{"version": 1}` to restore the private
  active version and revoke the current shared publication and pending request.
  The agent can submit a new publication request afterward.

Keep examples synthetic and review the code, description and fixtures before
publication. The execution history stores action, tool ID and success status.
Publication and rollback are recorded in the [audit log](#audit-log).

## Delegation

An agent can hand a task to another registered agent and use its answer. List the
agents it may call in `"delegates": ["writer"]`; the list is empty by default.
Delegation goes through the tool loop, so the calling agent needs autonomous tools
enabled.

The other agent runs inside the same request, for the same person, room and
provider. It must be enabled and allow that person in that room, and use the
provider the person confirmed. Its account must be in the room. All of this is
rechecked on every turn at every level, so losing access anywhere stops the
agents below it.

- A chain has at most three agents, counting the one that was asked, and no agent
  appears in it twice.
- The whole chain shares one budget of eight model turns, 24,000 reported tokens
  and 75 seconds. A caller keeps one turn and 10 seconds to use the answer.
- Each turn also counts against the daily limit of the agent that takes it.

Every delegated run has its own entry in the execution history of its agent, with
`parent_id`, `root_id`, `depth` and `expires_at`. Only the agent that was asked
posts in the room. Tasks and answers are not stored, and an answer reaches the
calling agent as untrusted data, up to 4,000 characters. The Gateway does not post
delegation events to the room.

## Room memory

With `"room_memory": true` an agent can keep notes about a room and gets them back
with every request there. It is off by default and also needs autonomous tools.
Notes belong to one agent in one room: up to 20 notes of 500 characters, and the
oldest goes when a new one doesn't fit. If a request is too long to include them
all, the oldest are left out of that request.

Everyone allowed to call the agent in that room shares its notes, and one person's
request can influence later answers to others. The notes are sent to the
provider with each request, and likely secrets are masked before they are stored.
Administrators can read them with `GET /agents/{id}/rooms/{room_id}/memory`,
including whose request led to each note, and erase them with `DELETE`. Deleting
the agent erases them too. Tell people in the room before turning this on.

In [encrypted rooms](ENCRYPTED_ROOMS.md) notes are neither read nor written, and agents can
use existing tools but not create, change or publish them: all of these are stored in the
clear. Approved tools can't be called over MCP there either.

## Sandbox and library choices

- **Pydantic Monty 1.7.0** is MIT-licensed and requires Python 3.11 or newer.
  It pins matching client and native runtime packages. Rimpo uses it on Linux
  with Python 3.12. Monty implements a subset of Python and its standard
  library. Rimpo exposes JSON data with zero host callbacks, mounts or external
  modules. The subprocess receives an empty environment and inherits CPU and
  address-space limits. Monty also enforces its own allocation, recursion and
  CPU limits, and Rimpo bounds wall time and serialized output. Unavailable
  runtimes and limit violations fail closed. [Monty](https://github.com/pydantic/monty), [package metadata](https://pypi.org/project/pydantic-monty/1.7.0/)
- **Agent Skills 1.6.0** is BSD-3-Clause and requires Python 3.10 or newer. Its
  reusable skill format and Pydantic AI toolsets depend on Pydantic AI Slim,
  Pydantic Graph, MCP, PyYAML and Code Sandboxes. Rimpo uses its own
  `Registry` contract for discovery and storage. It needs authenticated
  tenant-scoped records with immutable executable versions and approvals.
  The contract leaves room for a future adapter that imports reviewed skills.
  [Agent Skills](https://github.com/datalayer/agent-skills), [package metadata](https://pypi.org/project/agent-skills/1.6.0/)

Tool runs execute pure transformations. The sandbox has no connection to
credentials, the filesystem or remote services, except for the reads below. A
version that declares dependencies is refused everywhere.

## Reading from the network

A tool can read JSON over HTTPS from hosts the operator lists. The list is empty by
default, and with it empty no tool reaches the network:

```sh
RIMPO_TOOL_HOSTS=api.example.org,data.example.org
```

Names are exact: no wildcards, addresses or ports. Listing a host trusts what it
answers and where its name resolves, so don't list one that points into your own
network. The Gateway does not check the resolved address.

A tool that needs this declares its hosts in `permissions` and calls `fetch_json`:

```json
{
  "name": "weather",
  "description": "Temperature in a city",
  "source": "fetch_json(\"https://api.example.org/v1?city=\" + arguments[\"city\"])[\"celsius\"]",
  "permissions": ["https://api.example.org"],
  "cases": [
    {
      "arguments": { "city": "Recife" },
      "expected": 28,
      "responses": { "https://api.example.org/v1?city=Recife": { "celsius": 28 } }
    }
  ]
}
```

Creating, testing and revising it use the recorded `responses` and never the network.
A real run needs all of this:

- The operator still lists the host.
- An administrator approved that version for sharing. A private revision doesn't run,
  even for its author. Review the source: it decides what is sent to the host.
- An administrator approved that exact call, by the rules in
  [approving calls](#approving-calls). This holds for calls from the room and over MCP,
  and `"approval": "none"` doesn't waive it.
- The room is unencrypted.

The Gateway process makes the request, and checks the address each time: a `GET` to a
listed and declared host on the default port, with no credentials or cookies. It doesn't
follow redirects. A run reads up to four addresses of up to 64 KiB each, with 5 seconds
per network operation and 15 seconds in total. Anything else than a JSON answer with
status 200 ends the run.

In a room, the agent says that the call waits for an administrator. Once it is approved,
the person asks again within the 15 minutes. The agent is then told which of that
person's calls are approved, so it can repeat the same one.

## Approved tools over MCP

External MCP clients can list and call an agent's approved tools. It is off for
every agent until an administrator adds `"mcp": {"enabled": true}` to the
agent's configuration. The endpoint is specific to one agent and one room:

```text
POST /v1/workspace/agents/{agent_id}/rooms/{room_id}/mcp
Authorization: Bearer <Matrix access token of the calling user>
```

It speaks Streamable HTTP without sessions or a GET stream. Percent-encode the
room ID. Behind the web proxy the path starts with `/rimpo-gateway`. A request
with an `Origin` header must name one of `RIMPO_GATEWAY_ALLOWED_ORIGINS`.

Every request is authorized from scratch: the homeserver confirms the session,
then the Gateway applies the checks it makes for a request sent in the room
(agent enabled, room and sender policy, both room memberships, unencrypted
room, caller is not an agent account). A refusal doesn't say which check failed.

Only versions an administrator approved are listed or callable, under the scope
and `allowed_users` of that approval. The author gets the approved version too,
never a private revision. The tool name carries the version and the start of the
tool ID, as in `double-v1-3f0c9a5e7b21d480`, so approving another version or
rolling back retires the old name. Clients should list tools again after a
`tool unavailable` error.

Each run counts against the agent's `daily_request_limit`, shared with requests
from the room. Listing and calls with invalid arguments are not counted. At most
two runs execute at a time per Gateway process.

### Approving calls

By default every call needs an administrator. The first attempt records a
request and returns an error with its ID. After approval the client repeats the
same call and it runs once. Set `"approval": "none"` next to `"enabled"` to let
the policy checks alone decide.

The agent also posts the request in the room, as an `m.notice` with
`com.rimpo.agent.approval`, and edits it when it is answered. It names the tool and who
asked, not the arguments. In Rimpo, administrators can answer it there. The request
stands even if the notice could not be sent.

- `GET /approvals` lists the requests waiting for a decision.
- `POST /approvals/{id}/decision` with `{"decision": "approve"}` or `"deny"`.

Both exist under `/v1` for the operator and `/v1/workspace` for Matrix
administrators. An approval covers one combination of agent, room, requester,
tool version and arguments; any difference needs its own request. It expires 15
minutes after the request, whether or not it was approved, and a denial holds
for that same time. The Gateway checks the approver's session and administrator
permission when they decide, and discards the approval if they are no longer an
administrator when it is used. Room, sender and tool checks are repeated then too.

Administrators can't approve their own calls with a Matrix session, because the
MCP client making the call holds that session. Another administrator or the
operator token has to do it. In a deployment with a single administrator, that
means the operator token.

Asking for an approval counts against the daily limit, and so does the run. A
run that fails has still used its approval. Restarting the Gateway invalidates
approvals that were not used yet, except those to
[create an issue](CONNECTIONS.md#creating-issues), which the Gateway carries out by itself.

Arguments are stored with likely secrets masked, judging by field name and by
known token formats. The approver sees the masked version. The approval is tied
to the original arguments by a keyed digest. Masking is a best effort, so don't
rely on it for data that must never be stored.

### Audit log

`GET /audit` returns the newest entries; pass the last `id` as `before` for the
next page and `limit` for up to 200 entries. It records agent changes, tool
publication and rollback, approval requests and decisions, and the start and
outcome of each run over MCP or with network access, with who asked for it. Changes to
[connected services](CONNECTIONS.md) and what is read from or created in them are there too. A run whose start cannot be
recorded does not happen. The Gateway never edits or removes entries, and never
expires them; retention is up to the operator. Refused access goes to the service
log only, so that people without permission can't fill the database. Costs of
provider calls stay in each agent's execution history.

### Credentials and dependency

A Matrix access token gives full access to its account, not just to these
tools. Create a separate Matrix session for an MCP client you trust, and log
that session out to revoke it.

The Gateway uses the official [MCP Python SDK](https://github.com/modelcontextprotocol/python-sdk)
2.4.0 (MIT). It tracks the protocol's revisions and handles version negotiation,
body limits and errors. It brings `httpx2`, `sse-starlette`, PyJWT with
`cryptography`, `python-multipart` and the OpenTelemetry API, which does nothing
without a configured exporter. The standalone SDK does not need it.

The Gateway permits up to eight model turns and two repair attempts per run.
Additional model turns consume the existing Redis daily quota. The loop
records provider-reported usage, stops scheduling tools at 24,000 reported
tokens and caps elapsed time at 75 seconds. Each model request also retains the
agent's output-token cap. Tool snippets have a three-second subprocess deadline,
and their JSON arguments and results are capped at 8 KiB in the engine.
