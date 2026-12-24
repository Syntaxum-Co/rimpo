# Roadmap

A box is checked once the behavior has been exercised, not just when the code lands. Builds alone don't count as device validation.

## 1. Foundation

- [x] Review upstream releases and pin the fork and SDK sources.
- [x] Test login, sync, two-way messaging and persistence across reloads in Chromium against Synapse 1.166.0 and Tuwunel 2.1.0.
- [x] Test E2EE in Chromium across two independent sessions, and confirm the homeserver timeline only holds encrypted message events.
- [x] Set up the Tauri 2 wrapper and the GitHub Actions build matrix.
- [x] Test device verification, key backup recovery and authenticated media in Chromium against Synapse 1.166.0.
- [ ] Test Tauri 2 startup on WebView2, WebKitGTK, WKWebView and Android System WebView.
- [x] Store sessions in the platform's secure storage. The Linux app was exercised with a GNOME Keyring; on Windows, macOS and an Android emulator the builds test the store, not the signed-in app. See [ARCHITECTURE.md](ARCHITECTURE.md).

## 2. Agents

- [x] Optional Gateway with agent registration, Matrix identities, an OpenRouter adapter and a report event with a plain-text fallback.
- [x] Run the worker with no client open, against Synapse and Tuwunel, with real MongoDB and Redis and a test transport for the provider.
- [x] Choose between OpenRouter and the direct OpenAI, Anthropic, Qwen and DeepSeek APIs, with per-provider authorization.
- [ ] Test real provider calls with test credentials and approved models.
- [x] Add a send action that warns about external sharing, and render reports from configured accounts.
- [x] Web Agent Manager: create, edit, view history, authorize through the Matrix session.
- [x] Serve the per-room agent directory from the Gateway, authorized per user and room.
- [x] Agent management in the native apps, with any homeserver that [announces its Gateway](gateway/README.md#native-apps). An agent was created, changed and deleted from the Linux app against a real Gateway. Android, Windows and macOS run the same code and have not been tried.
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
- [x] Draw a table and key figures from an agent, readable on a phone and with a screen reader. Exercised in Chromium at phone and desktop sizes, with table roles and names checked; no screen reader was run.
- [x] Let Gateway agents answer with a validated table, with the same data as text for other clients. Exercised by reading the Gateway's messages with the client's own parser, and with a simulated provider.
- [x] Draw bar and line charts in light and dark, each with a summary and a table view. Exercised in Chromium at phone and desktop sizes.
- [x] Show the text instead when an interface is invalid, too large or from an unknown catalog. Exercised with unit tests and in Chromium.
- [x] Save an agent's table as CSV without cells that run as formulas. Exercised with unit tests and in Chromium.

## 6. Files

- [x] Preview a CSV file as a table, in plain and encrypted rooms, without sending it anywhere. Exercised in Chromium at phone and desktop sizes against a local Synapse.
- [x] Ask an agent about a CSV file after confirming what goes to the provider. Exercised in Chromium with a simulated agent, and in the Gateway with a simulated provider; the two were not run together.
- [x] Compute totals and groups in the Gateway, so figures don't come from the model. Exercised with Gateway tests.
- [x] Read Excel (XLSX) files in an isolated process that refuses oversized or malformed files. Exercised with Gateway tests and once inside the read-only Docker image.
- [x] Receive a CSV or XLSX file from an agent, encrypted in encrypted rooms. Exercised with Gateway tests against a local Synapse.

## 7. Work tools

Notices reuse [Hookshot](https://github.com/matrix-org/matrix-hookshot), the existing Matrix bridge. The Gateway is for questions and actions. Reading a connected service without an approval for each call would change a security rule and is still to be decided.

- [x] Receive pull request, CI and issue notices from GitHub and GitLab through Hookshot, with a setup guide. Exercised with Hookshot 7.7.0 and example deliveries, not with real GitHub or GitLab projects.
- [x] Draw those notices as cards when a room administrator trusts the bridge's account. Exercised in Chromium at phone and desktop sizes.
- [x] Show Figma comments and links as cards. More than that waits for a team that needs it. Exercised with example deliveries, not with a real Figma team.
- [x] Connect a service to chosen rooms, with credentials kept in the Gateway, and revoke it. Exercised with Gateway tests; managed through the API, without a screen yet.
- [x] Ask about a GitHub repository with read-only access limited to the connected repositories. Exercised with a simulated GitHub, not the real one. Each call still needs an approval.
- [x] Use tools from an MCP server the operator lists (such as Linear, Jira or Notion), and stop when a tool's definition changes. Exercised with simulated servers, not with Linear, Jira or Notion.

## 8. Actions outside

- [x] Create an issue from a conversation after a single-use approval that shows the exact content. Exercised with a simulated GitHub.
- [x] Refine a Gateway agent's result from its buttons, with the Gateway checking who tapped. Exercised with Gateway tests. Answers written after reading outside text or a file have no buttons.
- [ ] Read a person's Google and Outlook calendars with their own authorization, answering only to them, as a list, a day, a week and a month. Exercised with Gateway tests and in Chromium with simulated services; it still has to be tried with a real Google and Microsoft account. [Calendars](docs/calendar.md) has the contract and the setup.
- [x] Say beside a person's name that they are in a call or in a meeting, or what they wrote themselves. Exercised in Chromium at phone and desktop sizes on a local Synapse, with two people; the call was simulated by its room event and the calendar by a simulated Gateway. [Status](docs/status.md) has the contract.

## 9. Everyday work

Nothing here needs an outside service. Reminders and templates are private to the person.

- [x] Keep messages to oneself in a private, encrypted conversation, first in Direct, on every device, with nothing stored only on one of them. Exercised in Chromium at phone and desktop sizes with two sessions of one account on a local Synapse. A device that isn't verified can't open older notes.
- [x] Set a reminder on a message and find it in Activity when due, on another device too. Exercised in Chromium at phone and desktop sizes on a local Synapse, with two sessions of one account.
- [x] Notify of a reminder on Android with the app closed, and say on the desktop that it has to be open. The alarm has emulator tests; no real phone was used. [Notifications on Android](docs/android-notifications.md) has the limits.
- [x] Ring for a call on Android with the app closed, over the lock too, and say who calls on the desktop while the window is out of sight. Android's side has emulator tests and the page's was exercised in Chromium with calls simulated by their room events; no real phone or call server was used.
- [x] Keep the desktop apps running once their window is closed, with an icon near the clock, or in the Dock on macOS. Exercised in the Linux app with a simulated panel; on Windows and macOS only compiled.
- [x] Show notifications in the Linux and macOS apps, and open the message when one is clicked. Exercised in the Linux app with a simulated notification service; on macOS only type-checked. [Notifications on the desktop](docs/desktop-notifications.md) has the details.
- [x] Turn a message into a task with an owner and a date, readable as text in other Matrix clients. Exercised in Chromium at phone and desktop sizes on a local Synapse, in plain and encrypted rooms. The text was read from the server, not in another client. [Tasks](docs/tasks.md) has the contract.
- [x] List my open tasks across rooms, and drop those from rooms I left. Exercised in Chromium at phone and desktop sizes on a local Synapse. The list can miss old tasks that no rimpo of the person has seen.
- [x] Schedule a message, change or cancel it. Check whether the server has it enabled, and say so when it doesn't. Exercised in Chromium at phone and desktop sizes on a local Synapse with delayed events on, and with its answer changed to off. Not possible in encrypted rooms. [Scheduled messages](docs/scheduled-messages.md) says how to turn it on.
- [x] Create, answer and close a poll, also from another Matrix client and in encrypted rooms. Exercised in Chromium at phone and desktop sizes on a local Synapse. The other client was simulated with events shaped as Element sends them, unencrypted; a real one is still to be tried.
- [x] Save message templates and insert one from the composer without sending it. Exercised in Chromium at phone and desktop sizes on a local Synapse, with two devices changing the list.
- [x] Bring tasks, the agenda, notes and saved messages together in My day, with time kept for tasks, one's own appointments and pages of notes. Exercised in Chromium at phone and desktop sizes on a local Synapse, with two sessions of one account and simulated calendars. No physical phone was used. [My day](docs/my-day.md) has the details.
- [x] Style Markdown in the message field while it is typed, with the text unchanged, and list the rooms after `#`. Exercised in Chromium with a simulated Android keyboard. No physical phone was used.

## 10. Events coming in

Plain notices use Hookshot. The Gateway receives signed events that become cards or start an agent, and treats their content as untrusted. This one mechanism covers signatures, payments, monitoring, forms and automation tools.

- [ ] Post a notice from any tool through a Hookshot webhook, with a guide that covers expiry and leaked addresses. [The guide](docs/webhook-notices-hookshot.md) is written from Hookshot's documentation and source; it still has to be followed on a running Hookshot.
- [x] Accept a signed event for one room, and refuse a wrong signature, an old timestamp or a repeat. Covered by Gateway tests with MongoDB and Redis. [Webhooks](gateway/WEBHOOKS.md) has the contract. The nginx location is still to be tried on a deployment.
- [x] Revoke or rotate a webhook's secret without affecting the others. Covered by Gateway tests with MongoDB and Redis. The screens were exercised in Chromium at phone and desktop sizes.
- [x] Refuse signed events for encrypted rooms. Covered by Gateway tests with MongoDB and Redis.
- [x] Draw an event as a card from a fixed set of fields, with the same content as text. Exercised in Chromium at phone and desktop sizes on a local Synapse, with events sent through the Gateway.
- [x] Start an agent from an event, within its budget and unable to approve its own actions. Exercised on a local Synapse and Gateway with a scripted model. Such a run gets no tools, notes or connections, so it only answers.

## 11. Recurring agents

- [x] Run an agent on a schedule in a chosen room and time zone, checking access and budget on every run. Covered by Gateway tests with MongoDB and Redis, clock changes and several processes included. The screens were exercised in Chromium at phone and desktop sizes. [Schedules](gateway/SCHEDULES.md) has the rules.
- [x] Pause a schedule after repeated failures and tell its owner once. Covered by Gateway tests with a simulated homeserver.
- [x] Collect standup answers and post one summary that names who didn't answer. Exercised on a local Synapse and Gateway with a simulated provider. A real one is still to be tried.
- [x] Summarize what I missed in a room after confirming what goes to the provider, with links to the messages. Covered by Gateway tests, with an encrypted room on a local Synapse. The screens were exercised in Chromium at phone and desktop sizes with a simulated Gateway. The quality of the summaries is still to be judged with a real provider. [Catching up](docs/catch-up.md) has the contract.
- [x] Propose tasks from a meeting transcript, and create only the ones a person confirms. Exercised in the same way as the summaries.
