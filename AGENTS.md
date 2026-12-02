# rimpo conventions

- Read ARCHITECTURE.md and ROADMAP.md. Keep upstream references, the AGPL-3.0-only license and attributions intact.
- Reuse Cinny's flows and the Matrix SDK APIs. Keep platform adaptations and optional integrations behind their own modules. Use TypeScript in the client, Pydantic for validation in the Gateway, and versioned contracts for events.
- Authorization and limit decisions belong on the server. Redact tokens, sensitive parameters and private content from logs. Never commit secret files.
- Use the Node version in .node-version, `npm ci`, `npm run typecheck`, `npm run check:eslint` and `npm run build`. Build the wrapper with Cargo using the lockfile. Format changed files with the project's tools.
- Write down which environments, artifacts and Matrix flows were exercised. Keep build, integration test and on-device validation apart.
- Documentation is written in English.
