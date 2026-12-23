# Catching up

An agent of the Gateway can read for one person: summarize what they missed in a room, or find the tasks in a meeting transcript. The code is in `gateway/rimpo_gateway/reading/` and `src/app/features/agents/reading/`.

## Who sees the result

Only the person who asked. The request and the answer go over the Gateway's workspace API, with the person's Matrix session, and nothing is posted in the room. A Matrix message can't do this: everyone in the room receives it, and a direct room with the agent would keep a copy of one room's messages in another.

What this choice doesn't give:

- Other members aren't told that someone had the room's messages read. The room's consent to the provider, which an administrator gives for the room, is what allows it.
- The administrators of the Gateway see that a run happened: the agent, the person, the room, the time and the usage. They don't see what was read or answered.
- The answer is only in the memory of the app that asked. It is gone after a reload, and isn't on the person's other devices.
- The provider receives the text, under its own terms.

## Two steps

Nothing goes to a provider in the first step. It answers with what would be sent, and the app shows that with a button that names the provider. The second step sends exactly that.

All requests are `POST` under `/v1/workspace/rooms/{room}/reading`, with the person's Matrix access token. Unknown fields are refused.

| Request       | Body                                            | Answer                                                                            |
| ------------- | ----------------------------------------------- | --------------------------------------------------------------------------------- |
| `/missed`     | `agent` (Matrix ID), `since` (event ID)         | `id`, `provider`, `messages`, `first_ts`, `last_ts`, `limited`, `left_out`, `cut` |
| `/transcript` | `agent`, `text`, `day` (the day of the meeting) | `id`, `provider`, `lines`, `characters`                                           |
| `/{id}/send`  | `language`, and `text` again for a transcript   | `provider`, `model`, `unsourced`, and `messages` with `points`, or `tasks`        |

Every answer has `"version": 1`. A point is `{"text", "sources": [{"event_id", "sender", "ts"}]}`. A task is `{"title", "owner", "owner_said", "due", "passages": [{"line", "text"}]}`.

`id` is null when nothing was missed. Otherwise it is a confirmation: for one person, room, agent and provider, good for one use and for 10 minutes. A person has one at a time. The Gateway keeps the IDs of the messages that were counted, or a hash of the transcript, and never their text. A message that arrives after the count isn't sent, and an edited request can't add one.

| Status | Meaning                                                                           |
| ------ | --------------------------------------------------------------------------------- |
| 401    | No valid Matrix session.                                                          |
| 403    | This person can't call this agent here.                                           |
| 404    | The confirmation is unknown, used or expired.                                     |
| 409    | The agent's provider or model changed, or this isn't the text that was confirmed. |
| 413    | Too long.                                                                         |
| 422    | Not valid, a position that isn't in the room, or nothing to read.                 |
| 429    | The person's daily limit for the agent.                                           |
| 502    | The homeserver or the provider failed, or the answer couldn't be used.            |
| 503    | Too many readings at once.                                                        |

## What the Gateway checks

Both steps check the same things as a message to the agent: the agent is enabled and in the room, the person is a member and an allowed sender, the room shares with this provider, and the encryption rules. The second step counts against the same daily limit as a message.

`since` is the app's word for where the person was. The Gateway only accepts an event of this room that the person can read. The messages are then read twice, with the person's session and with the agent's account, and only those that both can read are sent. The others are counted in `left_out`.

The text is untrusted. It goes to the model as numbered pieces of JSON, in a call without tools, and the instructions say that it is quoted material. A message can still influence the wording of a summary. It can't make the agent act, add a link, or reach anything that wasn't sent.

The model names pieces by number. The Gateway turns the numbers into messages and passages, and drops what names none (`unsourced`). The app shows the words as plain text and only makes links from `sources`. An owner is a member of the room whose name was said in the transcript and fits nobody else; agents aren't owners. A date is kept only when the words it was given in are in the passage, and it falls between the meeting and three years later.

## Limits

| What                  | Limit                                                 |
| --------------------- | ----------------------------------------------------- |
| Messages in a summary | 200, and 60,000 characters in total, the newest first |
| One message           | Its first 2,000 characters                            |
| Events looked at      | 800                                                   |
| A transcript          | 100,000 characters, and 200,000 bytes                 |
| Answers               | 8 points, 20 tasks, 4 sources each                    |
| Time                  | 45 seconds, 4 readings at once                        |
| Counting              | 4 at once, and one for each person                    |

`limited` and `cut` say that a limit was reached, and the app says it before anything is sent. Only text is read: images, files and voice messages aren't.

## Transcripts

The app reads the transcript and sends its text, for a file on the device and for a file or message in the room alike. The Gateway therefore checks that the person may call the agent, not where the text came from. WebVTT, SRT and plain text are understood. The proposals are only proposals: the app creates the ones that are ticked, as the person, as ordinary [tasks](tasks.md) that reply to the transcript's message when it has one.

## Encrypted rooms

Only an agent with [its own encrypted device](../gateway/ENCRYPTED_ROOMS.md) reads there, and it decrypts what it was given keys for. Messages from before it joined are usually left out, and so are messages that weren't encrypted. The text leaves the end-to-end encryption, as with any question to an agent. Where no agent can do this, the app doesn't offer it, and the room's information says why when it lists an agent.

## In the agent directory

`GET /v1/workspace/rooms/{room}/agents` has `"reads": true` for agents of this Gateway. Agents outside the Gateway don't have it, and aren't offered.
