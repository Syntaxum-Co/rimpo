# Webhooks: events coming in

A webhook is an address where a service outside sends signed events for **one room**. The Gateway
checks the signature, then posts the event as a card, starts one agent, or both. For a plain notice
from a tool that can't sign, see [plain notices with Hookshot](../docs/webhook-notices-hookshot.md).

The signature is version `v1` of
[Standard Webhooks](https://github.com/standard-webhooks/standard-webhooks/blob/main/spec/standard-webhooks.md),
so its libraries work as they are. The signature formats of GitHub, Stripe and others are not
accepted. A small script of yours can check theirs and send the event signed for the Gateway.

## Turn it on

1. Make the key that seals the webhooks' secrets, and keep it out of the database's backups:

   ```bash
   (umask 077; openssl rand -hex 32 > webhook-key)
   sudo chown 65532:65532 webhook-key
   ```

2. Set `RIMPO_WEBHOOK_KEY_FILE` to that file, and `RIMPO_WEBHOOK_URL` to where the Gateway is
   reached from outside, for example `https://chat.example.org/rimpo-gateway`. They go together,
   and the address needs HTTPS outside loopback.
3. Add [`compose.webhooks.yaml`](compose.webhooks.yaml). It also mounts an nginx location that
   forwards `/rimpo-gateway/v1/hooks/` and nothing else of the Gateway.

Without the two settings there are no webhooks, and the app doesn't show the section.

## Create, rotate, revoke

In the app: Agents → Manage agents → an agent → **Webhooks**. Or through the API, under
`/v1/workspace` with an administrator's Matrix session, or under `/v1` with the operator's token:

| Request                      | Body                                                  | Answer                                                 |
| ---------------------------- | ----------------------------------------------------- | ------------------------------------------------------ |
| `GET /webhooks`              |                                                       | All of them, without secrets                           |
| `POST /webhooks`             | `name`, `room_id`, `agent_id`, `does`, `instructions` | 201 with `address` and `secret`                        |
| `POST /webhooks/{id}/rotate` | `{"keep_previous": true}` or `false`                  | 200 with the new `secret`; 409 if it changed meanwhile |
| `DELETE /webhooks/{id}`      |                                                       | 204                                                    |

```json
{
  "name": "Billing",
  "room_id": "!operations:example.org",
  "agent_id": "helper",
  "does": "post_and_start",
  "instructions": "Say why the payment failed and what to do next."
}
```

- `name` (up to 60 characters) is shown on every card, as where it comes from.
- `agent_id` is the agent whose account posts. It has to be on and in the room.
- `does` is `post` (a card), `start` (the agent answers, without a card) or `post_and_start` (the
  agent answers the card). The last two need `instructions` (up to 1,000 characters), and the
  agent must be [allowed to share that room](README.md#registering-agents-through-the-api) with
  its provider.
- Nothing of this can be edited. Create another webhook and revoke the old one.
- There can be 100 webhooks. Deleting an agent deletes its own.

**The secret is shown once**, in the answers to creating and rotating.

- **Rotating** with `keep_previous: true` keeps the secret that was current for one hour, to
  change the service without losing events. An older one ends at once. Use `false` when the secret
  leaked.
- **Revoking** takes effect on the next request, and also ends runs that are waiting.

Knowing only the address allows nothing: without a valid signature, a request isn't even counted.

Creating, rotating and revoking go to the [administrators' audit log](AUTONOMOUS_TOOLS.md) with the
name and room, never the secret or the instructions.

## Send an event

`POST` to the address with `Content-Type: application/json` and three headers:

| Header              | Value                                                                                                       |
| ------------------- | ----------------------------------------------------------------------------------------------------------- |
| `webhook-id`        | The event's own ID: up to 255 printable ASCII characters, without spaces or `.`. Keep it when you try again |
| `webhook-timestamp` | Now, in seconds since 1970. At most 5 minutes from the Gateway's clock                                      |
| `webhook-signature` | `v1,` and the base64 of HMAC-SHA256. Several can be given, separated by spaces                              |

What is signed is `{webhook-id}.{webhook-timestamp}.{body}`, with the exact bytes of the body. The
key is what follows `whsec_` in the secret, decoded from base64.

### The body

```json
{
  "version": 1,
  "title": "Northwind’s card was declined",
  "status": "failed",
  "facts": [
    { "label": "Invoice", "value": "INV-2041" },
    { "label": "Amount", "value": "€ 1,240.00" }
  ],
  "link": "https://pay.example.org/invoices/2041",
  "time": "2026-12-22T09:30:00Z"
}
```

| Field     | Rule                                                                                  |
| --------- | ------------------------------------------------------------------------------------- |
| `version` | `1`                                                                                   |
| `title`   | Required. Up to 200 characters                                                        |
| `status`  | `done`, `attention`, `failed` or `waiting`                                            |
| `facts`   | Up to 8, each with a `label` (up to 40 characters) and a `value` (up to 200), as text |
| `link`    | One `https` address without user name or password, up to 2,048 characters             |
| `time`    | When it happened, in RFC 3339 with a time zone                                        |

Any other field is refused. Text is one line: line breaks become spaces, and characters that a
screen wouldn't show or that reverse the text are removed. There is no HTML or Markdown, and
nothing in an event notifies or mentions anyone.

### With curl and openssl

```bash
ADDRESS='https://chat.example.org/rimpo-gateway/v1/hooks/…'
SECRET='whsec_…'
BODY='{"version":1,"title":"Nightly backup finished","status":"done"}'

ID="backup-$(date +%s)"
NOW=$(date +%s)
KEY=$(printf %s "${SECRET#whsec_}" | openssl base64 -d -A | od -An -v -tx1 | tr -d ' \n')
SIGNATURE=$(printf %s "$ID.$NOW.$BODY" |
  openssl dgst -sha256 -mac HMAC -macopt "hexkey:$KEY" -binary | openssl base64 -A)

curl "$ADDRESS" --data-binary "$BODY" \
  -H 'Content-Type: application/json' \
  -H "webhook-id: $ID" -H "webhook-timestamp: $NOW" -H "webhook-signature: v1,$SIGNATURE"
```

The key is in `openssl`'s arguments while it runs, where other users of the same machine can see
it. On a shared machine use Python.

### With Python

```python
import base64, hashlib, hmac, json, os, time, urllib.request, uuid

address, secret = os.environ["WEBHOOK_ADDRESS"], os.environ["WEBHOOK_SECRET"]
body = json.dumps({"version": 1, "title": "Nightly backup finished", "status": "done"}).encode()

message_id, now = f"backup-{uuid.uuid4()}", str(int(time.time()))
key = base64.b64decode(secret.removeprefix("whsec_"))
signed = f"{message_id}.{now}.".encode() + body
signature = base64.b64encode(hmac.new(key, signed, hashlib.sha256).digest()).decode()

request = urllib.request.Request(address, body, {
    "Content-Type": "application/json",
    "webhook-id": message_id,
    "webhook-timestamp": now,
    "webhook-signature": f"v1,{signature}",
})
print(urllib.request.urlopen(request).status)
```

### Answers

| Status        | Meaning                                                                       | Try again?                      |
| ------------- | ----------------------------------------------------------------------------- | ------------------------------- |
| 202           | Accepted: the card was posted, and a run was queued if the webhook starts one |                                 |
| 200           | This ID was already accepted. Nothing was done again                          |                                 |
| 401           | Not accepted. Always the same answer, also for an address that doesn't exist  | After fixing the signature      |
| 403           | The webhook can't be used now. Its page in the app says why                   | After an administrator fixes it |
| 408, 413, 415 | The body took over 10 seconds, has over 32 KiB, or isn't `application/json`   | No                              |
| 409           | The same event is being processed                                             | Yes, after `Retry-After`        |
| 422           | The event breaks a rule; `problems` says which                                | After fixing the event          |
| 429           | Over 30 events in a minute on this webhook                                    | Yes, after `Retry-After`        |
| 503           | The homeserver didn't answer                                                  | Yes, after `Retry-After`        |

A refused event doesn't use up its ID. The Gateway's log says why a signature wasn't accepted for
a webhook that exists.

IDs are remembered for 7 days in MongoDB, across restarts and simultaneous deliveries. If the
Gateway stops in the middle of a delivery, the same ID can be sent again after 2 minutes. The card
then goes out under the same Matrix transaction ID, so the homeserver doesn't post it twice while
it still remembers that ID.

## When it is refused

These are checked when creating the webhook, again for each event, and for a run also before the
provider is called and before the answer is posted:

- **The room is encrypted.** Webhooks never work there, not even with an agent that serves
  [encrypted rooms](ENCRYPTED_ROOMS.md): the event arrives and waits in the clear. A room that
  becomes encrypted stops receiving events, for good.
- The agent is off, its account can't sign in or isn't the configured one, or it isn't in the room.
- To start the agent: the room isn't set to be shared with the agent's provider, or the provider
  isn't configured.

## Cards

The event is an `m.notice` whose text has everything the card has, for any Matrix client. The card
comes from the key `com.rimpo.event`:

```json
{
  "msgtype": "m.notice",
  "body": "Billing · Failed · Northwind’s card was declined\nInvoice: INV-2041\n…",
  "m.mentions": {},
  "com.rimpo.event": { "version": 1, "source": "Billing", "title": "…", "status": "failed" }
}
```

Anyone in a room could send that key, so rimpo draws the card only for accounts that the room
[trusts](../docs/integrations-hookshot.md#trust-the-account-in-rimpo), as it does for work notices.
The webhook's page in the app offers to trust the agent's account to those who may. Anything out of
the contract is shown as text. The link names the host that it really opens.

## Runs that an event starts

The model gets the administrator's instructions, and the event as JSON marked as untrusted data.
Nobody is there to approve anything, so the rule is the most restrictive one:

- The run has **no tools at all**: no autonomous tools, connections, GitHub issues, network, other
  agents, room notes, buttons or interfaces. The model is asked once, and its answer is text.
- It can't ask for an approval, nor use one that was given. The approval step itself refuses
  requesters that aren't people.
- Someone in the room who wants more can answer the agent. That is a new request, by that person,
  with their permissions and approvals.
- It counts against the agent's daily limit. Over the limit, the card is still posted and the run
  ends as `rate_limited`.
- The answer replies to the card, or says which webhook started it.
- The event goes to the agent's AI provider. An event can still mislead a model into writing
  something wrong, so treat the answer like any text from outside.

The Gateway never opens an address found in an event.

## What is stored

| Where                | What                                                                                                  | For how long               |
| -------------------- | ----------------------------------------------------------------------------------------------------- | -------------------------- |
| `webhooks` (MongoDB) | Name, room, agent, instructions, who created it, time of the last event, last problem, sealed secrets | Until revoked              |
| `webhook_deliveries` | A SHA-256 of the webhook and event ID, and its state. Nothing of the event                            | 7 days                     |
| `executions`         | For a run: its state, and the event until the run starts                                              | Like other runs            |
| Redis                | The number of events per minute                                                                       | 2 minutes                  |
| The room             | The card and the answer                                                                               | As the homeserver keeps it |

A signature can only be checked with the secret itself, so a hash of it isn't enough. The secrets
are sealed with AES-256-GCM, using a key derived (HKDF-SHA256) from the key file and bound to the
webhook's ID. A copy of the database alone doesn't reveal them. Like the Gateway's other keys, the
key is only in a file and never in MongoDB. It is separate from the one for encrypted rooms, so that
either can be replaced alone.

If the key file is lost or replaced, every webhook refuses its events. The list says so
(`secret_ready: false`), and a new secret for each one solves it.
