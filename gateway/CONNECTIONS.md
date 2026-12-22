# Connected services

An administrator can connect a service to chosen rooms and agents, so that people there can ask
an agent about it. There are two kinds:

- **GitHub**: agents can read from chosen repositories and, where that is turned on, ask to
  [create an issue](#creating-issues).
- **[Tools of an MCP server](#tools-of-an-mcp-server)** that the operator listed, such as an issue
  tracker's.

There is no connection until an administrator adds one.

Every request needs its own approval, as a tool's network calls do: an administrator other than
the person who asked, or the operator, allows exactly that once within 15 minutes. After a read
or a call of a server's tool is approved, the person asks again. See [approving calls](AUTONOMOUS_TOOLS.md#approving-calls).

What an agent reads is sent to the room's AI provider, and its answer is posted in the room.
Everyone there can see it, whether or not they have access to the repository. Only connect
repositories to rooms where that is fine, and tell people in them.

## Setting up GitHub

### With a GitHub App

This is the better option: the Gateway gets tokens that last an hour, limited to the connected
repositories and to reading.

1. Create a GitHub App for the organization or account that owns the repositories. It needs no
   webhook or callback. Give it these repository permissions, all **Read-only**: Actions,
   Checks, Commit statuses, Issues and Pull requests. Metadata comes with them. It doesn't need
   Contents, so agents can't read code.
2. Install it on **Only select repositories**, and note its App ID and the installation ID, the
   number at the end of the installation's address.
3. Generate a private key and save it as `<connection id>.pem` in the directory set by
   `RIMPO_CONNECTION_KEYS_DIR`, readable by UID 65532. Like the provider keys, keep it outside
   the repository and out of unencrypted backups.

The Gateway asks for all six permissions by name, so GitHub gives no token if the App lacks one.

### With a fine-grained token

Create a fine-grained personal access token for selected repositories, with read-only Actions,
Commit statuses, Issues and Pull requests. Save it as `<connection id>.token` in the same
directory and leave `github_app` out of the connection.

The token is as wide as you made it on GitHub, so the Gateway's own checks are all that limits it
to the connected repositories. It lasts until it expires or is revoked. These tokens have no
permission for check runs, so a pull request may come back with `checks` under
`could_not_read`. Classic tokens are refused, because they can't be limited to some repositories or
to reading.

## Managing connections

The API is under `/v1` for the operator and `/v1/workspace` for Matrix administrators. There
is no screen for it yet; requests that wait for approval do show up in rimpo. For servers'
tools there is [more](#allowing-tools).

- `GET /connections` lists them. `credential_ready` says whether the Gateway has a usable
  file; it doesn't contact GitHub.
- `PUT /connections/{id}` creates or replaces one.
- `DELETE /connections/{id}` revokes it.

```json
{
  "id": "product",
  "kind": "github",
  "name": "Product code",
  "repositories": ["acme/api", "acme/web"],
  "rooms": ["!product:example.org"],
  "agents": ["helper"],
  "github_app": { "id": 12345, "installation_id": 67890 },
  "create_issues": false,
  "enabled": true
}
```

Send it as shown for [agents](README.md#registering-agents-through-the-api). The body never holds
a credential, and errors don't repeat it. A connection has up to 20 repositories. With an App they
must share one owner, because an installation covers a single account. The name is shown in the
room when someone asks for a read.

An agent also needs [autonomous tools](AUTONOMOUS_TOOLS.md) enabled, and people still need its
normal permission in that room. A new agent saved under the ID of a deleted one inherits its
connections, so take deleted agents out of them.

### Revoking

Disabling, deleting or changing a connection takes effect at once. Approvals already given or
waiting for it end, also if the same connection is created again. A read that is under way
makes no further request, and what it already got is dropped. Text that an agent has already
used in an answer can't be taken back.

Removing the key file has the same effect, since the Gateway reads it for each request. To end the
access on GitHub's side too, uninstall the App or revoke the token there. A token the Gateway got
earlier can otherwise live on GitHub for up to an hour, although the Gateway no longer uses it.

## What an agent can read

| Operation             | Arguments                                        | Returns                                                       |
| --------------------- | ------------------------------------------------ | ------------------------------------------------------------- |
| `repository_overview` | `repository`                                     | Description, default branch, language, open count, last push  |
| `open_pull_requests`  | `repository`                                     | The 20 most recently updated                                  |
| `pull_request`        | `repository`, `number`                           | Its text, size, latest review per person, checks and statuses |
| `issues`              | `repository`, `state` (default `open`), `labels` | Up to 20 of the 50 most recently updated issues or pulls      |
| `issue`               | `repository`, `number`                           | Its text and state, with the number of comments               |
| `workflow_runs`       | `repository`                                     | The last 20 runs and their results                            |

Nothing else can be asked: the model picks an operation and its arguments, and the Gateway
builds the address with the repository name the administrator wrote. Comments, code, logs and
diffs are not read. `"more": true` means the list goes on, and `"truncated": true` that
something was cut to keep the result within 8 KiB.

- Requests go to `api.github.com` only and don't follow redirects. After a repository is
  renamed, update the connection.
- A read has 15 seconds in total and up to 2 MiB per response.
- When GitHub's request limit is reached, the connection makes no requests until the time GitHub
  gave, at most an hour. Reads are refused before an approval is asked for or used.
- An approval is for one person, room, agent, repository and set of arguments. A read that fails
  has still used it.
- Asking for the approval and running the read each count against the agent's daily limit.
- Reads are not offered over MCP or in [encrypted rooms](ENCRYPTED_ROOMS.md), because
  approvals and the audit log store the arguments in the clear.

## Creating issues

Off until an administrator sets `"create_issues": true` on the connection. It also needs a
credential that can write:

- With a GitHub App, change its Issues permission to **Read and write** and accept the change on
  the installation. For each issue the Gateway asks for a token that can only write issues, in that
  one repository, uses it once and forgets it. Its tokens for reading stay read-only.
- With fine-grained tokens, create a second one with read and write access to Issues and nothing
  else. Save it as `<connection id>.write.token`. The Gateway never uses it to read, nor the first
  one to write.

### What is approved

The agent writes the title, text and up to five labels. The administrator sees the repository and all
of that, word for word and at full length, before the buttons. Nothing is left out:

- Text over 8,000 characters, or a title over 256, is refused rather than cut. Agents with a low
  `max_tokens` can't write long issues.
- Invisible characters are removed before the approval, so the text has nothing that a screen
  doesn't show.
- A text that seems to contain a password, key or token is refused. The approval would show it
  masked while GitHub got it as it is.
- The first line says who asked, by Matrix ID without the `@`.
- `@name` becomes `@ name`, with a visible space, so nobody on GitHub is notified. This also happens
  inside code. References such as `#12` still work, and add a line to that issue's history.

GitHub drops labels without a word when the credential may not set them.

The approval is for exactly that text, for one person, room, agent and repository, and for the
connection as it was. Any change to the connection ends it.

### Once, or not at all

When the request is approved, the Gateway creates the issue by itself and posts the link in the room.
Nobody has to ask again, and no AI model is involved after the approval. The person, the room, the
agent and the approver are checked again right before.

GitHub offers no way to repeat a request safely, so the Gateway writes down that it is about to
try, and tries once:

- If GitHub refuses or can't be reached, the room is told that the issue was not created. It can be
  asked for again, with a new approval.
- If GitHub doesn't confirm it, or the Gateway stops in between, the issue may exist. The room is told
  so, with a link to look, and the Gateway doesn't try again.
- For seven days, the same text is not posted again to the same repository when it exists or may
  exist. A text that differs in any way is another issue, which an administrator would see.

A restart doesn't end these approvals, unlike the others.

### Not after reading something

In a request where an agent read from a connected service, or ran a tool that uses the network, it
can't ask for an issue. The approval does show the exact text, but a person who approves it checks
whether it reads well, not whether each fact was planted by a stranger or comes from a private
repository and is about to appear in a public one. The person can ask for the issue in a new message,
with what they want in it.

## Tools of an MCP server

Services such as issue trackers offer their tools to agents over the Model Context Protocol
(MCP). An agent can call the ones an administrator allowed, one approved call at a time.

### Listing servers

Only the operator decides which servers exist, in the Gateway's environment. An administrator picks
from them; neither the API, a message nor an agent can name an address.

```sh
RIMPO_MCP_SERVERS=tracker=https://mcp.tracker.example/mcp,wiki=https://wiki.corp.example/mcp
RIMPO_MCP_PRIVATE_HOSTS=wiki.corp.example
```

Addresses are `https` with a host name, and a port if needed. The Gateway doesn't start with an
invalid list.

- It connects to exactly that address. It looks the name up itself, checks every address it gets,
  and connects to the one it checked. It refuses redirects, also within the same host.
- Private addresses are refused, unless the host is in `RIMPO_MCP_PRIVATE_HOSTS`. Link-local ones,
  where clouds keep their credentials, are always refused.
- It doesn't use a proxy, even if the environment sets one.
- Only streamable HTTP works: no local programs (stdio) and no older HTTP with SSE.
- The server is offered nothing: no sampling, elicitation or roots. Its resources, prompts and
  instructions are ignored.

### The credential

Save the token as `<server name>.mcp.token` in `RIMPO_CONNECTION_KEYS_DIR`. It belongs to the
server and not to the connection, so an administrator can't have it sent to another one. It goes in
the `Authorization: Bearer` header. Whoever it belongs to is who the service sees, for every person
who asks, so use an account of its own with as little access as possible.

**A server that only lets people sign in through a browser (interactive OAuth) can't be used.** The
Gateway doesn't sign in, refresh tokens or keep one for each person. This changes from one service
to another, and with their plans, so look at the service's own documentation first. As we
understand it, and without having tried any of them:

| Service                  | Address                            | Token                                                                                                                  |
| ------------------------ | ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Linear                   | `https://mcp.linear.app/mcp`       | An API key                                                                                                             |
| Jira and other Atlassian | `https://mcp.atlassian.com/v2/mcp` | A service account's API key, once an organization administrator turns that on. Personal tokens need Basic: unsupported |
| Notion                   | `https://mcp.notion.com/mcp`       | An MCP token from a workspace owner, on some plans. Otherwise only OAuth: unsupported                                  |

### Allowing tools

1. `GET /mcp-servers` lists the servers, and whether each has a usable credential.
2. `GET /mcp-servers/{name}/tools` asks the server for its tools now. Each comes with its full
   definition, the `digest` of it, and a `problem` if it can't be allowed.
3. Read the definitions you want. They are text by whoever runs the server, and agents will read
   them.
4. `PUT /connections/{id}` with the name and digest of each:

```json
{
  "id": "tracker",
  "kind": "mcp",
  "name": "Tracker",
  "server": "tracker",
  "tools": [{ "name": "search_issues", "digest": "9f2c…" }],
  "rooms": ["!product:example.org"],
  "agents": ["helper"],
  "enabled": true
}
```

A connection has up to 20 tools. When it is saved as enabled, the Gateway asks the server again and
refuses if a definition isn't the one with that digest. A definition over 8 KiB, or with invisible
characters, can't be allowed. Turning a connection off never needs the server.

### When a definition changes

The digest covers everything the server says a tool is: its name, title, description, arguments,
result and hints. Icons and private metadata are left out. Before each call, in the same session,
the Gateway asks for the definitions and compares.

If the tool changed or is gone, the call isn't made, and the tool is stopped: agents can't ask for
it, even if the server changes it back. `GET /connections` shows it under `stopped`, with the
reason. To use it again, review it and save the connection. That also ends every approval that
was waiting.

This catches a change in what a server says, not in what it does. A server can behave differently
under the same definition.

### Calls

Every call needs an approval, whatever the server says about the tool. A hint such as
`readOnlyHint` is only a claim by the server and changes nothing. The administrator sees the host and
every argument in full. Arguments over 3,000 characters or that seem to contain a password, key or
token are refused, and invisible characters are removed before the approval.

The Gateway doesn't run the server's schema. It only checks that required arguments are there, and
that there are no unknown ones where the schema forbids them.

A call has 20 seconds and is never repeated. If the server doesn't confirm it, the agent is told that
it may have taken effect, and the audit log has `unknown`. Unlike issues, nothing stops someone from
asking for the same call again: an administrator would have to approve it.

Agents get the text of an answer, up to 8 KiB; longer ones are cut and say so. Pictures, files and
links to resources are left out.

### Descriptions and answers are not trusted

An agent knows only the names of the tools until it asks for a description. After reading one it can
still ask for calls, but nothing else that changes something: the same limits as
[after reading from GitHub](#text-from-github-is-not-trusted).

After an answer from any outside source, it can't ask for a **new** call either, because its arguments
could carry what it just read to a server, or do what the text says. It can still make calls that were
already approved. To act on what an agent found, the person asks in a new message.

## Text from GitHub is not trusted

Anyone who can open an issue can write instructions for an agent in it. The result is labeled as
other people's text, and HTML comments, which GitHub doesn't show, are removed. A model can
still be fooled, so the Gateway also limits what it can do. After a read, for the rest of that
request, the agent and any agents above it in a delegation can't create, change or publish
tools, save or delete notes, delegate, ask for an issue, or run a tool that uses the network, even an approved
one. They can run tools without network access, ask for another read, which needs its own
approval, and answer. Buttons are removed from that answer, because a tap would start a new
request without these limits. The answer itself can still be wrong or misleading.

## Records

The audit log has every change to a connection, each request for approval and decision, and the
start and outcome of each read, issue and call, with who asked. It has what was approved, such as an
issue's text or a call's arguments, and `unknown` as the outcome when the service didn't confirm it.
It never has what a service answered or any credential. As with other refused access, a read outside the connection is
not recorded there; it shows as a failed step in the agent's history.

## Why not GitHub's MCP server

[GitHub's MCP server](https://github.com/github/github-mcp-server) has a read-only mode, but its
reach is that of the credential it holds, so the Gateway would still have to check
repositories, rooms and approvals for each of its many tools. Six typed reads and one write on the
existing HTTP client are less to review and to run than another service whose tools change with each version.
