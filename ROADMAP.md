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
