# Connected services

An administrator can connect a service to chosen rooms and agents, so that people there can ask
an agent about it. GitHub is the only one so far, and only for reading. There is no connection
until an administrator adds one.

Every read needs its own approval, as a tool's network calls do: an administrator other than the
person who asked, or the operator, allows that exact read once within 15 minutes. The person
then asks again. See [approving calls](AUTONOMOUS_TOOLS.md#approving-calls).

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
is no screen for it yet; reads that wait for approval do show up in rimpo.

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

## Text from GitHub is not trusted

Anyone who can open an issue can write instructions for an agent in it. The result is labeled as
other people's text, and HTML comments, which GitHub doesn't show, are removed. A model can
still be fooled, so the Gateway also limits what it can do. After a read, for the rest of that
request, the agent and any agents above it in a delegation can't create, change or publish
tools, save or delete notes, delegate, or run a tool that uses the network, even an approved
one. They can run tools without network access, ask for another read, which needs its own
approval, and answer. Buttons are removed from that answer, because a tap would start a new
request without these limits. The answer itself can still be wrong or misleading.

## Records

The audit log has every change to a connection, each request for approval and decision, and the
start and outcome of each read, with who asked and for which repository. It never has what GitHub
answered or any credential. As with other refused access, a read outside the connection is
not recorded there; it shows as a failed step in the agent's history.

## Why not GitHub's MCP server

[GitHub's MCP server](https://github.com/github/github-mcp-server) has a read-only mode, but its
reach is that of the credential it holds, so the Gateway would still have to check
repositories, rooms and approvals for each of its many tools. Six typed reads on the existing HTTP
client are less to review and to run than another service whose tools change with each version.
