# Agents outside the Gateway (contract version 1)

The Gateway serves encrypted rooms only for agents with [encryption enabled](../gateway/ENCRYPTED_ROOMS.md). A bot that runs on its own and handles end-to-end
encryption itself (for example a bot that triages a team's mailbox) can still appear in rimpo as an
agent, get the AI badge on its answers and put buttons under its messages. Everything below
is plain Matrix events, so other clients keep working: they ignore the extra keys and show
the `m.notice` text.

The client code lives in `src/app/features/agents/agentActions.ts` (parsing and limits),
`AgentActionButtons.tsx` (the buttons), `agentSteps.ts` and `AgentStepList.tsx` (the steps of
an answer), `agentUi.ts` and `AgentSurface.tsx` (interfaces an agent builds) and
`WithAgentReport.tsx` (re-rendering once encrypted reports and edits are decrypted).

## Declaration: `com.rimpo.agent` (room state)

The bot sends a state event whose state key is its own Matrix ID:

```json
{
  "version": 1,
  "name": "Triage",
  "description": "Triage and case follow-up",
  "e2ee": true,
  "provider": "openrouter",
  "files": false
}
```

- The client trusts it only when the sender equals the state key and that account is a joined
  member. `name` is at most 80 characters, `description` at most 300. An unknown `provider` is
  ignored.
- Sending state needs the room's state power level (50, Moderator, in a private room). That is
  what stops a member from declaring themselves an agent: a room admin has to promote the bot.
- Declared agents join the room's agent directory (the Agents tab, "Ask an agent"). In an
  encrypted room only agents with `"e2ee": true` are listed and callable. The Gateway's
  directory answers with the same `e2ee` flag for its own agents, so they need no declaration.
- "Ask an agent" sends an ordinary `m.text` with `--<provider> <prompt>` and `m.mentions`
  naming the bot, encrypted like any other message in an encrypted room.
- `"files": true` says that the agent answers questions about CSV and XLSX files. rimpo then offers
  it in a reply to one, says there what goes to the provider, and adds `com.rimpo.agent.file`
  (version 1) to the message, with the file's event ID. Read a file only when that ID is also the
  one the message replies to. See [the Gateway's version](../gateway/FILES.md#asking).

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

The Gateway posts one such notice, already `done`, before an answer that used tools or other
agents. Its labels name the tool or agent, never what was asked or returned; rimpo shows the
Gateway's own actions in the reader's language.

## Interfaces an agent builds: `com.rimpo.agent.ui` (A2UI 1.0)

An agent can answer with a small interface instead of text: a card with a list, figures and
buttons. The format is [A2UI](https://a2ui.org) 1.0 (Google, Apache-2.0), a declarative UI
protocol made for models to write: a flat list of components that name their children by id,
plus a data model. UI is data, not code. rimpo draws it from its own components and never runs
anything the agent sends.

The message carries one A2UI `createSurface` message with the components and the data model
inline; its `body` is the same content as text, which other clients show:

```json
"com.rimpo.agent.ui": {"version": "1.0", "createSurface": {
  "surfaceId": "overview-1",
  "catalogId": "https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json",
  "components": [
    {"id": "root", "component": "Card", "child": "col"},
    {"id": "col", "component": "Column", "children": ["title", "rows", "ask"]},
    {"id": "title", "component": "Text", "text": "### Your cases"},
    {"id": "rows", "component": "List", "children": {"componentId": "row", "path": "/teams"}},
    {"id": "row", "component": "Row", "justify": "spaceBetween",
     "children": ["team", "open"]},
    {"id": "team", "component": "Text", "text": {"@path": "name"}},
    {"id": "open", "component": "Text", "text": {"@path": "open"}, "variant": "caption"},
    {"id": "ask", "component": "Button", "variant": "primary", "child": "ask_label",
     "action": {"event": {"name": "ask", "context": {"prompt": "Which cases are late?"}}}},
    {"id": "ask_label", "component": "Text", "text": "Late cases"}
  ],
  "dataModel": {"teams": [{"name": "Legal", "open": 3}, {"name": "Finance", "open": 0}]}
}}
```

- Catalog: the A2UI basic catalog, of which rimpo draws `Text` (`variant` `body` or `caption`;
  a leading `#` makes a heading and `**…**` bold), `Icon` (the basic catalog names rimpo has an
  icon for), `Row`, `Column`, `List`, `Card`, `Divider` and `Button`. `weight`, `justify`,
  `align` and `direction` work as in A2UI. Other components (images, video, form fields) are
  left out, so a surface never loads anything from outside.
- Data: `{"@path": "/json/pointer"}` bindings and list templates (`{"componentId", "path"}`),
  with relative paths inside a template. Function calls are not supported; a value that does
  not resolve leaves its component out.
- Limits: 100 components, 200 drawn nodes, depth 12, 50 template items, text cut at 1000
  characters. Ids match `^[A-Za-z0-9_.:-]{1,64}$`. A surface whose `root` cannot be drawn is
  ignored and the `body` shows. Read from the latest edit's `m.new_content`, only on messages
  from an agent of the room, never on redacted ones; an edit replaces the whole surface.
- A `Button` needs an `event` action whose `name` matches `^[a-z0-9][a-z0-9_.-]{0,39}$`; its
  `context` keeps at most 10 scalar values. A tap sends `com.rimpo.agent.action` referencing
  the message, with the A2UI renderer-to-agent action inside:

```json
{
  "version": 1,
  "action": "ask",
  "com.rimpo.agent.ui": {
    "version": "1.0",
    "action": {
      "name": "ask",
      "surfaceId": "overview-1",
      "sourceComponentId": "ask",
      "timestamp": "2026-12-17T10:00:00.000Z",
      "context": { "prompt": "Which cases are late?" }
    }
  },
  "m.relates_to": { "rel_type": "m.reference", "event_id": "$card" }
}
```

As with buttons, the agent re-checks who tapped and what the action may do there.

### Tables, figures and charts: rimpo's own catalog

With `"catalogId": "urn:rimpo:a2ui:work:1"` a surface can also use `Table`, `Stats`, `Chart` and
`Source`, next to the components above. The agent sends data and rimpo draws it: nothing here
carries colors, sizes, HTML or formulas.

```json
"com.rimpo.agent.ui": {"version": "1.0", "createSurface": {
  "surfaceId": "orders-q3",
  "catalogId": "urn:rimpo:a2ui:work:1",
  "components": [
    {"id": "root", "component": "Column", "children": ["intro", "stats", "chart", "table", "src"]},
    {"id": "intro", "component": "Text", "text": "September was the best month."},
    {"id": "stats", "component": "Stats", "items": [
      {"label": "Orders", "value": 158, "change": "+12% on Q2", "trend": "up"},
      {"label": "Revenue", "value": "48210.5", "currency": "BRL"}]},
    {"id": "chart", "component": "Chart", "kind": "bar", "title": "Orders per month",
     "summary": "Orders grew every month, from 42 to 61.",
     "labels": ["Jul", "Aug", "Sep"],
     "series": [{"label": "Orders", "values": [42, 55, 61]}]},
    {"id": "table", "component": "Table", "title": "By region",
     "columns": [{"label": "Region"}, {"label": "Orders", "type": "number"},
                 {"label": "Share", "type": "number", "unit": "%"}],
     "rows": [["South", 90, 57], ["North", 68, 43]]},
    {"id": "src", "component": "Source", "label": "orders.csv, 158 rows"}
  ]
}}
```

| Component | Fields                                                                                                    | Limits                                                 |
| --------- | --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| `Table`   | `title`?, `columns` of `{label, type?, unit?, currency?}`, `rows` as lists of cells                       | 8 columns, 50 rows, cells cut at 200 characters        |
| `Stats`   | `items` of `{label, value, unit?, currency?, change?, trend?}`                                            | 6 items                                                |
| `Chart`   | `kind` `bar` or `line`, `title`, `summary`, `labels`, `series` of `{label, values}`, `unit`?, `currency`? | 6 series; 24 labels in a bar chart, 60 in a line chart |
| `Source`  | `label`: where the data comes from                                                                        | 120 characters                                         |

- `type` is `text` (default) or `number`. A cell is text, a number, a boolean or `null` (empty).
  A number column keeps numbers as numbers, within ±10^15, so rimpo writes them the reader's way.
- Matrix refuses events that hold fractional numbers (`M_BAD_JSON`), so a fraction is written as a
  plain decimal string matching `^-?\d+\.\d+$`, such as `"48210.5"`, never with an exponent. rimpo
  reads it as a number in number columns, the `value` of `Stats` and the `values` of a `Chart`; any
  other string there is malformed. In a text column it stays text.
- `unit` is a short suffix (up to 12 characters, such as `%` or `ms`), `currency` an ISO 4217
  code; not both. `trend` is `up`, `down` or `flat`: a direction, not a judgment.
- Every row has as many cells as there are columns, and every series as many values as there are
  labels; a missing value is `null`. `rows`, `items`, `labels`, `values` and `series` may be a
  `{"@path": ...}` binding.
- Titles, summaries and labels are text up to 120, 300 and 60 characters, and `change` up to 60. `summary` says what the
  chart shows, for people who don't see it.
- At most 2 charts and 4 of these components in a surface, and 32 KB for the whole surface.
- In this catalog a component that is unknown, malformed or over a limit makes rimpo show the
  `body` instead of the whole surface, so data is never missing without a word. Clients that
  don't know the catalog show the `body` too. The `body` carries the same data as text.

**How the agent knows.** rimpo's messages in a room with an agent, and every "Ask an agent"
request, carry A2UI renderer capabilities:

```json
"com.rimpo.agent.ui.capabilities": {
  "1.0": {"supportedCatalogIds": [
    "https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json",
    "urn:rimpo:a2ui:work:1"
  ]}
}
```

An agent should send a surface only in answer to a message that carries them, and always with
the text `body`, since others in the room may use another client.

The Gateway's agents answer this way too: a text, then tables, figures or charts, then the source.
They do so when the request carries capabilities for `1.0`, whichever catalogs it lists, because
the `body` has the same data. Up to 3 `Button`s can follow, whose `ask` event has the context
`{"prompt": ...}`. The Gateway takes the prompt from the answer it published, never from the tap, and
answers with a new message in reply to the tapped one. See
[Answers with data](../gateway/README.md#answers-with-data).

## Direct conversations

An agent may also answer in a direct room (two members, encrypted). It declares itself there
like in any room, so its buttons and steps render, and it decides on its own side whom it
serves and for which rooms; the client does not grant anything by showing a DM.
