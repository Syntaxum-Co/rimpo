# Encrypted rooms

An agent can read and answer in rooms with end-to-end encryption. It then has a Matrix
device of its own, with keys that survive restarts and need no open client. This is off for
every agent until an administrator turns on "Works in encrypted rooms" in the agent's settings
in rimpo, or adds this to its configuration:

```json
"encryption": { "enabled": true, "devices": "cross_signed" }
```

End-to-end encryption protects a room from the homeserver. The Gateway is one of the ends:
it holds the agent's keys and reads the messages it can decrypt, and each request still goes
to the provider authorized for that room. Tell the people in the room before turning this on.

## Setting it up

1. Create a key file, for example with `openssl rand -hex 32`, readable by UID 65532. Keep
   it away from the crypto volume and its backups: together they open the agent's keys.
2. Set `RIMPO_CRYPTO_KEY_FILE` to its path and add the Compose file:

   ```sh
   docker compose -f compose.agents.yaml -f gateway/compose.encryption.yaml up --build -d
   ```

   Without Compose, set `RIMPO_CRYPTO_DIR` and `RIMPO_CRYPTO_KEY_FILE`, install Node.js 24
   and run `gateway/crypto/install.sh`. Use a local disk for the directory; file locks on
   network filesystems were not tested.

3. Give the agent a Matrix account that has never set up cross-signing, with a session no
   other client uses. The Gateway creates the account's cross-signing identity. If the account
   already has one, see [Replacing the identity](#replacing-the-identity).
4. Turn `encryption` on for the agent and check its status there, or
   `GET /v1/agents/{id}/encryption`. `ready` means it works. The response has the device ID and fingerprint, which people can compare
   with what their client shows for the agent.

Each agent with encryption runs one extra Node.js process of about 80 MB.

## Managing it from rimpo

Workspace administrators find this under Manage agents, on desktop and phone. Encrypted rooms can be
chosen once "Works in encrypted rooms" is on. After saving, the agent's settings show the state
below in plain words, its fingerprint and people whose identity changed. The client offers only
what the Gateway accepts at that moment:

| Shown in                 | Action                                                             |
| ------------------------ | ------------------------------------------------------------------ |
| `device_changed`         | Reset, after a confirmation                                        |
| `cross_signing_refused`  | Replace the identity with the agent account's password, sent once  |
| One new identity seen    | Accept it, after a warning to check with the person                |
| Several, or other states | Nothing: the client says what the operator has to do on the server |

Token files, the key file and the store are only on the server, so those steps stay there.

A save reads the agent again first and writes only what was edited, so settings the client has no
form for (`mcp`, `room_memory`, `delegates`, `autonomous_tools`) and other administrators' changes
stay. If both changed the same setting, the client refuses to save. The Gateway has no version
check, so a change in the moment between that read and the write can still be lost.

## What it does and does not do

Everything the Gateway checks for other rooms applies: provider confirmation, sender policy,
both memberships and the daily limit. The checks run again when the request executes, as does
the decryption. In addition:

- **No clear text in an encrypted room.** Each event is encrypted for the room's members at
  that moment. If that fails, nothing is sent and the run ends as `encryption_failed` or
  `failed`. Once the Gateway has seen a room encrypted, it treats it as encrypted even if the
  homeserver says otherwise. If a room turns encryption on during a run, the answer is
  encrypted; an agent without encryption posts nothing. One gap is inherent to Matrix: a
  message sent in the same instant as the change can cross it.
- **Clear text in an encrypted room is ignored**, because the homeserver could have written it.
- **A message without a key is not run.** The Gateway keeps it encrypted and tries again for
  two minutes, then posts one encrypted notice asking the sender to send it again if it was for
  the agent. A person gets at most one per room and hour. Messages from before the agent joined
  are ignored without a notice.
- **One message runs once**, even if the homeserver delivers it again under another event ID.
- **Taps on an answer's buttons** run only if they came encrypted from a trusted device. The
  Gateway fetches its answer again and opens it with the agent's own device to read what the button
  asks, so no prompt is kept in the clear.
- **Notes and MCP stay off.** Room memory, approvals and the audit log store text in the
  clear, so in an encrypted room notes are neither read nor written and MCP calls are refused.
  Agents can't read [connected services](CONNECTIONS.md) either. They can use existing tools there, but not create, change or publish them, because sources
  and examples are stored in the clear as well.
- **Files** someone [asks about](FILES.md) are decrypted in memory, and those the agent sends are
  encrypted before upload.
- **Delegation** works if the other agent also has `encryption` enabled.
- **Members who join later** can't read earlier answers, and those who leave get no new keys.
  Invited people get keys only after they join. The key changes as often as the room asks, and
  at least every week or 100 messages.

## Whom the agent trusts

`devices` decides which devices the agent reads from and gives keys to.

| Value                    | Devices                                                        | Protects against                          |
| ------------------------ | -------------------------------------------------------------- | ----------------------------------------- |
| `cross_signed` (default) | Those their owner verified, so signed by the owner's identity. | A homeserver that adds a device to a user |
| `any`                    | Every device the homeserver lists, including unverified ones.  | Eavesdropping, not an active homeserver   |

With `cross_signed`, people who have not set up verification get no answer and can't read
those to others. Their requests appear in the history as `untrusted_sender`. The same goes for
a device the owner has not verified yet. Unknown devices, or messages whose sender doesn't match
the key, are never accepted under either value.

The Gateway remembers the first identity it sees for each person. It doesn't verify it. If it
changes, the agent stops reading that person's requests and leaves them out of new keys, under
either value. The person may have reset their identity, or someone may be impersonating them. Ask
them through another channel, compare the key and accept it:

```text
GET  /agents/{id}/encryption                               -> "changed_identities": {"@ana:…": ["key"]}
POST /agents/{id}/encryption/identities/{user_id}/accept   {"key": "key"}
```

If more than one new identity was seen, the Gateway can't tell which one its crypto library
holds and refuses. The agent then needs a [new device](#a-lost-store).

## What is stored where

| Place                                             | Content                                                                                                                                                                                                                                                                                                           |
| ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Crypto directory, encrypted with the key file     | The device's private keys, the agent's cross-signing keys, Olm sessions, room keys, other people's public keys. Next to it, a lock and a random marker, in the clear.                                                                                                                                             |
| MongoDB `executions`                              | While queued: the event as the homeserver sent it, encrypted. After that and in the history: room, sender, event IDs, thread, the ID of a tapped button (such as `ask1`), the event ID of a file asked about and the language of the app, status, model, usage, names and IDs of tools used, `"encrypted": true`. |
| MongoDB `undecrypted_events`                      | Messages waiting for a key, encrypted, at most 100 per agent and normally for two minutes.                                                                                                                                                                                                                        |
| MongoDB `agent_devices`, `agent_known_identities` | The agent's device ID and public key; the public identity of each person whose keys it fetched.                                                                                                                                                                                                                   |
| MongoDB `encrypted_rooms`, `unreadable_notices`   | IDs and settings of rooms seen encrypted; hashes with a time.                                                                                                                                                                                                                                                     |
| Service log                                       | Agent ID and a fixed status such as `store_lost`. No message, key, room or person.                                                                                                                                                                                                                                |

Requests, answers and prompts to the provider are in the clear only in the memory of the
Gateway and its Node.js process. In rooms without encryption the queue still holds the prompt
in the clear until it is consumed, as before. Room keys are not backed up to the homeserver.

## When it doesn't work

`GET /agents/{id}/encryption` has a `state`, which rimpo shows in the agent's settings, and the log records each change. While the state isn't
`ready`, the agent doesn't sync at all, in any room: moving its position would make the
homeserver delete room keys that nobody has read. Turn `encryption` off to keep serving the
other rooms.

| State                   | Meaning                                                                                                        |
| ----------------------- | -------------------------------------------------------------------------------------------------------------- |
| `in_use`                | Another Gateway has the store open, or has just taken over with a copy of it. Also seen briefly after a crash. |
| `store_lost`            | The device was published before, and its store or its MongoDB record is missing or doesn't match.              |
| `store_outdated`        | The store is an old copy, such as a restored backup. Using it would repeat message keys.                       |
| `store_unreadable`      | Wrong key file, damaged store or missing crypto library.                                                       |
| `device_changed`        | The token file holds another Matrix session than the store.                                                    |
| `cross_signing_refused` | The homeserver wants proof before it replaces the account's identity.                                          |
| `no_device`             | The token has no Matrix device.                                                                                |
| `crypto_failed`         | The crypto process stopped or refused an operation. The Gateway opens the store again by itself.               |

### A lost store

The Gateway never replaces a lost device by itself. First check for a volume that wasn't
mounted. A backup of the store doesn't help once the Gateway has run since: it would be
`store_outdated`. To start over:

1. Sign the agent's account in again and put the new token in its token file. Sign the old
   session out.
2. `POST /agents/{id}/encryption/reset`. It refuses a session that already has keys.
3. The state becomes `cross_signing_refused`. Continue below.

People see that the agent's identity changed and should be told why. Messages sent to the old
device can't be read any more.

### Replacing the identity

`POST /agents/{id}/encryption/cross-signing` with `{"password": "…"}` proves the agent's account
to the homeserver and publishes an identity the Gateway holds. The password is used for that
call and not stored. On Synapse with Matrix Authentication Service, approve the reset there
instead; the Gateway tries again every 30 seconds.

### Turning it off and deleting

Turning `encryption` off keeps the store. Room keys that arrive meanwhile are lost, so some
messages may stay unreadable after turning it on again. Deleting the agent erases its store;
sign its Matrix session out too. The same session can't be used again for an agent with encryption.

## Design

The cryptography is [`@matrix-org/matrix-sdk-crypto-nodejs`](https://github.com/matrix-org/matrix-rust-sdk-crypto-nodejs)
0.8.0, the Matrix.org Rust library also behind the rimpo client. Options compared in December 2026:

| Option                             | Cryptography      | Store                              | Cross-signing | Licence    | Maintenance                                           |
| ---------------------------------- | ----------------- | ---------------------------------- | ------------- | ---------- | ----------------------------------------------------- |
| **matrix-sdk-crypto-nodejs 0.8.0** | vodozemac         | Transactional SQLite, encrypted    | Yes           | Apache-2.0 | Matrix.org; released 2026-12-17 with security fixes   |
| matrix-nio 0.26.0                  | vodozemac         | SQLite, one write at a time        | No            | ISC        | Community; one release (July 2026) since October 2024 |
| mautrix 0.21.2                     | libolm            | SQLite or PostgreSQL               | Yes           | MPL-2.0    | Active, but libolm was deprecated in July 2024        |
| vodozemac for Python 0.10.0        | vodozemac         | None; the protocol would be ours   | No            | MIT        | Community                                             |
| matrix-js-sdk in Node.js           | Same Rust library | IndexedDB only, so none in Node.js | Yes           | Apache-2.0 | Matrix.org                                            |

matrix-nio would have avoided Node.js. It was ruled out because without cross-signing it can't
tell a verified device from one the homeserver added, and people's clients would warn about the
agent. Apache-2.0 code can be used in an AGPL-3.0-only project. There is no official Python
package of the Rust library.

`crypto/sidecar.mjs` is a thin process per agent around the library's `OlmMachine`. It talks to the
Gateway over a pipe, gets the key through it and opens no connection. All requests to the
homeserver and all decisions stay in the Gateway, in `encryption.py`.

- **Order of writes.** Each sync first goes through the library, which commits the new keys to
  SQLite with `synchronous = FULL`. Then requests are queued, and the sync position is saved last.
  After a crash the same sync arrives again and duplicates are dropped.
- **One owner.** Both processes hold a lock on the store. A random marker, in the store and in
  MongoDB, changes each time it opens; an older copy has an older marker. The Gateway checks
  it before each sync position and each encryption.
- **Supply chain.** The npm package downloads its native library without checking it. `install.sh`
  turns that script off and compares the library with a hash in `native.sha256`. To update the
  library, change the version and both hashes, and look for advisories first.
