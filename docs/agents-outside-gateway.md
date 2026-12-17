# Agents outside the Gateway (contract version 1)

The Gateway only serves unencrypted rooms. A bot that runs on its own and handles end-to-end
encryption itself (for example the Agnus role-mailbox bot) can still appear in rimpo as an
agent, get the AI badge on its answers and put buttons under its messages. Everything below
is plain Matrix events, so other clients keep working: they ignore the extra keys and show
the `m.notice` text.

The client code lives in `src/app/features/agents/agentActions.ts` (parsing and limits),
`AgentActionButtons.tsx` (the buttons), `agentSteps.ts` and `AgentStepList.tsx` (the steps of
an answer) and `WithAgentReport.tsx` (re-rendering once encrypted reports and edits are
decrypted).

## Declaration: `com.rimpo.agent` (room state)

The bot sends a state event whose state key is its own Matrix ID:

```json
{
  "version": 1,
  "name": "Agnus",
  "description": "Triage and case follow-up",
  "e2ee": true,
  "provider": "openrouter"
}
```

- The client trusts it only when the sender equals the state key and that account is a joined
  member. `name` is at most 80 characters, `description` at most 300. An unknown `provider` is
  ignored.
- Sending state needs the room's state power level (50, Moderator, in a private room). That is
  what stops a member from declaring themselves an agent: a room admin has to promote the bot.
- Declared agents join the room's agent directory (the Agents tab, "Ask an agent"). In an
  encrypted room only agents with `"e2ee": true` are listed and callable.
- "Ask an agent" sends an ordinary `m.text` with `--<provider> <prompt>` and `m.mentions`
  naming the bot, encrypted like any other message in an encrypted room.

## Buttons: `com.rimpo.agent.actions` (message content key)

```json
"com.rimpo.agent.actions": {"version": 1, "actions": [
  {"id": "resolve", "label": "Resolve", "style": "primary"},
  {"id": "deadline", "label": "Deadline",
   "input": {"type": "date", "label": "New deadline"}}
]}
```

- At most 5 actions. `id` matches `^[a-z0-9][a-z0-9_.-]{0,39}$`, `label` is at most 40
  characters, `style` is `primary`, `secondary` (default) or `critical`.
- `input.type` is `date` (`YYYY-MM-DD`), `text` or `user` (a Matrix ID); the value is trimmed
  and at most 200 characters. Send stays disabled until the value is valid.
- Buttons render only on messages from an agent of the room, read from the latest edit's
  `m.new_content`, and never on redacted messages.

## Tap: `com.rimpo.agent.action` (room event)

```json
{
  "version": 1,
  "action": "deadline",
  "value": "2026-12-20",
  "m.relates_to": { "rel_type": "m.reference", "event_id": "$notice" }
}
```

The client encrypts it in an encrypted room. The bot must re-check everything: who tapped,
that the referenced message is its own and in that room, and what the action may do there.
The client only shapes the request; authorization stays with the bot.

## Answer: an edit

The bot answers by editing its message (`m.replace` with `m.new_content`), carrying the new
state and the buttons that fit it. Any new edit ends the client's wait (spinner and status);
without one the client says the agent has not answered after 20 seconds. On an error the bot
may reply with a normal message instead.

## AI badge: `com.rimpo.agent.report`

The same version 1 report the Gateway posts: `status: "completed"`, a known `provider`, the
`model`, a 64-hex `execution_id` and an `m.reference` to the agent's `m.notice`. The notice
then shows the AI badge and "Provider · model". Send it only for text a model wrote.

## Steps of an answer: `com.rimpo.agent.steps` (message content key)

While an agent works on an answer, it can show the tools it is calling. It posts an `m.notice`
on its first tool call and edits it as the work goes; the answer itself is a separate message.

```json
"com.rimpo.agent.steps": {"version": 1, "state": "running", "steps": [
  {"tool": "dns_records", "label": "DNS: example.com", "status": "done"},
  {"tool": "blocklists", "label": "Listas de bloqueio: example.com", "status": "running"}
]}
```

- `state` and each `status` are `running`, `done` or `failed`. `tool` matches
  `^[a-zA-Z0-9_.-]{1,64}$`; `label` is trimmed and cut at 120 characters. Malformed steps are
  dropped one by one, at most 30 are kept, and a block without valid steps is ignored.
- Read from the latest edit's `m.new_content`, only on messages from an agent of the room, never
  on redacted ones. The client draws the list instead of the notice's text: open while
  `running`, then a one-line summary ("used 3 tools · 1 failed") that opens the list.
- The notice's `body` lists the same steps for other clients. Labels say what a call was about
  (a domain, a case number, a search), never a tool's result; the agent keeps them free of
  private data.

## Direct conversations

An agent may also answer in a direct room (two members, encrypted). It declares itself there
like in any room, so its buttons and steps render, and it decides on its own side whom it
serves and for which rooms; the client does not grant anything by showing a DM.
