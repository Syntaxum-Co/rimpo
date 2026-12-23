# rimpo Agent Gateway

The Gateway gives each agent its own existing Matrix account. Its admin API is separate from the PWA and listens on loopback in the Compose setup. The homeserver is not part of this project. The worker runs next to the API in a single Uvicorn process and doesn't need any Matrix client to be open.

## Deployment

1. On your homeserver, create a dedicated Matrix account and session for each agent. Save the session token as `<id>.token` in the directory set by `RIMPO_MATRIX_TOKEN_DIR`. Provision that directory outside the repository, ideally from a secrets manager or in memory. The files must be readable by the container's UID 65532. Keep using the same Matrix session for as long as its sync cursor is in use.
2. Point `RIMPO_GATEWAY_ADMIN_FILE` at a file containing an admin token, for example one generated with `openssl rand -hex 32`. Provide provider keys as deployment secrets, as described in the table below. Keep these files out of Git and out of unencrypted config backups.
3. Set `MATRIX_HOMESERVER` to the HTTPS Client-Server URL and run `docker compose -f compose.agents.yaml up --build -d`. MongoDB and Redis stay on the internal network: they have no password, so never publish their ports or attach them to another network. Run a single Gateway per set of agents and keep its volumes. On Dokploy, keep the admin port private and provide the same paths and mounts.
4. Have each agent account join the rooms it is allowed in. Let people in those rooms know that the flagged command sends the selected text, the agent's instructions and any tool results used in the run to the provider authorized for that room. Only configure users and rooms that agreed to it. The Gateway never accepts invites on its own.

## AI providers

Pick an **AI provider** and enter a **Model ID** from that provider's catalog. Both are set per agent. With Compose, point `RIMPO_PROVIDER_KEYS_DIR` at the host's secrets directory and only put in the key files for providers you actually use.

| Provider             | ID           | File in the directory | Secret file variable when running directly |
| -------------------- | ------------ | --------------------- | ------------------------------------------ |
| OpenRouter           | `openrouter` | `openrouter.token`    | `OPENROUTER_API_KEY_FILE`                  |
| OpenAI               | `openai`     | `openai.token`        | `OPENAI_API_KEY_FILE`                      |
| Anthropic            | `anthropic`  | `anthropic.token`     | `ANTHROPIC_API_KEY_FILE`                   |
| Qwen / Alibaba Cloud | `qwen`       | `qwen.token`          | `QWEN_API_KEY_FILE`                        |
| DeepSeek             | `deepseek`   | `deepseek.token`      | `DEEPSEEK_API_KEY_FILE`                    |

Key files must be readable by the Gateway's UID, and the keys never leave the server. For Qwen, set `RIMPO_QWEN_REGION` to `international` (the default), `us` or `china`, matching the region of your DashScope key. The OpenAI, Qwen and DeepSeek adapters use Chat Completions; the Anthropic adapter uses Messages. For OpenAI reasoning models in the GPT-5, o1, o3 and o4 families, the Gateway leaves temperature at the provider's default.

If you're coming from a Compose file that used `RIMPO_OPENROUTER_KEY_FILE`, put the same key in the new directory as `openrouter.token`. Direct runs still accept `OPENROUTER_API_KEY_FILE`, and older `share_with_openrouter: true` grants still work for OpenRouter.

Each room's `share_with_provider` policy has to match the agent's provider, and every request carries the destination flag: `--openai`, `--anthropic`, `--qwen`, `--deepseek` and so on. If you switch an agent to another provider, authorize its rooms again. Requests already in the queue stay tied to the provider confirmed when they were sent. History records cost when the provider reports it; the direct adapters record token counts without guessing a dollar amount.

## Registering agents through the API

The API expects `Authorization: Bearer` with the admin secret. `GET /health` only reports whether dependencies are ready. Register an agent with `PUT /v1/agents/notes` and a body like this:

```json
{
  "id": "notes",
  "matrix_user_id": "@notes:example.org",
  "name": "Notes",
  "description": "Tidies up loose notes.",
  "system_prompt": "Help organize the text you are given.",
  "provider": "openrouter",
  "model": "openai/gpt-4.1-mini",
  "temperature": 0.3,
  "max_tokens": 512,
  "daily_request_limit": 20,
  "enabled": true,
  "rooms": {
    "!notes:example.org": {
      "share_with_provider": "openrouter",
      "allowed_senders": ["@alice:example.org"]
    }
  }
}
```

To send `agent.json` from the host without putting the token on the command line, feed the header through stdin:

```sh
printf 'header = "Authorization: Bearer %s"\n' "$(cat "$RIMPO_GATEWAY_ADMIN_FILE")" |
  curl --fail-with-body --silent --show-error --config - \
    --request PUT --json @agent.json http://127.0.0.1:8010/v1/agents/notes
```

`GET /v1/agents` lists configurations, `GET /v1/agents/notes/executions` returns the last 50 runs, and `DELETE /v1/agents/notes` removes the configuration, its sync position and its room notes. Requests still queued for it are then denied, and its execution history stays. New saves can't use the IDs `manage` and `new`, because the app uses them in links. An agent already stored under one of them still lists and can be deleted. Once the agent has done its first sync, send `!agent notes --openrouter Organize these notes` in the room. You can also start the message with `--openrouter` and mention the agent account with the client's mention picker. The flag is what marks the message as leaving for an external provider, so it's required either way.

## Autonomous tools

Agents can build and reuse sandboxed Python tools. Set `"autonomous_tools": false`
to use the single-turn provider path. See the [autonomous tools guide](AUTONOMOUS_TOOLS.md)
for the standalone SDK example, sharing scopes and approval API, and for
[reading from the network](AUTONOMOUS_TOOLS.md#reading-from-the-network),
[calling approved tools from MCP clients](AUTONOMOUS_TOOLS.md#approved-tools-over-mcp),
[delegation](AUTONOMOUS_TOOLS.md#delegation) and [room memory](AUTONOMOUS_TOOLS.md#room-memory).

## Answers with data

An agent with autonomous tools on can finish with a `present` action instead of plain text: a text
of up to 1000 characters, up to 4 tables, groups of figures or charts, and where the data comes
from. The Gateway checks it against the limits of
[rimpo's own catalog](../docs/agents-outside-gateway.md#tables-figures-and-charts-rimpos-own-catalog)
and posts it in `com.rimpo.agent.ui`, next to a `body` with the same data for other clients. rimpo
still shows the provider and model from the report event, and the `body` still names them.

- The model is offered the action only when the request came from a client that says it draws
  surfaces. If it answers that way regardless, or as a delegate of another agent, only the text is
  used. Agents with `"autonomous_tools": false` always answer in text.
- An invalid answer goes back to the model with the field and the reason, at most twice. Then it is
  asked for plain text. Each attempt is a model turn and counts toward the daily limit. The reasons
  are never logged.
- A call that was cut off or isn't valid JSON goes back the same way and is never posted. That is
  usually `max_tokens`: the default of 512 fits a short table. Raise it for agents that answer with
  longer ones.
- The surface is at most 32 KB, and 40 KB with its text, so the event fits Matrix's limit of
  65,536 bytes once encrypted.

An answer can offer up to 3 buttons, each with a label (40 characters) and the prompt it stands for
(200). A tap arrives as a `com.rimpo.agent.action` event and is a new request:

- It passes the same checks as a message: sender policy, provider, both memberships, daily limit,
  deduplication and, in an encrypted room, the sender's device. A tap in the clear in an encrypted
  room is ignored.
- The prompt comes only from the answer. The history says which agent published which event in which
  room; the Gateway fetches that event from the homeserver, opens it with the agent's own device in
  an encrypted room, and looks the button up in it. Nothing the tap says about the prompt is read,
  and prompts of buttons are not stored in MongoDB, apart from the queue of rooms without encryption.
- Buttons stop working when the answer is deleted or the agent changes provider.
- The same button runs once in 90 seconds, whoever taps it.
- The new answer replies to the tapped one, in its thread if it has one. The model gets the
  button's prompt alone, without the earlier answer.

## Questions about files

Reply to a CSV or XLSX file and mention an agent with autonomous tools to ask about it. The Gateway
does the arithmetic, sends the provider the columns, a few rows and the results, and can post a
result as a file. See [Questions about CSV and Excel files](FILES.md).

## Connected services

An administrator can connect a service to chosen rooms and agents. Agents can then read from the
connected GitHub repositories and, where it is turned on, create issues there. They can also use
tools of the MCP servers you list, which stop when a tool's definition changes. The credentials stay
on the server, and each read, issue and call needs an approval of its own. See [Connected services](CONNECTIONS.md).

## Events from outside services

An administrator can give a service a webhook for one room. Its signed events show as cards or
start an agent. See [Webhooks](WEBHOOKS.md).

An agent can also run on chosen days at a set time, or ask a room for its standup and summarize the
answers. See [Schedules](SCHEDULES.md).

## Encrypted rooms

With `"encryption": {"enabled": true}` an agent keeps its own Matrix device and also serves
rooms with end-to-end encryption. It is off by default and needs a key file and a volume for
the keys. See [Encrypted rooms](ENCRYPTED_ROOMS.md).

## Optional static directory

If `config.json` has no `agentManager`, the public `agents` option can still show **Ask an agent** in a room. Use the same Matrix account and allowed rooms as in the Gateway. The file only exposes the name, account and room IDs; the Gateway still makes the final call on who may send.

```json
{
  "agents": [
    {
      "matrixUserId": "@notes:example.org",
      "name": "Notes",
      "roomIds": ["!notes:example.org"],
      "provider": "openrouter"
    }
  ]
}
```

The action is hidden when the agent account isn't in the room or the room is encrypted. The dialog tells the user that the text will be posted in the room and may be sent to the selected provider. For replies, the client recognizes version 1 reports sent by an account configured for that room. The regular Matrix message stays visible as well.

## Web Agent Manager

To turn on **Settings → Agents**, set `RIMPO_MATRIX_ADMINS` to a comma-separated list of full Matrix IDs that may manage agents. The Gateway checks the session on every request against the configured homeserver's `whoami` endpoint. In `config.json`, use exactly the same Client-Server URL as the one used at login and in `MATRIX_HOMESERVER`.

```json
{
  "agentManager": {
    "homeserverUrl": "https://matrix.example.com"
  }
}
```

Add the same-origin proxy to the Web deployment. With Docker Compose, enable all three files together:

```sh
docker compose -f compose.yaml -f compose.agents.yaml -f compose.workspace.yaml up --build -d
```

Serve the client over HTTPS. The proxy only forwards the `/rimpo-gateway/v1/workspace/` namespace. On Dokploy or any other proxy, forward that namespace to `/v1/workspace/` on the Gateway, keep the `Authorization` header and turn off response caching. The UI uses the current Matrix session; the CLI admin token, provider keys and agent account tokens all stay on the server.

From the UI you can create, edit, enable and disable agents and look at recent runs. To bring an agent online, provision its account and token file as described above. With `agentManager` set, the room button uses the Gateway's authenticated directory. The client refreshes it when a room opens, when the window regains focus and every 30 seconds, and changes made in the Agent Manager show up right away in the same window. The static `agents` option is still there for deployments without the proxy. The phone UI has the same Agent Manager; in the native apps the homeserver has to announce the Gateway, as [Native apps](#native-apps) explains.

The dynamic directory checks the Matrix session, the current membership of both the user and the agent account in the room, the sender policy and the encryption state. It only returns the name and Matrix ID, plus `"e2ee": true` for an agent that is ready to serve encrypted rooms. If an account isn't listed, its reports still show up through the regular Matrix fallback messages. Gateway authorization is checked again when the run actually executes.

## Native apps

The Android and desktop apps call the workspace API from a WebView, so the browser enforces CORS. Set `RIMPO_GATEWAY_ALLOWED_ORIGINS` on the Gateway to a comma-separated list of exact origins. The default is `https://tauri.localhost,tauri://localhost`, which covers the Tauri apps on Android and desktop. A `*` is rejected at startup.

Only `/v1/workspace/` gets CORS headers, for those origins only, and credentials are never allowed because the session travels in the `Authorization` header. The CLI admin routes under `/v1/agents` never send CORS headers.

In production the apps reach the Gateway through the web host's proxy. The published installers work with any homeserver, so the homeserver announces where its Gateway is. Add this to its `/.well-known/matrix/client`:

```json
{
  "m.homeserver": { "base_url": "https://matrix.example.com" },
  "com.rimpo.gateway": { "base_url": "https://chat.example.com/rimpo-gateway" }
}
```

The file is served on the domain of the users' Matrix IDs, with `Access-Control-Allow-Origin: *`. The apps send the person's Matrix access token to that address, so they only accept `https`, and only when `m.homeserver` is the server the person is signed in to. A build of your own can set `agentManager.gatewayUrl` in `config.json` instead, and that comes first. The bundled nginx config (`deploy/workspace-gateway.nginx.conf`) already passes `OPTIONS` and the `Origin` header through to the Gateway, so no proxy change is needed.

## Upgrading older deployments

To reuse existing volumes, run Compose with the same project name as the previous deploy, for example `docker compose -p syntaxum -f compose.agents.yaml up --build -d`. Rename the secret path variables to the `RIMPO_*` names above. Keep `RIMPO_MONGODB_URI=mongodb://mongo:27017/syntaxum?w=majority&journal=true` and `RIMPO_REDIS_PREFIX=syntaxum` for as long as you're using the old database and counters. Stop the old Gateway before starting the new one.

New reports use `com.rimpo.agent.report`; fallback messages from older reports remain in room history. The native app has a new identifier, so on systems that isolate data by app identifier it installs as a separate app. Expect to sign in again and restore your device keys if needed.

## Behavior and limits

The Gateway reads messages and [taps on its own buttons](#answers-with-data). It ignores the first sync's backlog, edited messages, replies from registered agents and, unless the agent has [encryption enabled](ENCRYPTED_ROOMS.md), encrypted rooms. Before calling a provider it confirms the agent account, both room memberships and the send policy. An operator can disable an agent with the same PUT. A provider call that's already in flight may finish after the agent is disabled, so the check runs again before anything is posted.

Replies go out as `m.notice`, always with a text `body`, with a note naming the provider, and a version 1 `com.rimpo.agent.report` event references that fallback. The user's text sits in the MongoDB queue until it's consumed or the worker expires it, and never appears in the admin history. A request from an encrypted room is queued encrypted. Jobs that were running when the process stopped stay in `processing` for manual reconciliation, since the provider may already have charged for them. If the homeserver fails briefly while the answer is being posted, the Gateway tries up to three times with the same transaction ID and checks access again each time; it never calls the provider again. Deduplication survives a redelivered sync. The daily limit counts calls, and history records cost in USD when the provider reports it.

## Tests

In `gateway/`, install `requirements-dev.txt` into a virtualenv and run `python -m pytest`. For the test against real infrastructure, set `GATEWAY_TEST_MATRIX`, `GATEWAY_TEST_MONGODB_URI`, `GATEWAY_TEST_REDIS_URL` and `GATEWAY_TEST_PASSWORD`. Use a MongoDB URI without a database name, throwaway services, and Matrix accounts `alice` and `bob` with that password. The test creates its own rooms and a dedicated MongoDB database. Only in that test, the HTTP call to OpenRouter goes through a fake transport. The MCP integration test starts the Gateway on a local port and connects with the official MCP client. The remaining orchestration tests need only MongoDB and Redis and use a fake homeserver.

The tests for encrypted rooms use a real homeserver and matrix-js-sdk clients. They need Node.js 24, `crypto/install.sh`, and two more variables: `GATEWAY_TEST_MATRIX_SDK`, the path of an installed `matrix-js-sdk` such as `../node_modules/matrix-js-sdk`, and `GATEWAY_TEST_REGISTRATION_SECRET`, Synapse's `registration_shared_secret`. Without them they are skipped.
