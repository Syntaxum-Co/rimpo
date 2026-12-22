# Connected services

An administrator can connect a service to chosen rooms and agents, so that people there can ask
an agent about it. GitHub is the only one so far: agents can read from it and, where that is turned
on, ask to [create an issue](#creating-issues). There is no connection until an administrator adds
one.

Every request needs its own approval, as a tool's network calls do: an administrator other than
the person who asked, or the operator, allows exactly that once within 15 minutes. After a read
is approved, the person asks again. See [approving calls](AUTONOMOUS_TOOLS.md#approving-calls).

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
is no screen for it yet; requests that wait for approval do show up in rimpo.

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
start and outcome of each read and issue, with who asked and for which repository. For an issue it
has the text that was approved, and `unknown` as the outcome when GitHub didn't confirm it. It never
has what GitHub answered or any credential. As with other refused access, a read outside the connection is
not recorded there; it shows as a failed step in the agent's history.

## Why not GitHub's MCP server

[GitHub's MCP server](https://github.com/github/github-mcp-server) has a read-only mode, but its
reach is that of the credential it holds, so the Gateway would still have to check
repositories, rooms and approvals for each of its many tools. Six typed reads and one write on the
existing HTTP client are less to review and to run than another service whose tools change with each version.
