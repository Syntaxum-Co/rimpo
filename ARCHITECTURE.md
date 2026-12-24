# rimpo architecture

## Baseline

| Project       | Reviewed reference                                                                                                      | Decision                                                                                                                                                                   |
| ------------- | ----------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cinny         | [v4.12.8](https://github.com/cinnyapp/cinny/releases/tag/v4.12.8), `1e6412ed5b639607a8c7485f7d0b447f073fa09c`           | Local fork of the stable release. React, TypeScript, Vite, the PWA and Nginx all come from the same tree. The tag points directly at a commit.                             |
| Cinny Desktop | [v4.12.8](https://github.com/cinnyapp/cinny-desktop/releases/tag/v4.12.8), `58800607f734f7625bcb4f6cb1d4e16f18f002d9`   | Reuse its Tauri 2 packaging setup and the pattern of loading the compiled UI. The wrapper lives in the fork's own tree, with no submodule and no upstream update endpoint. |
| Matrix JS SDK | [v45.2.0](https://github.com/matrix-org/matrix-js-sdk/releases/tag/v45.2.0), `be4be3b1ef80082a9963afbfaa462a2b1e39feff` | Reviewed as an API reference. The Cinny base pins 41.7.0. Keep the APIs the fork already uses for now, patch for advisories, and test before migrating.                    |

Cinny has [announced its own SDK](https://github.com/cinnyapp/cinny/issues/257#issuecomment-3714406704). Before adopting it, compare login, sync, authenticated media, custom events, E2EE interoperability and migration of existing sessions. The client currently starts with IndexedDB and Rust Crypto via WASM. Test one SDK instance per session and origin, and check that keys survive a client restart.

The client and the code derived from Cinny Desktop are AGPL-3.0-only. Keep LICENSE, authorship and upstream notices. The Matrix JS SDK is Apache-2.0. Public distributions and hosted services must make the source for the shipped version available.

## Dependency review

`npm audit` reported 37 findings on the original lockfile. Compatible updates brought that down to 16: one critical in `tar` through the optional `canvas` build chain, two high, twelve moderate and one low. The review is partial and the baseline still has open items before distribution. Major upgrades of Vite and its plugins, i18next and React Router should be evaluated one at a time. The Vite dev server binds to loopback by default.

## Matrix client and server

The shared UI talks directly to the configured homeserver's Client-Server API. Public configuration comes from `config.json`. PWA routes keep Cinny's navigation. The native wrapper uses hash routing and serves bundled assets through the Tauri protocol, with a CSP and a single IPC capability, the session storage described below. The choice of native origin affects the service worker that handles part of authenticated media. In the Android WebView that worker is not expected to register: Wry serves the bundled files to the page through its `WebViewClient` but sets no `ServiceWorkerClient`, so nothing serves the worker script. Where no worker controls the page, the client adds the token itself: `src/app/utils/authenticatedMedia.ts` fetches media with it, only for the homeserver's authenticated media endpoints, and `useAuthenticatedMediaUrl` turns pictures into blob URLs for avatars, timeline images and emoji. With a worker in control, nothing changes. On a first web visit, media requested before the worker claims the page goes through this token fetch as well. Files are saved through `src/app/utils/saveFile.ts`: a browser download on the web and on desktop, and the system's "Save to" screen on Android, where a WebView ignores a page's downloads (`src-tauri/android-overlay/FileExport.kt`). In the other direction, `SharedContent.kt` receives what another app shares. It accepts only other apps' `content:` addresses, copies nothing to storage, and reads a file when the person has picked a room (`src/app/pages/client/phone/share/ShareSheet.tsx`). The text and files go to that room's composer, and nothing is sent until the person sends it. `RoomShortcuts.kt` shows the names of the four most recent conversations when the launcher icon is held; signing out removes them. Each WebView needs to be checked for secure origin, IndexedDB, WASM, SSO, downloads, notifications and authenticated media.

### Session storage

The web build keeps the Matrix session (homeserver, user, device and access token) in localStorage, as Cinny does. The native apps keep it in the platform's secure storage:

| Platform | Store                                                    | Implementation                                        |
| -------- | -------------------------------------------------------- | ----------------------------------------------------- |
| Windows  | Credential Manager, local persistence (does not roam)    | `windows-native-keyring-store`                        |
| macOS    | Login keychain                                           | `apple-native-keyring-store`                          |
| Linux    | Secret Service (GNOME Keyring, KWallet, KeePassXC)       | `zbus-secret-service-keyring-store`                   |
| Android  | File encrypted with an AES-256-GCM key from the Keystore | `src-tauri/android-overlay/SessionVault.kt`, no crate |

The desktop crates are the stores behind `keyring`, used directly so that the store is opened per operation: a Secret Service that starts or unlocks late is found on the next try. Android uses about a hundred lines of platform API instead of `android-native-keyring-store`, for three reasons: that crate needs an Android context that the current Tauri runtime does not provide, its files take part in Android backups while their key cannot be restored, and its storage format changed between major versions. `EncryptedSharedPreferences` is deprecated.

`src-tauri/src/session` exposes three commands: load, save and clear one session. The page names no service, account or file. `capabilities/session.json` grants them to the bundled `main` window; `build.rs` declares them so that everything else, Tauri's core commands included, stays refused. Errors reach the page as bare codes. The CSP is unchanged: on Linux and macOS it blocks Tauri's `ipc:` fetch, and Tauri falls back to its message channel.

`src/app/state/nativeSession.ts` loads the session before React renders and keeps the in-memory copy that synchronous readers use. The rules:

- **Migration.** A session found in localStorage is written to secure storage, read back and compared. Only then is the plaintext deleted. Signing in follows the same steps.
- **Fallback.** If any step fails or takes over five seconds (no Secret Service, a locked keyring, a session over Credential Manager's 2560 bytes), the session stays in localStorage **unencrypted**, as on the web. The app logs a warning, `getNativeSessionStorage()` returns `plaintext`, and the move is tried again on the next start. Devices and security says so, on phones and on desktop.
- **Unreadable storage.** localStorage keeps a marker with the user and device ID, no secret. When the marker is there and the session cannot be read, the app offers to retry instead of showing the sign-in page. Signing in again from there deletes the local encryption keys and asks first.
- **Leftovers.** A keychain outlives an uninstall. An entry that the marker does not name is ignored, since its device's encryption keys are gone, and the next sign-in replaces it.
- **Signing out** empties localStorage and secure storage. If secure storage refuses, the user is still signed out and the entry is removed on the next start.

Notifications on Android are raised by the page while it is on screen, and by a native service otherwise ([Notifications on Android](docs/android-notifications.md)). Reply and Mark as read on a notification (`NotificationActions.kt`) are handed to the page, which sends and encrypts as the composer does and answers whether it worked. If no page is running, Mark as read is sent natively, but a reply is not: the typed text stays in the notification, and opening it puts the text in that room's composer. On Android 12 and later, both actions ask for the unlock first.

Reminders (`src/app/features/reminders`) are private account data, `com.rimpo.reminders` version 1: at most 100 entries of room ID, event ID, due time and created time. Account data isn't encrypted, so the message's text is never in it; each device reads that from the room. A write starts from the server's copy and checks afterwards that its change is there, because account data has no conditional write and two devices may write at once. A list from a newer version is never overwritten. Due reminders show in Activity on every device. Each device notifies once, and only while the app is open: nothing on the server watches the time.

How it was tried. On Linux, the release app was driven through WebKitWebDriver with a GNOME Keyring and a local Synapse: signing in, closing and opening again, moving a plaintext session of an older version, and signing out. With a locked keyring it was seen to stay on the "Waiting for your keychain" screen. The client builds run the store's own round trip on Windows (Credential Manager), macOS (login keychain) and Linux (GNOME Keyring), and `SessionVault` against the Keystore of an Android emulator (`src-tauri/android-tests`). The app itself, signed in on Windows, macOS or a physical Android phone, has not been tried.

What this does not cover: the token is in the page's memory while the app runs, the Secret Service and an unlocked login keychain are open to other programs of the same user to varying degrees, and WebView databases can keep a deleted plaintext value on disk until they are compacted. Signing out and in again after migrating replaces the old token. The message cache and encryption keys stay in IndexedDB.

When the server ends a session with `soft_logout`, the client drops the access token and keeps the sync and encryption databases. `src/app/state/expiredSession.ts` remembers the server, user and device ID, and the next sign-in asks for the same device. If someone else signs in, or the device ID differs, the old data is deleted first. Any other logout deletes everything, as before.

### My day

My day (`src/app/features/day`) puts the person's tasks, agenda, reminders, notes and saved messages in one place. It adds three lists to private account data, with IDs and times only, and keeps the words of notes and appointments as encrypted messages in the person's own room, below. [My day](docs/my-day.md) has the contracts.

### Messages to myself

The conversation with oneself is first in Direct, and uses the ordinary room screen, sync and encryption (`src/app/features/notes/`). It is an encrypted, unfederated room, by invitation only, with history for members only, whose one member is its owner. It is created the first time it is opened or something is sent there, never by signing in, and other Matrix clients show it under the name it was created with. In rimpo it is always called Messages to myself, in the app's language: `roomNameGenerator` answers for the SDK, so every `room.name` agrees.

Pages of notes and appointments are messages of the same room, and belong to My day. The timeline and the row in Direct skip them by their content (`isDayMessage`), and by the account's lists where this device can't read them, as they skip edits: they are still counted, paginated and marked as read. That room is never unread, since nobody else writes there. Tasks made without a room do show. The internal names (`notesRoom`, `com.rimpo.notes_room`) are older than the pages.

- **Which room.** The account data event `com.rimpo.notes_room` (`{ "version": 1, "room_id": "!…" }`) names it for every device. The room carries a `com.rimpo.notes` state event, so it is found again if the account data is lost. An ID that leads to a room that was left or is gone is replaced; an event of a newer version is never overwritten.
- **Two devices at once.** Each asks the server before creating a room and again before naming it. If both still create one, the last named is kept. The other is left only if its whole history is known and nothing was written in it; a room with something in it stays in the list as an ordinary room.
- **Company.** The app offers no way to invite anyone there. If another client does, the room stops being that conversation on every device and shows as an ordinary room. The next time Messages to myself is opened, a new one is created.
- **Where it is kept.** The messages are on the homeserver, which holds ciphertext, but can see that the room exists, its name and marker, and when something was sent. As with any room, a signed-in device keeps synced events, still encrypted, and the keys to read them in IndexedDB, and signing out deletes both. Unsent messages are not written to storage; unsaved pages of notes are, [encrypted](docs/my-day.md#text-not-saved-yet). A device that isn't sending its keys to a backup says so once, in the conversation or above the pages, since they may not open elsewhere.

### Polls

`src/app/features/polls` reads and sends MSC3381 polls. rimpo sends the unstable `org.matrix.msc3381.poll.*` form, which is what other clients send today, and also reads the form merged into the specification (`m.poll.*`); a poll is answered in the form it came in. Every start and end event carries a text for clients that do not draw polls. A poll that breaks the rules (more than 20 options, repeated IDs, wrong types) is not drawn: its text shows instead.

Votes are read with the relations API and counted in `pollTally.ts`, not with the SDK's `Poll` model. That model looks at the newest end event only and gives up when it is not valid, so any member could reopen a closed poll for people who load it later; it also does not recover from a failed request, and does not count votes whose keys arrive late. Only the creator, or someone who may remove others' messages, can end a poll; other end events are ignored. The results of a hidden poll are not shown before the end, nor put in accessible names; the votes themselves are still readable by every client in the room, as the specification has it.

Limits: the server's search and unread counts know only messages, so a poll cannot be found by its words and does not raise the count by itself. Notifications shown by the client apply the rules of a message to a new poll. Server push for polls needs MSC3930 rules on the server.

### Tasks

A task is an ordinary room message with a versioned `com.rimpo.task` key, and each change to it is a message that references it (`src/app/features/tasks/`). Every client works out the same state from the events, so no server component is involved. The person's open tasks are found through private account data that holds IDs only. [Tasks](docs/tasks.md) has the contract, who may change what, and what the list can miss.

### Scheduled messages and templates

Scheduled messages (`src/app/features/room/scheduled/`) are the server's delayed events (MSC4140): the server holds the text and sends it, with rimpo open or closed. The client asks `/versions` whether the server has this turned on, tells "off" from "couldn't check", and has no timer to fall back to. The requests are made there and not with the SDK's calls, which trust an answer kept until the app restarts. Nothing is scheduled in an encrypted room, because the server would hold the text in the clear. A change cancels the old message before it schedules the new one; if the second step fails, the text is kept on the device and offered back. [Scheduled messages](docs/scheduled-messages.md) says how to turn it on.

Templates (`src/app/features/room/templates/`) are in the person's account data, `com.rimpo.templates`, so every device has them. Account data isn't encrypted, and the screen says that the server can read them. Inserting one puts it at the cursor and never sends it. A list written by a newer version is not changed.

## Standalone Gateway

The Agent Gateway in `gateway/` runs FastAPI and an async worker in the same process. Each agent has its own Matrix account on the configured homeserver. The Matrix client keeps talking to the homeserver directly. The worker reads `/sync` through the Client-Server API, saves its cursor after queuing events, and drops the backlog from the first sync. It serves encrypted rooms only for agents that an administrator gave a lasting Matrix device. A sidecar process per agent runs the Matrix.org Rust crypto library and keeps the keys in an encrypted store on disk; the Gateway makes all requests and decisions. New keys are on disk before the cursor moves, and requests from encrypted rooms are queued encrypted. [Encrypted rooms](gateway/ENCRYPTED_ROOMS.md) has the library comparison, the trust policy and what is stored where.

MongoDB stores configuration, sync cursors, the durable queue and execution history. A key derived from the Matrix identity, room and event deduplicates redeliveries. Redis signals available work and counts the daily limit. The worker still polls the persisted queue if a signal is lost. Dequeuing is atomic and removes the prompt text from the queue. A run interrupted after dequeue stays in `processing` for manual reconciliation. The Gateway derives Matrix transaction IDs from the run ID when publishing.

The Gateway has adapters for OpenRouter and for the direct OpenAI, Anthropic, Qwen and DeepSeek APIs, behind a typed interface. Secrets are read from external files by the service only. The operator grants send permission per room, sender and provider. A request confirms its destination with a flag such as `--openrouter` or `--anthropic`. The job keeps the confirmed provider, and the run re-checks the current configuration before sending anything out. Before the external request, the worker confirms the agent identity, both room memberships and the room's encryption state. It posts an `m.notice` as a fallback and a version 1 `com.rimpo.agent.report` that references it.

An answer can also hold tables, figures and charts. The model returns them as one `present` action, `rimpo_gateway/present.py` validates it against the limits of rimpo's catalog, and the notice carries the surface in `com.rimpo.agent.ui` next to a text body with the same data. Its buttons ask a follow-up. A tap (`com.rimpo.agent.action`) passes the checks of a message, and `rimpo_gateway/taps.py` takes the prompt from the answer the Gateway published, fetched from the homeserver and decrypted with the agent's own device in encrypted rooms, never from the tap.

On the client side, a public directory in `config.json` drives the send dialog and the rendering of reports from known accounts in a room. Authorization still happens in the Gateway. The Web Agent Manager goes through an optional same-origin proxy and uses the current Matrix session: the Gateway calls `whoami` on the configured homeserver and checks an operator-controlled admin list. Agent and provider credentials stay in the Gateway. The same proxy serves a per-room directory to authorized members, so the client can list the active agents the session is allowed to call. Deployments without the proxy can keep declaring the static directory.

### Reading for one person

An agent can summarize what a person missed in a room, or propose tasks from a meeting transcript, for that person alone (`gateway/rimpo_gateway/reading/`, `src/app/features/agents/reading/`). It is a request over the workspace API with the person's Matrix session, not a room message, and the answer is only in the response. Each one takes two calls: the first counts what would be sent and fixes it on the Gateway, the second sends exactly that, once. The checks, the daily limit and the call to the provider are those of an ordinary agent message, without tools. The model names numbered pieces, and the Gateway turns the numbers into messages and passages. Tasks are created by the client, as the person, with the code of [Tasks](docs/tasks.md). [Catching up](docs/catch-up.md) has the contract and its limits.

### Agents outside the Gateway

A bot that handles end-to-end encryption itself can declare itself in a room with a
`com.rimpo.agent` state event (state key = its own Matrix ID, which takes the Moderator power
level to send), put buttons under its messages with `com.rimpo.agent.actions`, receive taps as
`com.rimpo.agent.action` events and answer by editing its message. It can also show the
tools it calls for an answer with `com.rimpo.agent.steps` in a notice it keeps editing, and
answer with a small interface (`com.rimpo.agent.ui`, an A2UI 1.0 surface drawn from rimpo's own
components, never code) when the message it answers says rimpo can draw it. rimpo's own A2UI
catalog adds tables, figures and charts, drawn as HTML and SVG without a chart library
(`src/app/features/agents/work/`). It is strict: a surface that breaks its limits is not drawn
and the message's text shows. A table or chart is saved as CSV through `saveFile.ts`. Declared
agents with `e2ee: true` are listed and callable in encrypted rooms. The bot authorizes every
tap. See
[the contract](docs/agents-outside-gateway.md).

Notices from GitHub, GitLab and Figma come through Hookshot, a bridge that runs beside the
homeserver. rimpo draws them as cards (`src/app/features/work-notices`) only from the accounts
that the room's `com.rimpo.work_sources` state names, and only from the bridge's structured
keys. Setup and contract: [Hookshot](docs/integrations-hookshot.md).

## Autonomous tools

The provider-independent [autonomous tools SDK](gateway/AUTONOMOUS_TOOLS.md) lives
under `gateway/rimpo_gateway/autonomous_tools/`. The Gateway adapts the existing
provider interface to a bounded, multi-turn protocol. It rechecks the Matrix and
provider policy before executing tools and reserves daily quota per model turn.

The registry stores immutable versions and uses compare-and-swap writes per
tool. The SDK supports SQLite and the Gateway uses MongoDB. Tests and execution
run in a Monty subprocess. Shared approvals pin a version independently of
private revisions.

Approved versions can also be called by external MCP clients through a stateless
endpoint per agent and room, which is off by default. The caller presents a Matrix
session, and every request repeats the agent, sender, membership, approval and
quota checks.

## Execution and approval

The model proposes actions. A deterministic evaluator checks type, schema, agent, room and permissions. MCP uses authorized servers and runs sandboxed with limited network and resources. Sensitive tools are denied by default. An approval records the action with immutable parameters, risk, expiry and identity. The backend validates the session against the configured homeserver and the approver's current permission. The state transition is atomic and bound to a single run. Audit logs record decisions and costs with secrets redacted. Matrix text, MCP results and attachments are all treated as untrusted data.

Delegation uses run IDs with parent/child links. A chain has a depth limit, repeated-agent detection, an expiry and a shared budget. The Gateway reserves budget before queuing and reconciles it against observed usage.

What exists today: single-use approvals for MCP calls and for tools that read from the
network, an audit log, and delegation inside
the run that asked for it, so a delegated run is never queued. It reserves each model turn
before it happens and subtracts the tokens the provider reports. The timeline carries the
report event, and two keys in the agent's notices: `com.rimpo.agent.steps` for what was done
for an answer, and `com.rimpo.agent.approval` for a call that waits for an administrator. The
latter never has the arguments, which only administrators get, from the Gateway. See
[the tools guide](gateway/AUTONOMOUS_TOOLS.md).

[Connected services](gateway/CONNECTIONS.md) are the Gateway's own requests to GitHub and to MCP servers the operator listed, in `connections.py`, `github.py` and `mcp_client.py`. An administrator binds a connection to rooms, agents, and repositories or single tools. It is checked again before each request, and each read goes through the same single-use approvals. After one, the rest of the run can't store, delegate or send anything. Issues are created by `issues.py` after the approval: it records the attempt before making it, and never repeats one whose outcome is unknown. A server's tool is pinned to the hash of the definition an administrator reviewed, compared before each call, and stopped when it differs.

[Webhooks](gateway/WEBHOOKS.md) let a service outside send events to one room (`webhooks.py`, `webhooks_api.py`, `events.py`). `POST /v1/hooks/{id}` is the Gateway's only route without a session: a delivery is proven by a Standard Webhooks `v1` signature over its raw body, and until then every refusal looks the same. Its secret is sealed in MongoDB with a key kept in a file. The delivery's ID is claimed in MongoDB before anything is done. A valid event becomes an `m.notice` with a version 1 `com.rimpo.event` key, which the client draws as a card only from accounts the room trusts. It can also queue a run whose sender is `webhook:<id>`, not a person: that run has no tools, and the approval step refuses it. Encrypted rooms are refused when creating a webhook, on delivery and before a run answers.

[Schedules](gateway/SCHEDULES.md) start an agent on chosen days at a time in an IANA time zone (`schedules.py`, `schedule_times.py`, `standup.py`, `schedules_api.py`). MongoDB holds each schedule and its next time; moving that time on is one conditional write, so several Gateway processes run an occurrence once. A run that is more than 15 minutes late is skipped, never caught up. Every run checks the agent, room, provider consent and budget again, and has no tools because nobody asked for it, as with webhooks (`unattended.py`). Three failures in a row pause the schedule, and its owner is told once. A standup is a stored run that waits for its deadline, reads the answers from the room, and posts one summary; the Gateway, not the model, lists who didn't answer.

[Questions about CSV and Excel files](gateway/FILES.md) are in `rimpo_gateway/files/`. A reply to the file names it in `com.rimpo.agent.file`. The Gateway fetches it, parses it in a separate process without files or network, and answers typed queries, so figures are computed outside the model. What a file says is treated like a read from a connected service.

Timeline events `com.rimpo.agent.{task,status,tool_call,tool_result,approval,report,delegation}` carry a schema version, a run ID and a typed payload. The client renders them after decryption and checks that the sender is the account bound to the agent. The Gateway also posts an `m.room.message` with a related summary for regular clients, and keeps sensitive data out of those fallbacks.
