# Rimpo

**Your team. Your data. Your rules.**

Rimpo is an open-source, AI-native Matrix client designed for
individuals, entrepreneurs, and organizations that want to
collaborate without giving up control of their data.

Built on the open Matrix protocol, Rimpo aims to bring humans
and AI agents together in a secure, decentralized, and
interoperable workspace.

## The meaning behind Rimpo

The name Rimpo is inspired by the Japanese concept of
隣保 (rinpo), which refers to a community whose members
cooperate, support, and help one another.

This philosophy reflects our vision: a workspace where
humans and artificial intelligence collaborate as teammates,
while preserving their autonomy and independence.

## Our principles

- **Open Source:** transparency and freedom to modify the software.
- **Data Sovereignty:** your infrastructure, your data, your control.
- **Self-Hosted First:** no mandatory dependency on our cloud.
- **Matrix First:** built on an open and interoperable protocol.
- **AI Native:** AI agents as first-class members of your team.
- **Privacy by Design:** privacy is a foundation, not a premium feature.
- **No Vendor Lock-in:** freedom to choose your infrastructure
  and AI providers.

## Our mission

We believe that the future of collaboration should be open,
decentralized, and intelligent.

Rimpo aims to make that future accessible to everyone,
from independent developers to large organizations.

Technology should empower people, not take away their control.

## What works today

The Web client connects to your Matrix homeserver, including Synapse and Tuwunel. It supports regular and encrypted conversations between Matrix users. The optional Agent Gateway lets authorized users request an agent in a room and see its response in the conversation. The Web Agent Manager handles agent configuration, room permissions, and execution history.

The current agent integration sends explicitly authorized prompts in unencrypted rooms to the provider selected for each agent. It supports OpenRouter and direct APIs for OpenAI, Anthropic, Qwen, and DeepSeek. The client discloses this when the user sends a request. The Matrix client works independently of the Gateway. Native verification and remaining agent capabilities are tracked in the [roadmap](ROADMAP.md).

## Self-host the Web client

Rimpo Web is a Docker image that serves the same client and PWA through Nginx. Run it alongside your own Matrix homeserver.

```sh
docker compose up --build
```

The Compose service exposes the client on port 3000. For production, put it behind HTTPS. The homeserver must expose the Matrix Client-Server API and allow requests from your Web origin. On Dokploy, point your domain at port 80 of the Web container.

Set `config.json` before building or mount your configuration read-only at `/app/config.json`. For a managed workspace, set `homeserverList` to your Matrix domain and leave `allowCustomHomeservers` and `allowRegistration` disabled. Your homeserver handles provisioning and SSO.

The [Agent Gateway guide](gateway/README.md) covers the optional Python service, provider credentials, MongoDB, Redis, and the same-origin proxy for Web agent management.

## Build artifacts

Open the [Client builds workflow](https://github.com/Syntaxum-Co/rimpo/actions/workflows/foundation.yml) and download artifacts from a successful run. The workflow runs on pushes, pull requests, and manual dispatch.

| Client  | Build targets                  | Artifacts                                                             |
| ------- | ------------------------------ | --------------------------------------------------------------------- |
| Windows | x86-64                         | NSIS EXE and MSI                                                      |
| macOS   | Apple Silicon and Intel        | A separate DMG for each architecture                                  |
| Linux   | x86-64                         | AppImage and DEB                                                      |
| Android | ARM and x86, 32-bit and 64-bit | Debug-signed APK for testing and release AAB for distribution signing |
| Web/PWA | Linux x86-64 Docker image      | Compressed Docker image archive                                       |

Successful builds of `main` publish the installers and Docker archive as a commit-specific [GitHub pre-release](https://github.com/Syntaxum-Co/rimpo/releases). The same outputs are available as workflow artifacts.

To use the Web build, download the `.tar.gz` from Releases or extract it from the GitHub Actions artifact, then load it with Docker.

```sh
docker load --input rimpo-web.tar.gz
docker run --rm -p 3000:80 rimpo-web:ci
```

The workflow builds artifacts for testing. Platform signing, macOS notarization, store publication, and runtime verification on each target are separate release steps.

## Development

Use the Node.js version in [`.node-version`](.node-version).

```sh
npm ci
npm start
npm run typecheck
npm run check:eslint
```

The development server uses port 1420. For native development, install the [Tauri 2 prerequisites](https://v2.tauri.app/start/prerequisites/) and run `npm run tauri -- dev`. For Android, run `npm run tauri -- android init`, then `python3 scripts/configure-android.py` to install the Rimpo activity, manifest permission and icons. Run `npm run tauri -- android build --debug --apk` for a device test with bundled assets.

On Android, open **Settings → Notifications → Enable** to request the OS permission. Rimpo posts local notifications while the Matrix client is running and receiving events. Delivery after Android suspends or closes Rimpo requires a Matrix push gateway and an Android push transport. The native notification bridge is scoped to the packaged app origin.

See the [architecture](ARCHITECTURE.md), [design guide](docs/design/rimpo-design-guide.md), and [roadmap](ROADMAP.md).

## License and acknowledgments

Rimpo is an independent fork of [Cinny](https://github.com/cinnyapp/cinny). Its native packaging builds on [Cinny Desktop](https://github.com/cinnyapp/cinny-desktop), and its Matrix integration uses the [Matrix JavaScript SDK](https://github.com/matrix-org/matrix-js-sdk). Thanks to their maintainers and contributors.

Rimpo and the Cinny-derived code are available under the [GNU Affero General Public License v3.0 only](LICENSE). Third-party components retain their respective licenses.

---

Built by Syntaxum.
