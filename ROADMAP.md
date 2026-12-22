# Roadmap

A box is checked once the behavior has been exercised, not just when the code lands. Builds alone don't count as device validation.

## 1. Foundation

- [x] Review upstream releases and pin the fork and SDK sources.
- [x] Test login, sync, two-way messaging and persistence across reloads in Chromium against Synapse 1.166.0 and Tuwunel 2.1.0.
- [x] Test E2EE in Chromium across two independent sessions, and confirm the homeserver timeline only holds encrypted message events.
- [x] Set up the Tauri 2 wrapper and the GitHub Actions build matrix.
- [x] Test device verification, key backup recovery and authenticated media in Chromium against Synapse 1.166.0.
- [ ] Test Tauri 2 startup on WebView2, WebKitGTK, WKWebView and Android System WebView.
- [ ] Store sessions in the platform's secure storage.

## 2. Agents

- [x] Optional Gateway with agent registration, Matrix identities, an OpenRouter adapter and a report event with a plain-text fallback.
- [x] Run the worker with no client open, against Synapse and Tuwunel, with real MongoDB and Redis and a test transport for the provider.
- [x] Choose between OpenRouter and the direct OpenAI, Anthropic, Qwen and DeepSeek APIs, with per-provider authorization.
- [ ] Test real provider calls with test credentials and approved models.
- [x] Add a send action that warns about external sharing, and render reports from configured accounts.
- [x] Web Agent Manager: create, edit, view history, authorize through the Matrix session.
- [x] Serve the per-room agent directory from the Gateway, authorized per user and room.
- [ ] Agent management in the native apps.
- [x] A durable agent session for encrypted rooms, off by default. Exercised against Synapse, MongoDB and Redis with matrix-js-sdk clients, across restarts and crashes, with a scripted provider.
- [x] List Gateway agents in encrypted rooms in the client, and manage their encryption from it. Exercised in desktop Chromium against the Gateway, Synapse, MongoDB and Redis with a scripted provider; the phone layout with a simulated Gateway.
- [ ] Exercise encryption management in the native apps, and the operator states that need a damaged or lost store from the client.

## 3. Orchestration

- [x] Exercise agent-authored Python tools, regression-tested revisions, rollback and approved reuse across SDK sessions.
- [ ] Exercise autonomous tool approval and reuse across real Matrix sessions and live providers.
- [x] Expose approved tools through MCP and authorize every invocation. Exercised with the official MCP client against Synapse, MongoDB and Redis.
- [x] Let approved tools read JSON from hosts the operator lists, with every call approved on its own. Exercised with real MongoDB and Redis, a fake homeserver, a scripted provider and a fake service; the HTTPS client was also run once against a public host.
- [ ] Give tools capabilities that change something outside, such as sending data to a service.
- [x] Server-checked, single-use approvals for tool calls over MCP, and an audit log. Exercised through the API with MongoDB, Redis and Synapse.
- [x] Review approvals and the audit log from the client. Exercised on phone and desktop layouts in Chromium with a simulated Gateway.
- [x] Delegation with linked runs, a depth limit, repeated-agent detection, expiry and a shared budget. Exercised with real MongoDB and Redis, a fake homeserver and a scripted provider.
- [x] Bounded agent memory per room, off by default. Exercised the same way.
- [x] Show delegation and tool calls of Gateway agents in the room timeline, before the answer. Exercised with real MongoDB and Redis, a fake homeserver and a scripted provider.
- [x] Show requests to approve tool calls in the room timeline and answer them there. The Gateway side was exercised with real MongoDB and Redis and a fake homeserver, the client on phone and desktop layouts in Chromium with Synapse and a simulated Gateway.
- [x] Test retries, concurrency, expiry, budget limits and approval attempts without permission, with real MongoDB and Redis and a fake homeserver.

## 4. Distribution

- Mobile navigation, notifications, cost dashboard, builds, security review and documentation.
- Check the Nginx image and PWA, EXE/MSI, AppImage/DEB, DMG for arm64 and x64, and APK/AAB.
- On every platform, install the artifact and test sign-in, messaging, session persistence, files and E2EE before calling it done.

## 5. Visual answers

Agents answer with data and rimpo draws it from its own components. No agent HTML or scripts run in the client, and the message's text stays useful in other Matrix clients. Charts and tables extend the A2UI interfaces rimpo already draws ([contract](docs/agents-outside-gateway.md)).

- [x] Draw A2UI 1.0 interfaces from agents outside the Gateway. Exercised with a bot in an encrypted direct room on a local Synapse, phone and desktop layouts in Chromium.
- [ ] Draw a table and key figures from an agent, readable on a phone and with a screen reader.
- [ ] Let Gateway agents answer with a validated table, with the same data as text for other clients.
- [ ] Draw bar and line charts in light and dark, each with a summary and a table view.
- [ ] Show the text instead when an interface is invalid, too large or from an unknown catalog.
- [ ] Save an agent's table as CSV without cells that run as formulas.

## 6. Files

- [ ] Preview a CSV file as a table, in plain and encrypted rooms, without sending it anywhere.
- [ ] Ask an agent about a CSV file after confirming what goes to the provider.
- [ ] Compute totals and groups in the Gateway, so figures don't come from the model.
- [ ] Read Excel (XLSX) files in an isolated process that refuses oversized or malformed files.
- [ ] Receive a CSV or XLSX file from an agent, encrypted in encrypted rooms.

## 7. Work tools

Notices reuse [Hookshot](https://github.com/matrix-org/matrix-hookshot), the existing Matrix bridge. The Gateway is for questions and actions. Reading a connected service without an approval for each call would change a security rule and is still to be decided.

- [ ] Receive pull request, CI and issue notices from GitHub and GitLab through Hookshot, with a setup guide.
- [ ] Draw those notices as cards when a room administrator trusts the bridge's account.
- [ ] Show Figma comments and links as cards. More than that waits for a team that needs it.
- [ ] Connect a service to chosen rooms, with credentials kept in the Gateway, and revoke it.
- [ ] Ask about a GitHub repository with read-only access limited to the connected repositories.
- [ ] Use tools from an MCP server the operator lists (such as Linear, Jira or Notion), and stop when a tool's definition changes.

## 8. Actions outside

- [ ] Create an issue from a conversation after a single-use approval that shows the exact content.
- [ ] Refine a Gateway agent's result from its buttons, with the Gateway checking who tapped.
- [ ] Read a person's calendar with their own authorization, answering only to them. For Google, plan on its Calendar MCP server: check its rules for outside AI agents, announced for February 2027, before starting.

## 9. Everyday work

Nothing here needs an outside service. Reminders and templates are private to the person.

- [ ] Set a reminder on a message and find it in Activity when due, on another device too.
- [ ] Say that a reminder can't notify while the app is closed, where that is the case.
- [ ] Turn a message into a task with an owner and a date, readable as text in other Matrix clients.
- [ ] List my open tasks across rooms, and drop those from rooms I left.
- [ ] Schedule a message, change or cancel it, and hide the option when the server doesn't support it.
- [ ] Create, answer and close a poll, also from another Matrix client and in encrypted rooms.
- [ ] Save message templates and insert one from the composer without sending it.

## 10. Events coming in

Plain notices use Hookshot. The Gateway receives signed events that become cards or start an agent, and treats their content as untrusted. This one mechanism covers signatures, payments, monitoring, forms and automation tools.

- [ ] Post a notice from any tool through a Hookshot webhook, with a guide that covers expiry and leaked addresses.
- [ ] Accept a signed event for one room, and refuse a wrong signature, an old timestamp or a repeat.
- [ ] Revoke or rotate a webhook's secret without affecting the others.
- [ ] Refuse signed events for encrypted rooms.
- [ ] Draw an event as a card from a fixed set of fields, with the same content as text.
- [ ] Start an agent from an event, within its budget and unable to approve its own actions.

## 11. Recurring agents

- [ ] Run an agent on a schedule in a chosen room and time zone, checking access and budget on every run.
- [ ] Pause a schedule after repeated failures and tell its owner once.
- [ ] Collect standup answers and post one summary that names who didn't answer.
- [ ] Summarize what I missed in a room after confirming what goes to the provider, with links to the messages.
- [ ] Propose tasks from a meeting transcript, and create only the ones a person confirms.

## 12. Business tools

Each one waits for a team that uses it. Questions go through MCP servers the operator lists.

- [ ] Connect a service with a person's own authorization, and answer in private when the room may see less than they do.
- [ ] Send a document for signature after a single-use approval that shows the file, signers and order, and post when it is signed.
- [ ] Ask a CRM about a customer with the asker's own permissions.
- [ ] Answer a question from a database with queries the operator wrote and a read-only account.
- [ ] Show new support conversations as cards, without customer data beyond what the room needs.
- [ ] Approve a GitHub deployment as the linked GitHub reviewer, never as the Gateway.

Not planned: WhatsApp through unofficial clients, which its terms forbid; moving money or issuing invoices from chat; queries written by the model.

## 13. Court notices (Brazil)

Needs a legal review, and permission to use the source commercially, before it is offered to anyone.

- [ ] Find new publications in the national court gazette (DJEN) for a lawyer's registration, each with its source link.
- [ ] Propose a deadline with the rule used, and record it only after a lawyer confirms.
- [ ] Warn when a check fails or is late, so silence is never read as "nothing new".
