# Android and Phone Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the desktop-derived mobile UI with a dedicated phone UI that follows Android conventions, backed by a Gateway the native app can reach.

**Architecture:** Gateway gains a user-scoped agent directory and path-scoped CORS. The client gets a `phone/` UI tree (chrome components, screens, pure data helpers) selected when `ScreenSize.Mobile`, plus a small Android bridge in `MainActivity.kt` for system bars, haptics and insets. Back navigation uses browser history entries, which Tauri's Android activity already maps to the system back button.

**Tech Stack:** FastAPI + Pydantic + pytest (Gateway); React 18, TypeScript, folds, vanilla-extract, Jotai, matrix-js-sdk 41.7, Lucide via `src/app/icons`, Vitest (new) for pure logic, Python Playwright for phone smoke; Kotlin in `src-tauri/android-overlay/MainActivity.kt`.

**Spec:** `docs/superpowers/specs/2026-12-02-android-mobile-redesign-design.md` (mockups in `docs/design/mockups/`).

## Global Constraints

- All work on branch `feature/phone-ui`; merge to `main` only after Task 16. Never push partial work to `main`.
- Phone UI renders when `useScreenSizeContext() === ScreenSize.Mobile` (width ≤ 750 px). Tablet and desktop layouts must not change.
- Icons only from `src/app/icons/index.ts` (Lucide, stroke 1.75). Add missing glyphs there. No second icon library, no emoji as UI icons.
- Colors from `src/colors.css.ts` / design guide: petrol `#182C38` chrome in both themes, action `#287D67` light / `#8AD3B8` dark, muted username palette from `src/index.css`.
- Sizes: top app bar 64 dp, title 18 sp medium; bottom nav 64 dp + inset, active pill 64 × 32 dp; FAB 56 dp radius 16; sheets top radius 28; list rows 72 dp, avatars 48 dp (rooms: 12 dp radius square, people: circle); timeline avatar 36 dp; touch targets ≥ 48 dp; spacing grid 4 dp; control radius 8–12 dp.
- Transitions ~250 ms standard easing; push slides from right, sheets slide up, tabs crossfade.
- Copy in English, sentence case, no emoji, no exclamation-style copy. Never show "DecryptionError" or raw Matrix errors; undecryptable previews read "Encrypted message".
- No hover-only affordances, underlined links, page footers, centered desktop cards, purple gradients or glass effects on phone screens.
- Gateway: authorization stays server-side; never log bearer tokens; admin CLI API (`/v1/agents...`) never gets CORS headers.
- Docs in English. Commit messages without AI attribution trailers.
- Before each commit: `npm run typecheck`, `npm run check:eslint`, `npx prettier --check` on changed files; Gateway: `python -m pytest` in `gateway/`.

## Review Focus

1. **Remembered space no longer exists** (user left it, or first launch): the switcher falls back to the most recently active space, else "Direct messages"; never an empty broken screen. Test in Task 4.
2. **Account with no spaces at all**: Conversations shows "Other rooms" and "Direct messages" entries and the rooms still appear. Test in Task 4.
3. **Native app with no `gatewayUrl` or an unreachable Gateway**: Agents tab falls back to the static `agents` config and shows an inline "Agent directory unavailable" row, no thrown error, no retry storm (one retry on focus). Test in Task 3 and Task 12.
4. **Back with a sheet open on top of a pushed screen**: first back closes only the sheet, second pops the screen, back on the Conversations tab root leaves the app. Test in Task 6 (scenario) and Task 16 smoke.
5. **Keyboard open while messages arrive**: composer stays directly above the keyboard and the timeline stays pinned to the bottom if it was at the bottom. Test in Task 11 smoke and on-device checklist.

---

### Task 1: Gateway user-scoped agent directory

The spec's `GET /v1/workspace/agents` collides with the existing workspace-admin list route (`agents` router mounted at `/v1/workspace`). Use `GET /v1/workspace/directory/agents` instead and update the spec line in the same commit.

**Files:**

- Modify: `gateway/rimpo_gateway/models.py` (add model after `RoomAgentSummary`)
- Modify: `gateway/rimpo_gateway/app.py` (new route next to `room_agents`)
- Modify: `gateway/rimpo_gateway/integrations.py` (add `joined_rooms`)
- Modify: `docs/superpowers/specs/2026-12-02-android-mobile-redesign-design.md` (endpoint path and camelCase fields)
- Test: `gateway/tests/test_gateway.py`

**Interfaces:**

- Produces: `class AgentDirectoryEntry(BaseModel)`: `id: AgentId`, `name: str`, `matrixUserId: MatrixId`, `description: str`, `provider: ProviderId`, `model: str`, `roomIds: list[RoomId]` (sorted).
- Produces: `Matrix.joined_rooms(self) -> set[str]` (GET `/_matrix/client/v3/joined_rooms` with the caller's token).
- Produces: route `GET /v1/workspace/directory/agents` → `list[AgentDirectoryEntry]`, auth via `matrix_session`.

- [ ] **Step 1: Create the branch** — `git switch -c feature/phone-ui`.
- [ ] **Step 2: Write the failing test** `test_user_directory_lists_only_callable_agents_per_room`, modeled on `test_room_directory_enforces_matrix_membership_and_sender_policy` (same mock transport style). Fixture: agent allowed for `ALICE` in `ROOM` and `ROOM2`, a disabled agent, an agent whose provider isn't configured. Matrix mock: Alice joined `ROOM`, `ROOM2`, `ROOM3`; `ROOM2` encrypted; agent joined in `ROOM` and `ROOM2`. Assert:
  - invalid token → 401;
  - `"bot"` (agent account) → `[]`;
  - `"alice"` → exactly one entry with `roomIds == [ROOM]`, `description` and `model` from the fixture;
  - after removing the agent from `ROOM` members → `[]`.
- [ ] **Step 3: Run** `cd gateway && python -m pytest tests/test_gateway.py -k user_directory -v` → FAIL (404).
- [ ] **Step 4: Implement** `joined_rooms`, the model and the route. Reuse the per-room checks from `room_agents` (enabled, provider configured, `share_with_provider == provider`, caller in `allowed_senders`, room plaintext, both joined). Only query rooms that appear in some candidate agent's policy and in the caller's joined rooms. Map Matrix/httpx errors to 502 like `room_agents`.
- [ ] **Step 5: Run** the test → PASS; run full `python -m pytest` → PASS.
- [ ] **Step 6: Commit** `feat(gateway): add a user-scoped agent directory`.

### Task 2: Gateway CORS for the workspace API

**Files:**

- Create: `gateway/rimpo_gateway/cors.py`
- Modify: `gateway/rimpo_gateway/app.py` (register middleware, read env in `lifespan`)
- Modify: `gateway/README.md` (new "Native apps" section: `RIMPO_GATEWAY_ALLOWED_ORIGINS`, `agentManager.gatewayUrl`, nginx proxy already forwards `OPTIONS`)
- Test: `gateway/tests/test_gateway.py`

**Interfaces:**

- Produces: `class WorkspaceCors` ASGI middleware, constructor `WorkspaceCors(app, allowed_origins: Callable[[], frozenset[str]])`. Applies only to paths starting with `/v1/workspace/`. Preflight (`OPTIONS` with `Origin` + `Access-Control-Request-Method`) from an allowed origin → 204 with `Access-Control-Allow-Origin: <origin>`, `Access-Control-Allow-Methods: GET, PUT`, `Access-Control-Allow-Headers: Authorization, Content-Type`, `Access-Control-Max-Age: 600`, `Vary: Origin`. Unknown origin → preflight 403, no CORS headers. Actual responses get `Access-Control-Allow-Origin` + `Vary: Origin` only for allowed origins. Never `Access-Control-Allow-Credentials`.
- Produces: env `RIMPO_GATEWAY_ALLOWED_ORIGINS` (comma-separated, exact origins); default `https://tauri.localhost,tauri://localhost`. Stored as `app.state.allowed_origins: frozenset[str]`.

- [ ] **Step 1: Write failing tests** `test_workspace_cors_allows_only_listed_origins` and `test_admin_api_never_sends_cors_headers`:
  - preflight to `/v1/workspace/directory/agents` with `Origin: https://tauri.localhost` → 204 and the headers above;
  - same with `Origin: https://evil.example` → 403, no `access-control-allow-origin`;
  - preflight and GET to `/v1/agents` with the allowed origin → no `access-control-allow-origin` header;
  - a real GET to the workspace route from the allowed origin carries `access-control-allow-origin: https://tauri.localhost` even on 401.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** the middleware and default/env parsing (strip, drop empties, reject `*` with a startup `ValueError`).
- [ ] **Step 4: Run** full gateway suite → PASS.
- [ ] **Step 5: Commit** `feat(gateway): allow native app origins on the workspace API`.

### Task 3: Client access to the Gateway from native builds (+ Vitest)

**Files:**

- Create: `vitest.config.ts` (node environment, `include: ['src/**/*.test.ts']`, no Vite app plugins)
- Modify: `package.json` (devDependency `vitest`, script `"test": "vitest run"`); `package-lock.json`
- Create: `src/app/features/agents/gatewayEndpoint.ts`, `src/app/features/agents/gatewayEndpoint.test.ts`
- Modify: `src/app/features/agents/agentManagerApi.ts`, `src/app/hooks/useClientConfig.ts`, every caller of `agentManagerAvailable` / `requestWorkspaceGateway` / `requestAgentManager` (find with grep)
- Modify: `.github/workflows/foundation.yml` web job: add `- run: npm test` after eslint

**Interfaces:**

- Produces: `type AgentManagerConfig = { homeserverUrl: string; gatewayUrl?: string }` (in `useClientConfig.ts`, replaces the inline type).
- Produces: `workspaceGatewayBase(config: AgentManagerConfig | undefined, homeserverUrl: string, runtime: { tauri: boolean; protocol: string; hostname: string }): string | undefined` — returns `'/rimpo-gateway/v1/workspace'` on a secure web origin, `${gatewayUrl without trailing slash}/v1/workspace` under Tauri when `gatewayUrl` is `https:`; `undefined` if the homeserver doesn't match `config.homeserverUrl`, or no usable base.
- Produces: `agentManagerAvailable(mx, config?: AgentManagerConfig): boolean` and `requestWorkspaceGateway<T>(mx, config: AgentManagerConfig, path, options?)` (fetch `mode: 'cors'` when the base is absolute, `'same-origin'` otherwise; keep `credentials: 'omit'`, `redirect: 'error'`, `cache: 'no-store'`).
- Produces: `type AgentDirectoryEntry = { id: string; name: string; matrixUserId: string; description: string; provider: ProviderId; model: string; roomIds: string[] }` and `fetchAgentDirectory(mx, config): Promise<AgentDirectoryEntry[]>` (path `/directory/agents`).

- [ ] **Step 1: Install Vitest** (`npm install -D vitest`), add config and script.
- [ ] **Step 2: Write failing tests** in `gatewayEndpoint.test.ts`:
  - web https origin + matching homeserver → `'/rimpo-gateway/v1/workspace'`;
  - Tauri + `gatewayUrl: 'https://chat.example.com/rimpo-gateway/'` → `'https://chat.example.com/rimpo-gateway/v1/workspace'`;
  - Tauri without `gatewayUrl` → `undefined`;
  - Tauri with `gatewayUrl: 'http://chat.example.com/x'` → `undefined`;
  - homeserver mismatch → `undefined`;
  - web on `http://example.com` (not loopback) → `undefined`.
- [ ] **Step 3: Run** `npm test` → FAIL.
- [ ] **Step 4: Implement** `gatewayEndpoint.ts`, refactor `agentManagerApi.ts` to use it, update callers to pass the config object.
- [ ] **Step 5: Run** `npm test`, typecheck, eslint → PASS.
- [ ] **Step 6: Commit** `feat: reach the workspace Gateway from native builds`.

### Task 4: Phone data helpers (pure, tested)

**Files:**

- Create: `src/app/pages/client/phone/data/spaces.ts` + `spaces.test.ts`
- Create: `src/app/pages/client/phone/data/preview.ts` + `preview.test.ts`
- Create: `src/app/pages/client/phone/data/agents.ts` + `agents.test.ts`

**Interfaces:**

- Produces (`spaces.ts`):
  - `type SpaceEntry = { kind: 'space'; spaceId: string } | { kind: 'direct' } | { kind: 'other' }`
  - `type SpaceGraph = { topLevelSpaces: string[]; children: ReadonlyMap<string, readonly string[]>; isSpace: (roomId: string) => boolean }`
  - `roomsInSpace(spaceId: string, graph: SpaceGraph): Set<string>` — rooms in the space and all subspaces, flattened, cycle-safe, spaces themselves excluded.
  - `listEntries(graph: SpaceGraph, rooms: readonly string[], directs: ReadonlySet<string>): SpaceEntry[]` — one per top-level space, then `direct`, then `other` only if some non-direct room is in no space.
  - `roomsForEntry(entry: SpaceEntry, graph, rooms, directs): string[]`
  - `resolveEntry(saved: SpaceEntry | undefined, entries: SpaceEntry[], activity: (spaceId: string) => number): SpaceEntry`
  - `entryKey(entry: SpaceEntry): string` (for persistence: `space:<id>`, `direct`, `other`)
- Produces (`preview.ts`): `type PreviewInput = { kind: 'text' | 'notice' | 'emote' | 'image' | 'video' | 'audio' | 'file' | 'encrypted' | 'undecryptable' | 'other'; body?: string; senderId: string; senderName: string; ownUserId: string; isDirect: boolean }`; `previewText(input: PreviewInput): string`.
- Produces (`agents.ts`): `agentsForRooms(agents: AgentDirectoryEntry[], rooms: ReadonlySet<string>): Array<AgentDirectoryEntry & { roomIdsHere: string[] }>` sorted by name.

- [ ] **Step 1: Write failing tests**:
  - `roomsInSpace`: nested subspace rooms included; a cycle A→B→A terminates; space ids excluded.
  - `listEntries`: two spaces + DMs + orphan room → `[space A, space B, direct, other]`; **no spaces** → `[direct, other]` (Review Focus 2); no orphan rooms → no `other`.
  - `resolveEntry`: saved space still present → it; **saved space gone** → the space with highest `activity`; no spaces → `direct` (Review Focus 1).
  - `previewText`: `undecryptable` and `encrypted` → `'Encrypted message'` (never the body); text in a room from someone else → `'Marcus: deploy is out'` (first name of `senderName`); own text → `'You: hello'`; text in a DM from the other person → body only; image → `'Marcus: Photo'`; file → `'Marcus: File'`; body longer than 140 chars truncated with `…`; newlines collapsed to spaces.
  - `agentsForRooms`: agent with rooms in and out of the set → included with only `roomIdsHere` in the set; agent with none → excluded.
- [ ] **Step 2: Run** `npm test` → FAIL.
- [ ] **Step 3: Implement** the three modules (no matrix-js-sdk imports; screens adapt SDK objects to these inputs).
- [ ] **Step 4: Run** `npm test` → PASS.
- [ ] **Step 5: Commit** `feat: add phone data helpers for spaces, previews and agents`.

### Task 5: Android bridge for system bars, haptics, insets and keyboard

**Files:**

- Modify: `src-tauri/android-overlay/MainActivity.kt`
- Modify: `scripts/configure-android.py` (set `android:windowSoftInputMode="adjustResize"` on the main activity in `AndroidManifest.xml`, idempotent)
- Create: `src/app/plugins/android/ui.ts` + `ui.test.ts`
- Modify: `src/index.css` (phone-only rules under `.phone-ui`)

**Interfaces:**

- Produces (Kotlin): web message listener `rimpoAndroidUi`, same origin/main-frame guard as `rimpoAndroidNotifications`. Messages (JSON strings): `{"type":"bars","navColor":"#RRGGBB","navLightIcons":true|false}` → status bar icons always light, navigation bar color and icon appearance via `WindowInsetsControllerCompat`; `{"type":"haptic","kind":"tick"|"confirm"}` → `performHapticFeedback(CLOCK_TICK | CONFIRM, fallback VIRTUAL_KEY)`. An insets listener on the WebView writes CSS variables on `document.documentElement`: `--rimpo-inset-top`, `--rimpo-inset-bottom`, `--rimpo-inset-ime` (CSS px = physical px / density) via `evaluateJavascript`, on every inset change.
- Produces (TS): `setSystemBars(bars: { navColor: string; navLightIcons: boolean }): void`, `haptic(kind: 'tick' | 'confirm'): void` — no-ops when `window.rimpoAndroidUi` is absent; dedupe identical consecutive `bars` messages.
- Produces (CSS): `.phone-ui` disables `-webkit-tap-highlight-color`, `user-select` on chrome (`[data-chrome]`), `touch-action: manipulation`, `overscroll-behavior: none` on the root; and defines `--phone-top: var(--rimpo-inset-top, env(safe-area-inset-top, 0px))`, `--phone-bottom: var(--rimpo-inset-bottom, env(safe-area-inset-bottom, 0px))`.

- [ ] **Step 1: Write failing tests** `ui.test.ts` with a fake `window.rimpoAndroidUi = { postMessage }`: `setSystemBars` posts the JSON once for two identical calls and again when the color changes; `haptic('tick')` posts `{"type":"haptic","kind":"tick"}`; both are no-ops without the bridge.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** TS, Kotlin and CSS. Disable WebView pinch zoom and long-press text selection on chrome in Kotlin (`settings.setSupportZoom(false)`, `builtInZoomControls = false`).
- [ ] **Step 4: Run** `npm test`, typecheck, eslint → PASS. Build an APK (`npm run tauri -- android build --debug --apk`) on a machine with the SDK, or rely on CI; check that Kotlin compiles.
- [ ] **Step 5: Commit** `feat(android): bridge system bars, haptics and insets`.

### Task 6: Phone chrome components and back stack

**Files (all under `src/app/pages/client/phone/chrome/`):**

- Create: `TopAppBar.tsx`, `BottomNav.tsx`, `Fab.tsx`, `BottomSheet.tsx`, `ListRow.tsx`, `ripple.ts`, `useBackLayer.ts`, `PhoneScreen.tsx`, `chrome.css.ts`, `index.ts`
- Create: `src/app/pages/client/phone/data/backStack.ts` + `backStack.test.ts`
- Modify: `src/app/icons/index.ts` (add any of `MessagesSquare`, `Sparkles`, `SquarePen`, `Paperclip`, `SendHorizontal`, `Smile`, `ShieldCheck`, `Palette`, `LogOut`, `Info`, `Lock`, `Search`, `ChevronDown`, `ArrowLeft`, `EllipsisVertical`, `BellOff` not yet exported, under the same names)

**Interfaces:**

- Produces: `TopAppBar({ title: ReactNode; subtitle?: ReactNode; leading?: ReactNode; actions?: ReactNode; onBack?: () => void; elevated?: boolean })` — petrol background, extends under status bar using `--phone-top`, `data-chrome`.
- Produces: `BottomNav({ items: Array<{ key: string; label: string; icon: IconSrc; to: string; badge?: number }>; activeKey: string })` — pill indicator, labels always visible, bottom padding `--phone-bottom`.
- Produces: `Fab({ icon: IconSrc; label: string; onClick: () => void })` (label is the accessible name).
- Produces: `BottomSheet({ open: boolean; onClose: () => void; title?: string; children: ReactNode })` — portal, scrim, drag-to-dismiss (≥ 25% height or fast fling), uses `useBackLayer`.
- Produces: `ListRow({ leading?: ReactNode; title: ReactNode; subtitle?: ReactNode; trailing?: ReactNode; onClick?: () => void; onLongPress?: () => void; height?: 56 | 72 })` with ripple and 500 ms long-press (calls `haptic('tick')`, suppresses the following click).
- Produces: `useRipple<T extends HTMLElement>(): { ref: RefObject<T>; onPointerDown: PointerEventHandler }`.
- Produces: `useBackLayer(open: boolean, onClose: () => void): void` — on open pushes `history.pushState({ rimpoLayer: id }, '')`; `popstate` for that layer calls `onClose`; closing programmatically calls `history.back()` once. Built on `backStack.ts`: `createBackStack(): { push(id: string, close: () => void): void; pop(id: string): void; handlePop(stateId: string | undefined): void }` (closes the topmost layer whose id is above the new state).
- Produces: `PhoneScreen({ children })` — full-height column with push/pop slide transition keyed by location.

- [ ] **Step 1: Write failing tests** `backStack.test.ts`: two layers pushed (screen sheet over pushed screen); `handlePop` with the earlier layer's state closes only the top layer; second `handlePop` with `undefined` closes the remaining one; popping an already-closed id is a no-op (Review Focus 4 at logic level).
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** `backStack.ts`, then the components and icons.
- [ ] **Step 4: Run** `npm test`, typecheck, eslint → PASS.
- [ ] **Step 5: Commit** `feat: add phone chrome components and back stack`.

### Task 7: Phone shell, tabs, routing and smoke harness

**Files:**

- Create: `src/app/pages/client/phone/PhoneShell.tsx`, `src/app/pages/client/phone/state.ts`
- Modify: `src/app/pages/Router.tsx` (phone branch), `src/app/pages/client/ClientLayout.tsx`, `src/app/pages/paths.ts` (+ `pathUtils.ts`) for `AGENTS_PATH = '/agents/'`
- Create: `tests/phone_smoke.py`
- Modify: `.github/workflows/foundation.yml` web job: run `python tests/phone_smoke.py` after `tests/matrix_smoke.py` with the same env
- Modify: `HACKING.md` (how to run the phone smoke locally: Docker Synapse `matrixdotorg/synapse` on `127.0.0.1:8008`, web image on 3000, env vars as in the workflow)

**Interfaces:**

- Produces: `phoneEntryAtom` (Jotai `atomWithStorage<string | undefined>('rimpo.phone.entry', undefined)` storing `entryKey`), `usePhoneEntry(): [SpaceEntry, (e: SpaceEntry) => void]` using `resolveEntry` from Task 4.
- Produces: `PhoneShell` — renders the current tab screen with `BottomNav` items Conversations (`/home/`, `MessagesSquare`), Agents (`/agents/`, `Sparkles`), Activity (`/inbox/`, `Bell`) on tab roots; hides the nav on pushed screens (room, settings, search, room info, agent detail). Adds `phone-ui` class to `document.body` while mounted. Calls `setSystemBars` with the nav color on tab roots and the composer surface color in rooms.
- Routing: existing paths stay (`/home/:room`, `/direct/:room`, `/:space/:room`, `/inbox/notifications`, `/inbox/invites`) so links and notifications work; phone renders them inside `PhoneShell`. Desktop/tablet route trees unchanged.
- Produces: `tests/phone_smoke.py` with `login(page, user, password)` helper and a `SCENARIOS` list run in order on a 390 × 844 context; env `MATRIX_TEST_HOMESERVER`, `MATRIX_TEST_CLIENT`, `MATRIX_TEST_USER_1/2`, `MATRIX_TEST_PASSWORD_1/2`.

- [ ] **Step 1: Write the first scenario** `shell_tabs`: after login, `role=navigation name="Primary"` contains links "Conversations", "Agents", "Activity" with visible labels; tapping each changes the URL to `/home/`, `/agents/`, `/inbox/`; at 1280 px width the same account shows no `Primary` navigation (desktop unchanged).
- [ ] **Step 2: Run** it against a local stack → FAIL. **Step 3: Implement** shell, state, routes.
- [ ] **Step 4: Run** smoke, typecheck, eslint, `npm test` → PASS.
- [ ] **Step 5: Commit** `feat: add the phone shell with bottom navigation`.

### Task 8: Conversations screen, space switcher and new conversation

**Files:**

- Create: `src/app/pages/client/phone/conversations/Conversations.tsx`, `ConversationRow.tsx`, `SpaceSwitcherSheet.tsx`, `NewConversationSheet.tsx`, `RoomActionsSheet.tsx`, `conversations.css.ts`
- Create: `src/app/pages/client/phone/hooks/useSpaceGraph.ts` (adapts SDK rooms/`m.space.child` to `SpaceGraph`), `usePreview.ts` (adapts last event to `PreviewInput`)

**Interfaces:**

- Consumes: Task 4 helpers, Task 6 chrome, Task 7 `usePhoneEntry`.
- Top app bar per spec §3 (space avatar 32 dp rounded square, name, `ChevronDown`; actions Search → `/home/search/`, own avatar → `/settings/` from Task 14). Chips All / Unread / People / Rooms. Rows 72 dp per spec. Long-press row → `RoomActionsSheet` (Mark as read, Mute, Favorite, Leave with confirm). FAB `SquarePen` → `NewConversationSheet` (New message → existing direct create, New room → existing create room, Join a room → existing join). Empty state: one line + "Join a room" button. Slim banner "Verify this device to read encrypted messages" when unverified (opens Task 10 route).
- Space switcher per spec §4 with unread counts per entry, `Join or create a space` row.

- [ ] **Step 1: Write scenario** `conversations_and_switcher`: fixture creates space "Northwind" with room `release`, and an orphan room `random`; list for "Northwind" shows `release` not `random`; open switcher → entries "Northwind", "Direct messages", "Other rooms"; choose "Other rooms" → `random` visible; reload → still "Other rooms" (persistence); long-press `random` → sheet with "Mark as read"; FAB → sheet with "New message".
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** Remove nothing yet.
- [ ] **Step 4: Run** smoke + checks → PASS. **Step 5: Commit** `feat: phone conversations list and space switcher`.

### Task 9: Sign in screen

**Files:**

- Create: `src/app/pages/auth/phone/PhoneAuthLayout.tsx`, `phoneAuth.css.ts`
- Modify: `src/app/pages/auth/AuthLayout.tsx` (use `PhoneAuthLayout` on phone), `ServerPicker.tsx` / `login/Login.tsx` only as needed to expose the field as "Company server" and hide footer on phone

**Interfaces:** Layout per spec §1: petrol panel ~45% height with 64 dp app icon (`public/rimpo-icon.svg`), wordmark, tagline "Your team's workspace"; outlined field "Company server"; full-width "Continue"; single `homeserverList` entry + `allowCustomHomeservers: false` → field hidden, server shown as text. No `AuthFooter` on phone. Status bar petrol.

- [ ] **Step 1: Scenario** `sign_in_screen`: phone context on `/login/`: no link named "Twitter" or "About"; textbox "Company server" visible (custom servers allowed); button "Continue"; after continuing, username/password fields and "Login" (keep existing button name for `matrix_smoke.py`).
- [ ] **Step 2–4:** fail → implement → pass (+ existing `matrix_smoke.py` still passes at mobile width).
- [ ] **Step 5: Commit** `feat: phone sign-in screen`.

### Task 10: Protect this device

**Files:**

- Create: `src/app/pages/client/phone/verify/ProtectDevice.tsx`, `verify.css.ts`
- Modify: `src/app/pages/paths.ts` (`VERIFY_DEVICE_PATH = '/verify/'`), phone routing in `Router.tsx`, `src/app/pages/client/ClientRoot.tsx` (or wherever first sync completes) to redirect once to `/verify/` on phone when `VerificationStatus.Unverified` and cross-signing exists
- Reuse: `DeviceVerification` / `CompareEmoji` from `src/app/components/DeviceVerification.tsx`, recovery-key flow from `src/app/features/settings/devices/Verification.tsx`, `useDeviceVerificationStatus`

**Interfaces:** Screen per spec §2: "Confirm on another device" (requests self-verification, shows 7 emoji in a 4-column grid with labels, "They match" / "They don't match"), "Use recovery key" (field + "Continue"), text action "Skip for now" with a confirm sheet stating encrypted messages won't be readable. No cross-signing → "Set up secure messaging" using the existing setup flow. Completion → `/home/`. Redirect happens once per session (`sessionStorage` flag).

- [ ] **Step 1: Scenario** `verify_prompt`: fresh login of a user with cross-signing bootstrapped by the fixture (via a first session) lands on `/verify/` with "Protect this device"; "Skip for now" → confirm → `/home/` shows the banner; conversation previews for encrypted rooms read "Encrypted message" and the page never contains "DecryptionError".
- [ ] **Step 2–4:** fail → implement → pass. **Step 5: Commit** `feat: guided device verification on phones`.

### Task 11: Room screen, message sheet, composer and room info

**Files:**

- Create: `src/app/pages/client/phone/room/PhoneRoom.tsx`, `PhoneRoomHeader.tsx`, `MessageActionsSheet.tsx`, `AttachSheet.tsx`, `RoomInfo.tsx`, `room.css.ts`
- Modify: `src/app/features/room/message/Message.tsx` (on phone: no hover options/quick-reaction bar; `onContextMenu`/long-press opens `MessageActionsSheet` via a prop `onPhoneActions?: (eventId: string) => void`), `src/app/features/room/RoomInput.tsx` (phone variant: attach button opens `AttachSheet`, send button shown only with text, placeholder `Message #name`), `src/app/features/room/RoomTimeline.tsx` (phone styles: 36 dp rounded-square avatar, 15 sp body; force `MessageLayout.Modern` on phone), agent report card styles

**Interfaces:** Header per spec §5 (back, 36 dp avatar, name + subtitle `N members · Space`; actions `Sparkles` when the room has callable agents, `EllipsisVertical` menu: Search in room, Pinned messages, Notifications, Room info). `RoomInfo` pushed screen with grouped rows. Sending a message calls `haptic('confirm')`; toggles in sheets call `haptic('tick')`. Keyboard: room screen height uses `100dvh` minus `--rimpo-inset-ime`; timeline keeps bottom anchoring when at bottom.

- [ ] **Step 1: Scenario** `room_flow`: open `release`; header shows "release" and "members"; send "hello phone" → appears as last row; long-press it → sheet with "Reply", "Copy", "Edit", "Delete"; back closes the sheet but stays in the room (URL unchanged); back again → `/home/`. Keyboard: focus composer, emulate a 300 px viewport shrink (set `--rimpo-inset-ime: 300px`), have user 2 send a message via API, assert the composer's bottom is within 1 px of `844 - 300` and the new message is visible (Review Focus 5).
- [ ] **Step 2–4:** fail → implement → pass. **Step 5: Commit** `feat: phone room screen with message sheet and composer`.

### Task 12: Agents tab and agent detail

**Files:**

- Create: `src/app/pages/client/phone/agents/AgentsTab.tsx`, `AgentDetail.tsx`, `useAgentDirectory.ts`, `useRecentAgentActivity.ts`, `agents.css.ts`
- Modify: `src/app/pages/Router.tsx` (`/agents/`, `/agents/:agentId/`), Agent Manager page reachable full-screen on phone (`/agents-manage/`) using the existing `AgentManager` component

**Interfaces:**

- `useAgentDirectory(): { agents: Array<AgentDirectoryEntry & { roomIdsHere: string[] }>; source: 'gateway' | 'static'; unavailable: boolean }` — `fetchAgentDirectory` when `agentManagerAvailable`, filtered with `agentsForRooms(roomsForEntry(current entry))`; on error falls back to static `agents` config mapped to entries with empty `description`/`model`, sets `unavailable`; retries once on window focus, never in a loop (Review Focus 3).
- `useRecentAgentActivity(limit = 10)`: latest `com.rimpo.agent.report` events (validated with `readAgentReport`) across joined rooms, newest first.
- Screen per spec §6; "Manage agents" row only when the workspace admin probe (`GET /directory/agents` succeeded and existing admin check) allows.

- [ ] **Step 1: Unit test** `useAgentDirectory` logic extracted as `resolveDirectory(result: { ok: true; agents } | { ok: false }, staticAgents, rooms)` in `agents.ts` (Task 4 module): failure → static agents, `unavailable: true`. **Scenario** `agents_tab`: with only static config, tab lists the configured agent with "AI" tag and shows "Agent directory unavailable" only when a `gatewayUrl` is set but unreachable (route the request to 503).
- [ ] **Step 2–4:** fail → implement → pass. **Step 5: Commit** `feat: phone agents tab`.

### Task 13: Activity tab

**Files:**

- Create: `src/app/pages/client/phone/activity/Activity.tsx`, `activity.css.ts`
- Reuse data from `src/app/pages/client/inbox/Notifications.tsx` and `Invites.tsx` (extract their data hooks if they're inline; keep desktop components working)

**Interfaces:** Chips All / Mentions / Invites; mention rows (room, sender, excerpt, time) open the event; invite rows with inline "Accept" / "Decline".

- [ ] **Step 1: Scenario** `activity_tab`: user 2 invites user 1 to a new room and mentions user 1 in `release`; Activity shows the mention under "Mentions" and the invite with "Accept"; accepting moves the room into Conversations.
- [ ] **Step 2–4:** fail → implement → pass. **Step 5: Commit** `feat: phone activity tab`.

### Task 14: Profile & settings and Devices & security

**Files:**

- Create: `src/app/pages/client/phone/settings/PhoneSettings.tsx`, `SettingsList.tsx`, `DevicesSecurity.tsx`, `settings.css.ts`
- Modify: `src/app/pages/paths.ts` (`SETTINGS_PATH = '/settings/'`, sub-routes `/settings/:section/`), `src/app/features/settings/Settings.tsx` (export section bodies so phone screens can render them without the desktop modal)

**Interfaces:** Header (avatar, display name, muted Matrix ID); rows with leading Lucide icon, title, summary, chevron: Account (`User`), Notifications (`Bell`), Appearance (`Palette`: System / Light / Dark), Devices & security (`ShieldCheck`), Agents (admins, `Sparkles` → `/agents-manage/`), About (`Info`, version + licenses), Sign out (`LogOut`, destructive, confirm sheet). Each section is a pushed screen with `TopAppBar onBack`. `DevicesSecurity` per spec §8: one row for this device ("Verified" with check, or "Not verified" + "Verify" → `/verify/`), other sessions list, recovery/backup rows; warnings colored text/icon only, no filled red blocks.

- [ ] **Step 1: Scenario** `settings_flow`: avatar → `/settings/` shows the seven rows (Agents hidden for non-admin); Devices & security shows "Not verified" and a "Verify" button for the skipped session; no element with the old "Verify Manually" red tile; back twice returns to `/home/`.
- [ ] **Step 2–4:** fail → implement → pass. **Step 5: Commit** `feat: phone settings and device security`.

### Task 15: Search

**Files:**

- Create: `src/app/pages/client/phone/search/PhoneSearch.tsx`
- Reuse: existing message search hooks from `src/app/features/message-search/`

**Interfaces:** Search field inside the top app bar (autofocus), recent searches (last 8, stored locally), results grouped by room; tap opens the event in its room.

- [ ] **Step 1: Scenario** `search_flow`: search "hello phone" → a result under "release"; tap → room opens at that message.
- [ ] **Step 2–4:** fail → implement → pass. **Step 5: Commit** `feat: phone search`.

### Task 16: Remove old mobile code, final checks, merge

**Files:**

- Delete: `src/app/pages/client/home/MobileConversations.tsx`, `src/app/pages/client/home/mobile.css.ts`
- Modify: `src/app/pages/client/SidebarNav.tsx`, `ClientLayout.tsx`, `Router.tsx` (drop the old mobile branches), `tests/matrix_smoke.py` (mobile user expectations now match the phone UI)
- Modify: `README.md` (Android section: new UI, `gatewayUrl`), `docs/design/rimpo-design-guide.md` (phone section points to the spec), `ROADMAP.md` (check "Agent management in the native apps" only after on-device validation)
- Create: `docs/superpowers/plans/2026-12-02-android-device-checklist.md` with results

**Interfaces:** none new.

- [ ] **Step 1: Scenario** `back_navigation` (Review Focus 4 end to end): open room → open message sheet → back closes sheet → back to `/home/` → on `/home/` with history length at root, back leaves the SPA (assert `page.url` no longer the app or Tauri would finish; in browser, assert navigation away from the app).
- [ ] **Step 2: Remove** old mobile code; run all smoke scenarios, `matrix_smoke.py`, `npm test`, typecheck, eslint, `npm run build`, gateway pytest → PASS.
- [ ] **Step 3: Desktop/tablet check:** screenshots at 1440 × 900 and 1000 × 800 match `main` (same layout; colors already changed on `main`).
- [ ] **Step 4: On-device checklist** on a physical phone and emulators (Android 10 and 14, gesture and 3-button navigation, light and dark): status/nav bar colors per screen, insets, keyboard with incoming messages, back through sheets/screens/app exit, haptics on long-press and send, no pinch zoom, no text selection on chrome, Agents tab against a real Gateway with `gatewayUrl`. Record results in the checklist file; fix failures before merging.
- [ ] **Step 5: Commit** `refactor: replace the old mobile adaptations with the phone UI`, push the branch, open a PR to `main`, wait for CI, then merge (merge only with the user's go-ahead).

## Visual v2, every screen native, and APK (added 2026-12-03)

Spec: "Visual v2 and app feel" in the design spec. Mockup: `docs/design/mockups/android-v2.html`.

**Execution order from here:** 17 → 18 → 19 → 12 → 13 → 14 → 15 → 20 → 21 → 22 → 23 → 16.

**Constraints added for Tasks 12–21:**

- Build on the v2 chrome and main's tokens. Old values in Global Constraints (graphite dark content, full-width bottom nav, outlined chips) are replaced by the v2 section of the spec.
- All new phone copy goes through `t()`, with entries in `public/locales/en.json` and `public/locales/pt-BR.json`.
- Coral is only for attention: mentions and the new-activity dot.

### Task 17: Visual v2 foundation and phone i18n

**Files:**

- Modify:
  - `src/app/pages/client/phone/chrome/*`:
    - `BottomNav` becomes a floating pill;
    - `Fab` sits beside it, 64 dp, radius 22;
    - `TopAppBar` gets a `large` variant with the workspace subtitle and the search pill;
    - `chrome.css.ts` gets the new tokens.
  - `PhoneShell.tsx` (status bar gradient in dark, nav fade, nav and FAB placement).
  - `conversations/*` (header, chips, rows, avatar tags, muted icon, section labels).
  - `verify/*` and `room/*`: styles only, moved onto main's tokens.
  - `public/locales/en.json` and `public/locales/pt-BR.json`.
- Create: `src/app/pages/client/phone/chrome/LargeHeader.tsx`, `SearchPill.tsx`.

**Interfaces:** `LargeHeader({ title, subtitle?, onSubtitle?, leading?, trailing?, search?: { placeholder, onOpen } })`. `BottomNav` keeps its tab API. `Fab` takes `{ icon, label, onClick }` and is placed by `PhoneShell`.

- [ ] **Step 1: Scenario** `visual_v2`, at phone width in both light and dark. It checks the following:
  - the nav is a pill: border-radius ≥ 28 and its width is less than the viewport minus 32;
  - the FAB is a separate element to its right;
  - the large title is 26 px;
  - the search pill opens `/search/`;
  - the selected chip's background differs from the others;
  - no `Unread` badge is coral when there are no mentions;
  - with the browser locale `pt-BR`, the tab labels come from `pt-BR.json`.

  Add a Vitest test checking that every key used under `src/app/pages/client/phone` and `src/app/pages/auth/phone` exists in both locale files.
- [ ] **Step 2–4:** fail → implement → pass. Existing scenarios still pass: update selectors only, without weakening assertions. Take screenshots and compare them with the mockup.
- [ ] **Step 5: Commit** `feat: phone visual v2 and translations`.

### Task 18: Phone sign-in v2 on main's flow

**Files:**

- Modify: `src/app/pages/auth/phone/PhoneAuthLayout.tsx`, `phoneAuth.css.ts`, and `AuthLayout.tsx` (phone branch only).
- Reuse: `serverResolve.ts`, `ServerStep`, `ChooseStep`, `StepTransition`, `AuthFormHeader`, `authTheme`, and main's animated grid background.

**Interfaces:** per spec v2 "Sign in". The status bar and nav bar are petrol or dark. The form sheet follows `--rimpo-inset-ime`.

- [ ] **Step 1: Scenario** `sign_in_screen` (updated). It checks:
  - a dark background in both app themes;
  - the grid layer is present;
  - the form container is anchored to the bottom with a top radius of 28;
  - the "Company server" field and "Continue";
  - the step slide to sign-in;
  - "Login" is still the submit name for `matrix_smoke.py`;
  - there is no footer.
- [ ] **Step 2–4:** fail → implement → pass, plus `matrix_smoke.py`. **Step 5: Commit** `feat: phone sign-in on the new auth flow`.

### Task 19: Room v2 and phone threads

**Files:**

- Create: `src/app/pages/client/phone/room/PhoneThread.tsx` and `EmojiSheet.tsx`.
- Modify:
  - `room/*` and `RoomTimeline.tsx`, phone branch only: day chips, coral mentions, agent card.
  - Main's `features/room/thread/ThreadSummary.tsx`: add a phone variant with stacked avatars and "N replies", opening the thread route.
  - `RoomInput.tsx`, phone branch: the emoji board opens in `EmojiSheet`.
  - `paths.ts` and `Router.tsx`: the phone thread route.

**Interfaces:**

- `PhoneThread` reuses main's thread timeline and thread composer logic.
- Back from a thread returns to the room.
- On phone the desktop `ThreadPanel` never mounts.

- [ ] **Step 1: Scenario** `thread_flow`:
  - user 2 replies in a thread to a message in `release`;
  - the room shows "1 reply" under the root, and no reply row appears in the room timeline;
  - tapping it opens the thread screen with the reply;
  - send a reply from the phone;
  - back returns to the room, and back again returns to `/home/`.

  `room_flow` additionally checks that the emoji board is a sheet, closed by back.
- [ ] **Step 2–4:** fail → implement → pass. **Step 5: Commit** `feat: phone threads and room visual v2`.

### Task 20: Every screen native

**Files:**

- Create:
  - `src/app/pages/client/phone/create/CreateRoom.tsx` and `NewMessage.tsx`;
  - `src/app/pages/client/phone/spaces/JoinCreateSpace.tsx` and `SpaceLobby.tsx`;
  - `src/app/pages/client/phone/profile/UserProfileSheet.tsx`;
  - `src/app/pages/client/phone/room/RoomSettings.tsx`, `InviteSheet.tsx` and `PinnedSheet.tsx` (a replacement for the Cinny `RoomPinMenu` wrapper).
- Create: `docs/superpowers/plans/2026-12-02-android-screen-audit.md`, listing every route and dialog reachable on phone with its phone version.
- Reuse Cinny's logic for create, invite, join, room settings and profile. Only the presentation is new.

**Interfaces:**

- Each screen is a pushed `PhoneScreen` with `TopAppBar onBack`, or a `BottomSheet`.
- No phone path renders `Modal`, `Overlay` or `PopOut` desktop chrome.
- The `phone_smoke` helper `assert_no_desktop_chrome(page)` fails if it finds a centered folds `Modal` or Dialog, or a hover-only menu.

- [ ] **Step 1: Scenario** `native_screens` walks every entry point:
  - the New sheet: New message, New room, Join room, Join or create a space;
  - a user tap in the room;
  - Room info → Settings, Invite, Pinned;
  - the space lobby.

  It runs `assert_no_desktop_chrome` on each, and checks that back returns to where it came from.
- [ ] **Step 2–4:** fail → implement → pass, then fill in the audit file. **Step 5: Commit** `feat: native phone screens for create, invite, spaces and room settings`.

### Task 21: App feel and APK optimization

**Files:**

- Modify:
  - `src-tauri/android-overlay/MainActivity.kt`: SplashScreen API, keep the splash on screen until the first frame, and set the WebView background color.
  - `scripts/configure-android.py` (or the equivalent):
    - `core-splashscreen` dependency and theme;
    - release `minifyEnabled true` and `shrinkResources true`, with ProGuard keep rules for Tauri, wry and the JS bridge classes;
    - ABI splits with a universal APK.
  - `.github/workflows/foundation.yml`: android job builds the release per-ABI APKs and the AAB. Release assets keep stable names: `rimpo-android-arm64.apk`, `rimpo-android-universal.apk` and `rimpo-android.aab`. Keep the debug APK only if it's still needed, and update the asset count check.
  - `README.md` download table.
  - `src/index.css`, `.phone-ui` rules:
    - tap highlight, selection, overscroll, `touch-action` and `(hover: none)` resets;
    - `:focus-visible` only.
  - `src/app/pages/client/phone/chrome/*`: push transition with parallax and reduced-motion handling.
  - `vite.config.*` / lazy imports: desktop-only heavy modules.
- Create: the `phone_smoke` scenario `app_feel` and a bundle check script.

- [ ] **Step 1: Tests.**
  - Scenario `app_feel`:
    - `-webkit-tap-highlight-color` is transparent on `.phone-ui`;
    - `user-select` is `none` on chrome and `text` on message bodies;
    - `overscroll-behavior` is `none` on the list scroller;
    - no `:hover` background is applied after a tap;
    - the push animation is about 250 ms and disabled under reduced motion.
  - Script `scripts/check-phone-bundle.mjs`: after `npm run build`, the entry chunk plus the chunks loaded for `/home/` on phone stay under a budget recorded in the script. The first run records the current size; the target is at least 20% smaller than before this task.
- [ ] **Step 2–4:** fail → implement → pass. CI verifies the release APK build. **Step 5: Commit** `feat: native splash, app feel and optimized Android release`.

### Task 22: Fixes from the first device test

The user installed the preview APK and reported four problems. Task 21 fixed the underlined pill-nav label; this task fixes the other three.

**Files:**

- Modify: phone chrome (`PhoneShell.tsx`, `LargeHeader.tsx`, `TopAppBar.tsx`) and the shared avatar pieces (`chrome/PhoneAvatar.tsx`, `chrome/RoomRowAvatar.tsx`, and the workspace tile).
- Modify the unread data under `conversations/` and `data/`, after the root cause is found.
- Modify `MainActivity.kt` only if the status bar color has to change.

**What to fix:**

1. **The top of the app looks pasted on.**
   - Cinny's full-width green "Connecting..." strip renders under the status bar.
   - On phone, replace it with a native indicator: the LargeHeader or TopAppBar subtitle reads "Connecting…" or "Waiting for network…" in muted text with a small spinner, as WhatsApp does, and returns to the workspace name once synced.
   - The status bar color must match the header's top color in both themes, so there is no band.
   - Desktop keeps its strip.
2. **Broken images.**
   - The workspace tile in the header shows a broken image.
   - Find out why the space avatar doesn't load in the Android WebView. Authenticated media, mxc conversion and missing headers are the likely causes. Fix that cause.
   - Every phone avatar (workspace tile, room rows, people, the header avatar) falls back to tinted initials or a glyph when the image fails or is missing. A broken-image icon must never show.
3. **No unread dots after opening the app.**
   - Rooms with new messages show no unread dot or count on open.
   - Find the root cause first. Check whether the counts are missing before the first sync completes and are never recomputed. Also check the 2026-12-04 change to `roomToUnread` ("preserve unread counts on partial receipts").
   - Fix it so unread counts and mention badges appear as soon as the client has them, and update live.

- [ ] **Step 1: Scenario** `device_feedback`. It checks the following:
  - while sync is "Connecting" (block or delay `/sync`), no full-width strip exists on phone, and the header subtitle shows the connecting text;
  - a space avatar whose media request fails renders initials, not an `<img>` with a broken source;
  - after a fresh login with unread messages waiting, the rows show the unread count and the mention badge without any interaction.
- [ ] **Step 2–4:** fail → implement → pass. Existing scenarios still pass.
- [ ] **Step 5: Commit** `fix: phone status, avatars and unread counts from the device test`.

### Task 23: Nicer empty states, a Direct tab, and an easier new message

The user asked for three changes after the device test, with a screenshot of the light Chats empty state: make the empty screens nicer, replace the Agents tab with direct messages, and make finding a person to message easier. The screenshot also shows a bug: the Chats badge reads 27 while the list says there are no conversations.

**Files:**

- Modify: `chrome/ListStates.tsx`, `chrome/states.css.ts`, and every screen that renders an empty state (Conversations and its chips, Activity, Agents, Search, Room info lists, pinned messages, Settings lists that can be empty).
- Modify: `tabs.ts`, `chrome/BottomNav.tsx`, `PhoneShell.tsx`, `shellFab.ts`, `chrome/LargeHeader.tsx` or `conversations/TabHeaderMarks.tsx` (the header shortcut).
- Create: `direct/Direct.tsx` (or reuse the conversations list with a direct source), plus data helpers in `data/` with tests.
- Modify: `create/NewMessage.tsx`, `conversations/NewConversationSheet.tsx`, and a data helper for people suggestions.
- Modify: `public/locales/en.json` and `public/locales/pt-BR.json`.

**What to build:**

1. **Empty states that look designed.**
   - One shared `EmptyState` with a tinted rounded icon tile (Lucide glyph on a soft v2 accent background), a title, one short line of body text, and up to two actions (a primary pill button and a secondary text button). It is centred in the free space and works in both themes.
   - Every phone empty state uses it, with copy written for that screen. Examples: Chats ("No conversations yet", start a chat / join a room), each chip (Unread: "You're all caught up"), Direct ("No direct messages yet", new message), Activity ("Nothing new", no action), Search before typing and with no results, Agents, Room info files and members filters, pinned messages.
   - No screen shows a bare line of grey text when it is empty.
2. **Bottom nav: Chats, Direct, Activity.**
   - The Agents tab is replaced by **Direct**: every direct-message room (`m.direct`), regardless of the space selected in Chats, sorted by latest activity, with the same rows, unread dots and long-press sheet as Chats.
   - The Direct tab root lives at `DIRECT_PATH`; `phoneLocation` maps it, and the tab back-stack rules from `tabSwitch` still hold (Direct behaves like Activity did relative to Conversations). Chats no longer treats `DIRECT_PATH` as its root.
   - The FAB on Direct opens the new-message screen directly.
   - Agents stay reachable from a Bot icon button in the tab-root header, next to the user avatar, on all three tabs. It pushes the existing Agents screen, and back returns to the tab that opened it. `phoneLocation` reports Agents paths as pushed screens of the tab that opened them (or of Chats for a cold link).
   - The Direct tab badge counts unread direct messages; the mention colour rule is unchanged.
3. **Finding a person to message.**
   - The new-message screen opens with the search field focused and the keyboard up.
   - Before typing it shows suggestions: recent direct-message partners first, then people from shared rooms, each with avatar, name and Matrix ID.
   - Typing filters local suggestions instantly and queries the user directory (debounced, about 300 ms) with a small inline spinner. Results merge without duplicates.
   - A full Matrix ID (`@name:server`) or a pasted `matrix.to` link shows a "Message @name:server" row at the top even when the directory doesn't know the user.
   - Tapping a person opens the existing direct room if there is one, otherwise creates it (with encryption as Cinny does) and replaces the new-message screen with the room.
   - Clear states: no results (with a hint to type the full Matrix ID), directory error (keeps local results and shows a quiet notice), and creating (the row shows a spinner and further taps are ignored).
4. **Badge and list agree.**
   - Find why the Chats badge showed 27 while the list was empty during "Connecting". Fix the cause so the badge only counts rooms the list can show for the selected entry; while the room list is not ready the list shows skeleton rows, not the empty state.

- [ ] **Step 1: Unit tests** for the Direct room source, the people suggestion ranking and Matrix ID / `matrix.to` parsing, the new `phoneLocation`/`tabSwitch` mapping, and the badge/list agreement.
- [ ] **Step 2: Scenario** `direct_and_people`. It checks the following:
  - the bottom nav shows Chats, Direct and Activity; Direct lists a DM that is outside the selected space;
  - the header Bot button opens Agents and back returns to the opening tab;
  - the new-message screen autofocuses, shows a suggestion before typing, finds a user by part of their name, and accepts a full Matrix ID; tapping opens the room;
  - an empty Chats filter renders the new empty state (icon tile, title, action), not bare text.
  Update existing scenarios that open the Agents tab (`agents_tab`, `agents_manage`, `shell_tabs`) to use the header button.
- [ ] **Step 3–5:** fail → implement → pass. All phone_smoke scenarios pass on a fresh Synapse; screenshots of every empty state in both themes go in the report.
- [ ] **Step 6: Commit** `feat: phone Direct tab, designed empty states and easier new message`.

### Task 16 additions

Step 4's device checklist adds these checks:
- splash and no white flash, measured on a cold start;
- first paint time on a warm start;
- APK sizes per ABI;
- every row of the screen audit;
- pill nav and FAB placement with gesture and 3-button navigation;
- thread screen;
- the emoji sheet with the keyboard;
- pt-BR on a device set to Portuguese.

## Extras queue (added 2026-12-04, not scheduled)

These Telegram-inspired features were requested as extras for after the main plan. Each one needs a short spec section and mockup approval before it gets a full task. None blocks Task 16.

- **Extra A: Saved messages.** A private self-room, pinned at the top of Chats and created on first use. "Save" is added to the message actions sheet, and forwarding to Saved works. It also serves as a place to ask an agent something privately.
- **Extra B: Swipe to reply and double tap to react.** In room and thread timelines, swipe a message right to reply (with a haptic tick at the threshold) and double tap to add the default quick reaction. Both coexist with long-press and vertical scrolling.
- **Extra C: Scheduled and silent send.** Long-pressing Send opens a sheet with "Send without sound" (`m.mentions` empty plus a no-notify push hint where supported) and "Schedule message", with a date and time picker. The Gateway stores and sends scheduled messages; server-side authorization is required.
- **Extra D: Full-screen media viewer.** Images and videos open full screen with pinch zoom, swipe to dismiss, and swipe between the room's media. PDFs open in an in-app viewer. Room info "Files" becomes a paginated media and files gallery fetched from the server.
