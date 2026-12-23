# Schedules: agents that run by the clock

A schedule runs one agent in **one room**, on chosen days at a time of day in a time zone. It either
gives the agent something to write, or collects a **standup**: it asks the room a question, waits
for the answers and posts one summary that names who didn't answer.

There is nothing to turn on. Schedules need the same as any request to an agent: the agent is on
and in the room, and the room is
[set to be shared with its provider](README.md#registering-agents-through-the-api).

## Create, resume, delete

In the app: Agents → Manage agents → an agent → **Schedules**. Or through the API, under
`/v1/workspace` with an administrator's Matrix session, or under `/v1` with the operator's token:

| Request                       | Body       | Answer                                                            |
| ----------------------------- | ---------- | ----------------------------------------------------------------- |
| `GET /schedules`              |            | All of them, with the next time and what came of the last run     |
| `POST /schedules`             | A schedule | 201; 422 with the reason if it couldn't run now                   |
| `POST /schedules/{id}/resume` |            | 200; 422 with the reason if it still can't run, 409 if not paused |
| `DELETE /schedules/{id}`      |            | 204                                                               |

```json
{
  "name": "Standup",
  "room_id": "!operations:example.org",
  "agent_id": "helper",
  "does": "standup",
  "days": ["mon", "tue", "wed", "thu", "fri"],
  "time": "09:00",
  "time_zone": "America/Sao_Paulo",
  "language": "pt-BR",
  "question": "What did you finish, what comes next, and is anything in your way?",
  "people": [],
  "answer_minutes": 60
}
```

- `name` (up to 60 characters) is shown in the room.
- `days` are any of `mon` to `sun`; `time` is `HH:MM`; `time_zone` is an IANA name. There is no cron
  syntax, and at most one run a day per schedule.
- `language` is one of the app's: `de`, `en` (the default), `es`, `et`, `fr`, `it`, `ja`, `ko`,
  `pt-BR`, `ru` or `zh-CN`. The app sends the one it is in. It is the language of what the Gateway
  itself writes in the room: how to answer and where answers go, who answered and who didn't, what
  started a run, and the message about a pause. What the agent writes follows the instructions, and a
  summary the language of the answers. The texts are in `rimpo_gateway/schedule_texts.py`.
- `does` is `run`, with `instructions` (up to 1,000 characters), or `standup`, with a `question` (up
  to 500).
- For a standup, `people` are the up to 50 who are asked. Empty means everyone in the room.
  `answer_minutes` is 30, 60, 120, 240 or 480.
- Nothing of this can be edited. Create another schedule and delete the old one.
- There can be 100 schedules. Deleting an agent deletes its own.

Creating, resuming and deleting go to the [administrators' audit log](AUTONOMOUS_TOOLS.md) with the
name and room, never the instructions, the question or who is asked.

## When it runs

- **Time zones.** The time of day stays the same all year. A time that the clocks skip in spring runs
  once, as much later as they jumped: 02:30 becomes 03:30. A time that they repeat in autumn runs
  once, the first time.
- **After downtime.** A run that is up to **15 minutes** late still happens. A later one is skipped
  and never made up for; the schedule says so and goes on with its next time. It doesn't count as a
  failure.
- **Several Gateway processes.** Each run has an ID made from the schedule and the moment it was due,
  which MongoDB accepts once, whoever tries. The run is stored before the schedule moves on, so a
  crash in between neither loses nor repeats it. A run that was cut short while the agent was writing
  isn't repeated, as with any request; after 30 minutes it counts as a failure.
- Runs share the queue with the requests of people. One that waits there for 10 minutes expires.

The Gateway needs time zone data. The `tzdata` package in `requirements.txt` also has the older names
that some browsers still use, such as `Asia/Calcutta`, which many systems leave out.

## When it is refused

These are checked when creating or resuming a schedule, again at each run, right before anything goes
to the provider, and before each message is posted:

- The agent is off, its account can't sign in or isn't the configured one, or it isn't in the room.
- The room isn't set to be shared with the agent's provider, or the provider isn't configured.
- **The room is encrypted.** As with [webhooks](WEBHOOKS.md#when-it-is-refused), schedules never work
  there, not even with an agent that serves [encrypted rooms](ENCRYPTED_ROOMS.md): the instructions
  are kept in the clear, and answers would have to be opened by a run that nobody asked for. A room
  that becomes encrypted ends its schedules' runs, for good.
- The agent's daily limit is used up. Each run counts as one request.

## What a run may do

Nobody is there to approve anything, so the rule is the one for
[runs that an event starts](WEBHOOKS.md#runs-that-an-event-starts): **no tools at all**, no notes,
connections, other agents or interfaces. The model is asked once and its answer is text. The run's
sender is `schedule:<id>`, not a person, and the approval step refuses it. The model gets the
instructions with the day and time, and nothing of what was said in the room.

## Failures

After **3 failures in a row** the schedule is paused. A run that ends well starts the count again. An
agent that is off isn't a failure: its schedules wait and go on when it is on again.

The reason is in the schedule's page in the app, with **Resume**, which checks first whether what was
wrong still is. The next run is then the next time that is due.

Whoever created the schedule is told once, by the agent's account, with a message that mentions them:

1. in a conversation that has only the two of them, if there already is one;
2. otherwise in the schedule's room, if they are in it.

The Gateway never creates a room for this and never uses another room with more people. The message
has the schedule's name and where to look, never the reason, the instructions or any answer. If
neither place can be used (the agent was removed from the room, its account can't sign in, the room
became encrypted, or the operator's token created the schedule), only the app shows it. A message
that a homeserver failure held up is tried again for an hour, under the same Matrix transaction ID.

## Standups

1. **The question** is posted at the set time and mentions who is asked. It says until when answers
   count, and that they go to the agent's AI provider. The request to the provider is reserved from
   the daily limit now, so nobody answers for nothing.
2. **Answers** are what those people write in the question's thread, or as a reply to it, until the
   time is up. Several messages from one person are one answer.
3. **The summary** replies to the question. First it says who answered and who didn't, then what the
   model wrote.

**Who is asked** is settled when the question is posted: the chosen people who are in the room, or
all of its members, up to 50. Bots are left out: this Gateway's agents, accounts that
[declare themselves agents](../docs/agents-outside-gateway.md) in the room, and accounts the room
[trusts for work notices](../docs/integrations-hookshot.md#trust-the-account-in-rimpo). Another bot
that does neither counts as a person, unless people are chosen.

**Who didn't answer** is worked out by the Gateway from the room's messages, never by the model, and
stands above the model's text, so that no answer can talk its way into the list.

| What happens                     | Result                                                                                   |
| -------------------------------- | ---------------------------------------------------------------------------------------- |
| An answer is edited              | It counts as it reads when the summary is made                                           |
| An answer is deleted             | It doesn't count                                                                         |
| Someone leaves the room          | They aren't named as missing. What they had answered stays                               |
| Someone joins after the question | They weren't asked, and what they write isn't used                                       |
| Nobody answers                   | The summary says so. Nothing goes to the provider, and it isn't a failure                |
| Only a file is sent              | It counts as an answer. The model is told that there was a file, not its name or content |
| The provider fails               | The lists are posted without a summary, and it counts as a failure                       |
| Consent ends before the summary  | Nothing is posted or sent to the provider, and it counts as a failure                    |
| The schedule is deleted          | Nothing more is posted                                                                   |

**Consent is the room's.** Everyone who is asked can answer, also those who may not call the agent
themselves, and the question tells them where their answer goes. Answers reach the model as JSON
marked as untrusted data, at most 2,000 characters a person. They can still mislead it into writing
something wrong, so the thread stays the reference.

**After a restart** a standup goes on where it was, in any process. Each step is held by one process
for up to 5 minutes. A repeated question or summary goes out under the same Matrix transaction ID, so
the homeserver doesn't post it twice. The provider is only asked again if the Gateway stopped while
it was writing, and that counts as another request. A summary is posted up to 12 hours late, and not
at all after that.

## What is stored

| Where                 | What                                                                                   | For how long               |
| --------------------- | -------------------------------------------------------------------------------------- | -------------------------- |
| `schedules` (MongoDB) | What was chosen, who created it, the next time, the last problem and failures in a row | Until deleted              |
| `executions`          | For each run: its state and usage. The instructions until it starts                    | Like other runs            |
| `executions`          | For a standup under way: who was asked, and the summary between writing and posting it | Until it ends              |
| The room              | The question, the answers and the summary                                              | As the homeserver keeps it |

Answers are never stored by the Gateway. It reads them from the room when the time is up.
