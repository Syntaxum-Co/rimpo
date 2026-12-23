# GitHub, GitLab and Figma notices with Hookshot

[matrix-hookshot](https://github.com/matrix-org/matrix-hookshot) (Apache-2.0) is a bridge that
posts what happens on GitHub, GitLab, Figma and other services to Matrix rooms. rimpo does not
include it and needs no token for any of these services: Hookshot runs as a service of its own
beside the homeserver, and its messages are plain Matrix notices. When an administrator of the
room trusts Hookshot's account, rimpo draws the ones that carry structured data as cards.

Everything here refers to **Hookshot 7.7.0** (17 December 2026), a
security release: don't run an older one. See [what was run and what was only
read](#what-was-run-and-what-was-only-read) before you rely on a step.

For a plain notice from any other tool, see [plain notices](webhook-notices-hookshot.md).

## Two ways in, and what each gives

Hookshot has a connection for each service, and a generic webhook that accepts any JSON.

|                            | GitHub or GitLab connection                           | Generic webhook                                              |
| -------------------------- | ----------------------------------------------------- | ------------------------------------------------------------ |
| Setup                      | A GitHub App, or a GitLab token                       | One address to paste in the repository's webhook settings    |
| Commands from the room     | Yes (create, close, comment)                          | No                                                           |
| GitHub issue, pull request | Text, with a small card under it (kind, number, link) | Full card: state, author, labels, branch, size               |
| GitHub push                | Card                                                  | Card                                                         |
| GitHub build, release      | Text only                                             | Card                                                         |
| GitLab                     | Text only; no pipelines at all                        | Card for merge requests, issues, pipelines, releases, pushes |
| Figma comment              | Text only                                             | Card                                                         |
| Checks who sent it         | Yes, with the shared secret                           | No: whoever knows the address can post                       |

**For cards, use the generic webhook.** Use the connection when you want commands from the room.
Both can be in one room, but choose different events for each or everything arrives twice.

## What it needs

- Administration of the homeserver, to register an application service.
- Node 24 and Rust to build it, or the image `ghcr.io/matrix-org/matrix-hookshot:7.7.0`.
- A public HTTPS address that reaches its webhooks listener (port 9000 by default). Publish only
  that listener. The application service port (9993) is for the homeserver alone.
- Redis, only for encrypted rooms.

## Install

1. Make the key that encrypts the tokens it stores:

   ```bash
   openssl genpkey -out passkey.pem -outform PEM -algorithm RSA -pkeyopt rsa_keygen_bits:4096
   ```

2. Copy `registration.sample.yml` to `registration.yml`. Replace both tokens with different
   random values (`openssl rand -hex 32`) and `foobar` with your server's name.

3. Write `config.yml`:

   ```yaml
   bridge:
     domain: example.org
     url: http://localhost:8008
     port: 9993
     bindAddress: 127.0.0.1 # 0.0.0.0 in Docker
   passFile: ./passkey.pem # /data/passkey.pem in Docker
   logging:
     level: info
   listeners:
     - port: 9000
       bindAddress: 127.0.0.1 # 0.0.0.0 in Docker
       resources: [webhooks]
   permissions:
     - actor: '@you:example.org'
       services:
         - service: '*'
           level: admin
   generic:
     enabled: true
     urlPrefix: https://hookshot.example.org/webhook/
     allowJsTransformationFunctions: true
     waitForComplete: true
   ```

4. Register it with the homeserver (below), then start it with `NODE_ENV=production pnpm start`
   or the image, with the folder mounted at `/data`.

Keep `registration.yml`, `config.yml` and the keys readable by the service only, and out of Git.

### Permissions

Without `permissions`, **everyone on your server** can use everything. The levels add up:
`commands`, `login` (the least needed to invite the bridge), `notifications`, `manageConnections`
(to connect a room) and `admin`. An actor is an address, a server, a room or `"*"`.

`allowJsTransformationFunctions` lets whoever may manage a room's connections run short scripts
inside Hookshot. They run in a sandbox (QuickJS) with a time limit of 500 ms, but Hookshot's own
documentation calls the option unsafe where you don't trust those people. Name them one by one.

### Synapse

```yaml
app_service_config_files:
  - /etc/matrix-synapse/hookshot-registration.yml
```

Restart Synapse. For encrypted rooms see [Encryption](#encrypted-rooms).

### Tuwunel

Send `!admin appservices register` in the admin room with the registration in a code block under
it; no restart is needed. Or point `appservice_dir` at a folder with the file and restart. The
file is the same as for Synapse
([Tuwunel's documentation](https://github.com/matrix-construct/tuwunel/blob/main/docs/appservices.md)).

## Connect a repository for cards

1. Create the room, or use an existing one. Invite `@hookshot:example.org` and give it power
   level 50 (Moderator): it stores the connection in the room's state.
2. Send `!hookshot webhook builds`. The name needs 3 to 64 characters. Hookshot invites you to a
   private room and sends the address there. Treat it as a password: it is the only thing that
   protects the webhook.
3. Give the webhook the short text below (see [why](#why-the-short-text)). In a client with
   developer tools, edit the room's state event `uk.half-shot.matrix-hookshot.generic.hook` and
   add the script as a string under `transformationFunction`, keeping `name`. From a terminal:

   ```bash
   jq -n --arg name builds --rawfile script work-notice.js \
     '{name: $name, transformationFunction: $script}' |
     curl -X PUT -H "Authorization: Bearer $TOKEN" --data-binary @- \
     "https://matrix.example.org/_matrix/client/v3/rooms/$ROOM/state/uk.half-shot.matrix-hookshot.generic.hook/builds"
   ```

   The last part of the address is the event's state key; use the one the room already has.

   ```js
   const item =
     data.pull_request ??
     data.issue ??
     data.workflow_run ??
     data.release ??
     data.object_attributes ??
     data;
   const place = data.repository?.full_name ?? data.project?.path_with_namespace ?? data.file_name;
   const who =
     data.sender?.login ?? data.user?.name ?? data.user_name ?? data.triggered_by?.handle ?? '';
   const what =
     item.conclusion ?? item.status ?? data.action ?? item.action ?? data.event_type ?? 'push';
   const title = item.title || item.display_title || item.name || item.tag_name || data.ref || '';
   const url = item.html_url ?? item.url ?? data.compare ?? data.project?.web_url ?? '';
   result = {
     version: 'v2',
     empty: !place || !!data.zen,
     plain: `**${place}** ${what} ${title} ${who} ${url}`,
   };
   ```

4. Paste the address in the service:
   - **GitHub**: repository → Settings → Webhooks → Add webhook. Content type
     `application/json`. Choose the events Pull requests, Issues, Workflow runs, Releases and
     Pushes. GitHub's secret is not checked by a generic webhook.
   - **GitLab**: project → Settings → Webhooks. Choose Push, Issues, Merge request, Pipeline and
     Releases events. The secret token is not checked either.
   - **Figma**: webhooks are made through Figma's API with `event_type` `FILE_COMMENT`, by a
     team administrator on a paid plan.
5. [Trust Hookshot's account](#trust-the-account-in-rimpo) in the room.

### Why the short text

Hookshot copies the body it received into the message (`uk.half-shot.hookshot.webhook_data`), and
that copy is what the cards read. It leaves the copy out when text, HTML and copy together pass
61,440 characters. Without a script the text is the whole JSON again, twice, so a GitHub pull
request (about 25 KB) loses its copy and shows as a block of JSON. With the script the text is one
line and the copy fits. GitLab's bodies are small enough either way, but the text would still be a
block of JSON in other apps.

**Everyone in the room can read that copy**, in any app that shows a message's source. It has more
than the card: commit authors' email addresses, private repositories' descriptions and Figma's
`passcode`. Use this in rooms whose members may see the repository, and give a Figma webhook a
passcode used nowhere else. With `includeHookBody: false` there is no copy and no card.

## Connect with the GitHub App, GitLab or Figma connection

- **GitHub**: create a [GitHub App](https://github.com/settings/apps/new) with the webhook address
  `https://hookshot.example.org/github/webhook`, a secret, and the permissions and events listed in
  [Hookshot's guide](https://matrix-org.github.io/matrix-hookshot/latest/setup/github.html). Put
  its ID, private key and secret under `github:`. Install the App on the organization, sign in from
  your private room with the bot, then send `!hookshot github repo https://github.com/org/repo` in
  the room. Pushes and builds are off until you list them in `enableHooks`.
- **GitLab**: list the instance under `gitlab.instances`, with `webhook.secret` and
  `webhook.publicUrl` (`https://hookshot.example.org/gitlab/webhook`). Sign in with a personal
  access token in the private room, then send
  `!hookshot gitlab project https://gitlab.example.org/group/project`. GitLab's "test" button
  sends bodies that Hookshot ignores.
- **Figma**: needs a professional plan, a token of a team administrator, the team's ID and a
  passcode under `figma:`. Then `!hookshot figma file <address>`. Hookshot makes the webhook.

Since 7.7.0 webhooks sent to `/` are refused; use the paths above.

## Trust the account in rimpo

Anyone in a room can send a message with the same data, so rimpo draws a card only for accounts
the room names.

- **Desktop**: room menu → Room settings → General → Work notices → Trusted accounts.
- **Phone**: room menu → Room info → Room settings → Trusted accounts.

Trust `@hookshot:example.org`. With `generic.userIdPrefix` set, webhooks post as
`@<prefix><name>:example.org`; trust that account too. Accounts such as `@_github_<login>` post
people's comments in Hookshot's issue rooms, carry nothing for a card and need no trust. A Figma
connection can post as another account (`overrideUserId`), also without anything for a card.

### `com.rimpo.work_sources` (room state, version 1)

```json
{ "version": 1, "accounts": ["@hookshot:example.org"] }
```

- One event with an empty state key and up to 10 addresses. Unlike `com.rimpo.agent`, it can't
  use the account as its state key: Matrix refuses a state key that is someone else's address.
- The homeserver decides who may change it: the power level for the event, or `state_default`
  (50). rimpo ignores the event in a room where every member could send it.
- Hookshot needs level 50 itself, so with the default levels it could change the list. To leave
  that to administrators, set `events["com.rimpo.work_sources"]` to 100 in the power levels.
- An empty list, another version or a malformed event trusts no one.
- Trusting an account applies to the messages already in the room, and so does removing it.

Trusting means believing the account. With a generic webhook, whoever has the address can make
Hookshot post a card with any title and link; the card always shows the host the link opens.

## What the cards read

Checked in Hookshot 7.7.0's source. Nothing is ever taken from the message's text.

| Notice                       | Keys                                                                                     | Source file                               |
| ---------------------------- | ---------------------------------------------------------------------------------------- | ----------------------------------------- |
| GitHub issue; pull request   | `uk.half-shot.matrix-hookshot.github.repo` (`name`), `.issue` (`number`, `title`, `url`) | `src/FormatUtil.ts`, `src/format_util.rs` |
| GitHub push                  | `.repo`, `.push` (`commits`, `pusher`, `ref`), `external_url`                            | `src/Connections/GithubRepo.ts`           |
| GitHub workflow run, release | None                                                                                     | `src/Connections/GithubRepo.ts`           |
| GitLab, everything           | None                                                                                     | `src/Connections/GitlabRepo.ts`           |
| Figma comment                | Only `uk.half-shot.matrix-hookshot.figma.comment_id`: not enough for a card              | `src/Connections/FigmaFileConnection.ts`  |
| Generic webhook              | `uk.half-shot.hookshot.webhook_data`: the body as GitHub, GitLab or Figma sent it        | `src/Connections/GenericHook.ts`          |

The GitHub connection's keys have no state, author or labels. That is why those cards sit under the
text, which says what happened, and don't repeat a title that is already there.

From webhook bodies, cards are drawn for GitHub pull requests (opened, closed, merged, draft or ready),
issues, workflow runs, published releases and pushes; for GitLab merge requests, issues,
pipelines, releases and pushes; and for Figma's `FILE_COMMENT`. Comments, reviews, assignments and
actions or results without a word of their own stay as text.

Limits: titles are cut at 200 characters, 20 labels are read and 4 shown, and links must be http
or https, without a user name, up to 2,048 characters. Control characters and marks that change
the text's direction are removed. Cards load no images. Anything that doesn't fit shows the
ordinary message. The parser is `src/app/features/work-notices/workNotices.ts`.

### Figma links pasted by people

They keep the ordinary link preview, which already has the title, site, description and thumbnail
the homeserver found. A card of our own would add nothing without Figma's API, so there is none,
and no embedded Figma either.

## Encrypted rooms

Hookshot can read and write encrypted rooms with Redis (`cache.redisUri`), a folder that persists
(`encryption.storagePath`), no `queue`, the encryption lines of `registration.sample.yml`, and on
Synapse:

```yaml
experimental_features:
  msc3202_device_masquerading: true
  msc3202_transaction_extensions: true
  msc2409_to_device_messages_enabled: true
```

- Hookshot's guide for GitHub asks for an unencrypted room.
- The webhook reaches Hookshot in the clear, and Hookshot holds the room's keys.
- Encryption makes a message about a third larger, while Hookshot's size check looks at the text
  before it. Large bodies can fail to send, so prefer unencrypted rooms for GitHub webhooks.
- Losing the storage folder means resetting it (`pnpm start:resetcrypto`).
- Tuwunel 2.1.1 has its own switches for this (`msc3202_transaction_extensions`,
  `device_management`), and its published test results still list bridges' device keys as failing.
  Treat it as unproven.

The cards read the decrypted message, so they work the same in both kinds of room.

## What was run and what was only read

Run on 22 December 2026 on Linux, with Hookshot 7.7.0 built from source, Synapse 1.166.0 and
rimpo's web client in Chromium:

- Registration with Synapse, start-up, inviting the bot, `!hookshot webhook`, the address arriving
  in the private room, and the script above.
- Generic webhooks with the example bodies GitHub and GitLab publish (pull request, issue, workflow
  run, release, push; merge request, issue, pipeline, release, push) and a Figma comment body
  written from its documentation. The bodies were posted by hand, not by the services. The GitHub
  pull request lost its copy without the script and kept it with it.
- The GitHub connection's notices with signed webhooks, against a small stand-in for GitHub's API;
  and one GitLab merge request. The connections were written to the room's state with the bridge's
  own token, so signing in and the `github repo` and `gitlab project` commands were **not** run.
- The cards and the settings on desktop and phone sizes, in an unencrypted room.

Only read, in Hookshot's or Tuwunel's documentation and source:

- The Docker image, HTTPS in front of the listener, and deliveries from the real GitHub, GitLab and
  Figma, including the steps on their sites.
- The GitHub App, signing in, the Figma connection, encryption and everything about Tuwunel.
- A link preview of figma.com.
