# rimpo conventions

- Read ARCHITECTURE.md and ROADMAP.md. Keep upstream references, the AGPL-3.0-only license and attributions intact.
- Reuse Cinny's flows and the Matrix SDK APIs. Keep platform adaptations and optional integrations behind their own modules. Use TypeScript in the client, Pydantic for validation in the Gateway, and versioned contracts for events.
- Authorization and limit decisions belong on the server. Redact tokens, sensitive parameters and private content from logs. Never commit secret files.
- Use the Node version in .node-version, `npm ci`, `npm run typecheck`, `npm run check:eslint` and `npm run build`. Build the wrapper with Cargo using the lockfile. Format changed files with the project's tools.
- Write down which environments, artifacts and Matrix flows were exercised. Keep build, integration test and on-device validation apart.
- Any change to a screen follows docs/design/ux-guide.md; go through its checklist before merging.
- Documentation is written in English.
- Commits carry only the repository owner's name: set `git config user.name` and `user.email` to the identity of the owner's existing commits (`git log --author="Natan Dias"`) before the first commit. Agents and AI tools are never the author or committer, and add no `Co-Authored-By`, session link or "Generated with" line to commits or pull requests.
- Name branches `<type>/<short-description>` in lowercase English with hyphens, after what the change does: `feat/language-picker` for a feature, `fix/room-list-scroll` for a correction, and likewise `docs/`, `refactor/`, `test/`, `ci/`, `chore/`. No generated or random names. Delete the branch once it is merged.
