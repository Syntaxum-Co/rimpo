<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="public/rimpo-logo-dark.svg">
    <img src="public/rimpo-logo.svg" alt="Rimpo" width="260">
  </picture>
</p>

<p align="center">
  A Matrix client for teams that want to work with AI agents and keep their data on their own servers.
</p>

<p align="center">
  <a href="https://github.com/Syntaxum-Co/rimpo/actions/workflows/foundation.yml"><img src="https://github.com/Syntaxum-Co/rimpo/actions/workflows/foundation.yml/badge.svg?branch=main" alt="Client builds"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-AGPL--3.0--only-182C38" alt="License: AGPL-3.0-only"></a>
  <a href="https://matrix.org"><img src="https://img.shields.io/badge/protocol-Matrix-287D67" alt="Built on Matrix"></a>
</p>

<p align="center">
  <a href="https://github.com/Syntaxum-Co/rimpo/releases/latest"><img src="https://img.shields.io/badge/Download-latest%20build-287D67?style=for-the-badge" alt="Download the latest build"></a>
</p>

<p align="center">
  <a href="#download">Download</a> ·
  <a href="#self-hosting">Self-hosting</a> ·
  <a href="gateway/README.md">Agent Gateway</a> ·
  <a href="#development">Development</a> ·
  <a href="ROADMAP.md">Roadmap</a>
</p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/workspace-dark.png">
  <img src="docs/screenshots/workspace-light.png" alt="Rimpo showing a workspace space with rooms, a team conversation and an AI agent reply">
</picture>

## About

Rimpo is a fork of [Cinny](https://github.com/cinnyapp/cinny) that runs on the web, Windows, macOS, Linux and Android. It talks to any Matrix homeserver, so you can point it at your own Synapse or Tuwunel and nothing goes through us.

On top of a regular Matrix client, Rimpo adds an optional Agent Gateway. You give an agent a Matrix account, choose which rooms and people may use it and which AI provider it calls. People in those rooms can then ask it for help the same way they'd ask a colleague. Without the Gateway, Rimpo is still a complete Matrix client.

The name comes from 隣保 (_rinpo_), the Japanese word for neighbors who look out for each other.

## What works today

- Regular and end-to-end encrypted conversations, spaces and direct messages, against Synapse and Tuwunel.
- A web/PWA build served by Nginx, plus native builds for Windows, macOS, Linux and Android.
- Agents through the Gateway in unencrypted rooms, using OpenRouter or the OpenAI, Anthropic, Qwen and DeepSeek APIs directly.
- Agent replies show up as normal messages, with a small card saying which agent, provider and model produced them.
- A web Agent Manager for creating agents, granting room access and reviewing recent runs.
- Before a prompt is sent, the client says which provider will receive it. The Gateway checks permissions again on its side.

Agents in encrypted rooms, device verification in the native apps and the rest are tracked in the [roadmap](ROADMAP.md).

## Self-hosting

The web client is a Docker image that serves the app and PWA through Nginx. Run it next to your Matrix homeserver:

```sh
docker compose up --build
```

The client is then available on port 3000. In production, put it behind HTTPS. Your homeserver needs to expose the Client-Server API and accept requests from the client's origin. On Dokploy, point your domain at port 80 of the web container.

Edit `config.json` before building, or mount your own read-only at `/app/config.json`. For a company workspace, set `homeserverList` to your Matrix domain and leave `allowCustomHomeservers` and `allowRegistration` off. Your homeserver handles accounts and SSO.

To add agents, follow the [Agent Gateway guide](gateway/README.md). It covers the Python service, provider keys, MongoDB, Redis and the same-origin proxy used by the Agent Manager. Agents can build, validate and reuse sandboxed Python tools through the [autonomous tools SDK](gateway/AUTONOMOUS_TOOLS.md).

## Download

The newest build of `main` is always on the [latest release](https://github.com/Syntaxum-Co/rimpo/releases/latest). It's updated every time the build and tests pass, and the links below always point to the current files.

| Platform              | Download                                                                                                                                                                                                            |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Windows (x64)         | [Installer (.exe)](https://github.com/Syntaxum-Co/rimpo/releases/latest/download/rimpo-windows-x64-setup.exe) · [MSI](https://github.com/Syntaxum-Co/rimpo/releases/latest/download/rimpo-windows-x64.msi)          |
| macOS (Apple Silicon) | [rimpo-macos-apple-silicon.dmg](https://github.com/Syntaxum-Co/rimpo/releases/latest/download/rimpo-macos-apple-silicon.dmg)                                                                                        |
| macOS (Intel)         | [rimpo-macos-intel.dmg](https://github.com/Syntaxum-Co/rimpo/releases/latest/download/rimpo-macos-intel.dmg)                                                                                                        |
| Linux (x86-64)        | [AppImage](https://github.com/Syntaxum-Co/rimpo/releases/latest/download/rimpo-linux-x86_64.AppImage) · [Debian/Ubuntu (.deb)](https://github.com/Syntaxum-Co/rimpo/releases/latest/download/rimpo-linux-amd64.deb) |
| Android               | [ARM64 APK](https://github.com/Syntaxum-Co/rimpo/releases/latest/download/rimpo-android-arm64.apk) · [AAB for store signing](https://github.com/Syntaxum-Co/rimpo/releases/latest/download/rimpo-android.aab)       |
| Web/PWA               | [Docker image (.tar.gz)](https://github.com/Syntaxum-Co/rimpo/releases/latest/download/rimpo-web-docker-amd64.tar.gz)                                                                                               |

To run the web build from the release:

```sh
docker load --input rimpo-web-docker-amd64.tar.gz
docker run --rm -p 3000:80 rimpo-web:ci
```

These are test builds. Windows SmartScreen and macOS Gatekeeper may warn because the desktop installers are unsigned. Use the ARM64 APK on most Android phones. [32-bit ARM](https://github.com/Syntaxum-Co/rimpo/releases/latest/download/rimpo-android-armv7.apk), [x86](https://github.com/Syntaxum-Co/rimpo/releases/latest/download/rimpo-android-x86.apk), and [x86_64](https://github.com/Syntaxum-Co/rimpo/releases/latest/download/rimpo-android-x86_64.apk) APKs are also available. Android installs them from outside the Play Store, and each build installs over the previous one because they share a test signing key.

## Development

Use the Node.js version in [`.node-version`](.node-version).

```sh
npm ci
npm start            # dev server on http://localhost:1420
npm run typecheck
npm run check:eslint
```

For the desktop app, install the [Tauri 2 prerequisites](https://v2.tauri.app/start/prerequisites/) and run `npm run tauri -- dev`.

For Android:

```sh
npm run tauri -- android init
python3 scripts/configure-android.py   # Rimpo activity, permissions and icons
npm run tauri -- android build --debug --apk
```

On phones (screens up to 750 px wide, which includes the Android app) Rimpo shows its own phone UI: Rooms, Direct, Activity and My day tabs at the bottom, Agents from the header, and settings from your avatar. System back closes the top sheet, then the current screen, and leaves the app from the Rooms tab. The [phone design spec](docs/design/phone-ui-spec.md) describes each screen. To list and manage Gateway agents from the Android app, set `agentManager.gatewayUrl` in `config.json` to the Gateway's public proxy base and allow the app's origin on the Gateway, as the [Gateway README](gateway/README.md#native-apps) explains.

Voice and video calls on phones work like a huddle: start one from the phone icon in a room, see who is in a room's call and join it from the banner, and keep using the app while it runs from the green bar at the top. Calls use Element Call and need your homeserver to advertise a LiveKit service (`org.matrix.msc4143.rtc_foci` in `/.well-known/matrix/client`); without it the call buttons don't show. [HACKING.md](HACKING.md#phone-call-smoke-test) describes a local call stack.

Notifications on Android are turned on from **Settings → Notifications**. They also come while the app is closed, over the app's own connection to your homeserver; no push provider is involved. See [Notifications on Android](docs/android-notifications.md) for how it works and its limits.

The [architecture notes](ARCHITECTURE.md) explain how the client, Gateway and agent events fit together. The [design guide](docs/design/rimpo-design-guide.md) has the colors, type and layout rules.

## Contributing

Issues and pull requests are welcome. Please read [CONTRIBUTING.md](CONTRIBUTING.md) and [AGENTS.md](AGENTS.md) for the project's conventions. Before opening a PR, run `npm run typecheck` and `npm run check:eslint`.

## License and credits

Rimpo is an independent fork of [Cinny](https://github.com/cinnyapp/cinny). The native apps build on [Cinny Desktop](https://github.com/cinnyapp/cinny-desktop), and the Matrix side uses the [Matrix JavaScript SDK](https://github.com/matrix-org/matrix-js-sdk). Thanks to everyone who maintains and contributes to those projects.

Rimpo, including the code derived from Cinny, is licensed under the [GNU Affero General Public License v3.0 only](LICENSE). Third-party components keep their own licenses.

Made by [Syntaxum](https://github.com/Syntaxum-Co).
