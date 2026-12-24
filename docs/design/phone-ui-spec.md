# Android and phone UI

What rimpo's phone UI (screens up to 750 px wide, including the Android app) is and why. Unit tests use Vitest. The rules every screen follows (lines, sheets, confirmations, choices, targets) are in the [UX guide](ux-guide.md).

## Why

On Android, rimpo is the desktop Cinny UI squeezed into a WebView. The login is a desktop card floating at the top of an empty screen, settings open as desktop modals, the bottom bar mixes spaces, actions and settings in boxed icons without labels, the status bar stays white over a dark app, and a freshly signed-in phone greets you with a list of "Unable to decrypt" previews. People read it as a website, not an app.

The goal is an app that feels like it belongs on Android, in the way WhatsApp and Telegram do: the brand color runs from the status bar into the top app bar, every screen fills the phone, the system back button does what you expect, and nothing looks like a web page. The tone is a company workspace (closer to Slack or Teams than to a consumer chat app), calm and dense, not playful.

## Goals

- A dedicated phone UI, designed from scratch for touch, that replaces the current mobile adaptations.
- Android conventions throughout: top app bar, bottom navigation with labels, floating action button, bottom sheets, full-screen settings lists, ripples, slide transitions, system back, edge-to-edge with colored system bars.
- First run that ends with readable messages: sign in, then verify this device, then the conversation list.
- Lucide icons everywhere in the phone UI.
- The screens and behaviors are described independently of the technology, so the same spec can guide a fully native Android app later.

## Non-goals

- Push notifications while the app is closed (needs a Matrix push gateway; separate project).
- The native Kotlin/Compose app itself.
- Tablet and desktop layouts. They stay as they are.
- Chat bubbles. Messages are rows (decided).

## Anti-goals

The result fails, even if it works, if it:

- shows anything that reads as a web page: underlined text links, page footers, hover-only affordances, centered desktop cards, browser-style scrollbars, `cursor: pointer` thinking;
- looks like a generic AI-generated app: purple gradients, glassmorphism, emoji as UI icons, oversized rounded cards everywhere, decorative blobs, "Welcome back! 👋" copy, everything centered;
- uses neon or saturated colors outside the brand palette;
- puts technical errors in front of users ("DecryptionError", raw Matrix IDs as titles, stack-trace wording).

## Constraints

- Same codebase: React 18, TypeScript, folds components, vanilla-extract styles, Jotai, matrix-js-sdk 41.7, inside the Tauri 2 Android WebView. Phone UI is selected when `useScreenSizeContext() === ScreenSize.Mobile` (width ≤ 750 px), so the mobile web/PWA gets it too.
- Icons come from `src/app/icons/index.ts`, which already maps Lucide glyphs to folds `IconSrc`. Add any missing Lucide glyphs there; don't import a second icon library.
- Colors come from `src/colors.css.ts` and the design guide (`docs/design/rimpo-design-guide.md`). Brand petrol `#182C38`, action green `#287D67` (light) / mint `#8AD3B8` (dark), neutral graphite content in dark mode.
- Native behavior that the WebView can't do lives in `src-tauri/android-overlay/MainActivity.kt`, copied in by `scripts/configure-android.py`. Bridges follow the existing notification bridge: `WebViewCompat.addWebMessageListener`, restricted to the bundled origin and the main frame.
- Authorization stays on the server (Gateway and homeserver). The UI only reflects it.
- AGPL-3.0-only, upstream attribution kept. Docs in English.

## Approaches considered

| Approach                                                           | Trade-off                                                                                                                                                                                                      |
| ------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **A. New phone UI on the current engine (chosen)**                 | Reuses Matrix, E2EE and agents as they work today. Weeks, not months. Risk is polish: the WebView can betray itself in scrolling, keyboard and touch feedback, so those get explicit attention.                |
| B. Fully native Android (Kotlin, Jetpack Compose, matrix-rust-sdk) | Most native feel and performance, but a second client to build and maintain, with E2EE, rooms and agents reimplemented. Months. Kept as a later option; this spec is written so it can serve as B's blueprint. |
| C. Fork Element X Android                                          | Native quickly, AGPL-compatible, but another product's architecture and roadmap, with rimpo's agents and identity bolted on, and two different clients to maintain.                                            |

The user chose A, with B possibly later, and asked for it to be "as native as possible, like a React Native app".

## Design decisions (made with the user)

1. **Home layout: workspace switcher (Slack style).** The top app bar shows the current space; tapping it opens a bottom sheet to switch. Bottom navigation has three destinations: Conversations, Agents, Activity. (Changed after the first device test: the destinations are Rooms, Direct and Activity, and Agents opens from a Bot button in each tab root's header.)
2. **Timeline: rows, not bubbles.** Every message is left-aligned with avatar, name and time, Slack style.
3. **Login, device verification, space switcher and Agents tab** as shown in the approved mockups.

The approved mockups are in `docs/design/mockups/`: `android-home.html` (option C was chosen), `android-room.html` (option B was chosen) and `android-flows.html` (all four screens approved). Open them in a browser. They fix layout, hierarchy and tone; this document wins on exact sizes, icons and copy (the mockups use emoji as placeholder icons and Portuguese placeholder text; the app uses Lucide and English).

## Screens

Sizes are in dp (CSS px at density 1). Type uses the system font (Roboto on Android) via the existing `--font-secondary`.

### App chrome

- **Status bar and top app bar:** one continuous petrol (`#182C38`) block in both themes, with light status bar icons. Pushed screens use Material 3's small top app bar: 64 dp, title 22 sp regular (18 sp medium with a subtitle), icons 24 dp in 48 dp touch targets, no divider; the bar takes the raised surface tone while content scrolls under it.
- **System navigation bar:** matches the surface behind it (bottom nav color on tab screens, composer color in a room). Light or dark icons to match.
- **Bottom navigation:** 3 items, height 64 dp + system inset. Icon on top, label under it, always visible. Active item gets a pill-shaped indicator (64 × 32 dp, `Primary.Container`) behind the icon and a semibold label. Lucide: `MessagesSquare` Conversations, `Sparkles` Agents, `Bell` Activity. Unread count badge on Conversations and Activity.
- **FAB:** 56 dp, 16 dp corner radius, action green, Lucide `SquarePen`, bottom-right above the bottom nav. On Conversations it opens "New conversation" (sheet with: New message, New room, Join a room).
- **Bottom sheets:** 28 dp top radius, drag handle, scrim `Other.Overlay`, dismiss by drag, scrim tap or back.
- **Touch feedback:** a ripple on every tappable surface (expanding circle from the touch point, ~250 ms). No hover states on phones.
- **Transitions:** pushing a screen slides it in from the right (~250 ms, standard easing) while the previous screen shifts slightly left; back reverses it. Bottom sheets slide up. Tab switches crossfade without sliding.
- **Haptics:** light tick on long-press, on sending a message and on toggles.

### 1. Sign in

Full screen, no card. Top ~45% is a petrol panel with the app icon (64 dp), "rimpo" wordmark and a one-line tagline. Below, on the surface color: an outlined text field "Company server" pre-filled when `config.json` has a single `homeserverList` entry (then the field is read-only text with a "Change" action, or hidden if custom servers are disabled), and a full-width "Continue" button. Next step shows SSO buttons and/or username and password, same layout. No footer links (About, Twitter, version); the version moves to Settings › About.

### 2. Protect this device (first run)

Shown right after sign-in when the session isn't verified and the account has cross-signing set up. Full screen with top app bar "Protect this device". Two paths:

- "Confirm on another device": starts SAS verification, shows the 7 emoji with labels in a 4-column grid, "They match" (primary) and "They don't match".
- "Use recovery key": a text field and "Continue".

A text action "Skip for now" exists but warns that encrypted messages won't be readable. If the account has no cross-signing yet, offer to set it up instead. While unverified, the conversation list shows "Encrypted message" in previews (never the decryption error) and a slim banner "Verify this device to read encrypted messages" that opens this screen.

As built:

- The screen opens once per session, on top of whatever was showing. Finishing it (verified, or "Skip for now") returns to the screen below, which is the conversation list (`/home/`) right after sign-in.
- Back (system back or the app bar arrow) from that first-run prompt leaves it without the skip sheet. The banner stays on the conversation list until the device is verified.
- The phone accepts the recovery key only. Accounts set up with a recovery passphrase verify from another device or with the key.

### 3. Conversations (home tab)

- Top app bar: space avatar (32 dp, rounded square) + space name + chevron (`ChevronDown`), tapping opens the space switcher. Right side: search (`Search`) and your avatar (32 dp circle) which opens Profile & settings.
- Filter chips under the bar, horizontally scrollable: All, Unread, People, Rooms. Selected chip uses `Primary.Container`.
- List rows, 72 dp: avatar 48 dp (circle for people, 12 dp rounded square for rooms), name (16 sp, medium when unread), last message preview with sender first name ("Marcus: deploy is out"), time on the right (green when unread), unread count badge, muted icon (`BellOff`) if muted, lock (`Lock`) on encrypted rooms only in the room header, not the list. Agent accounts show a small "AI" tag next to the name.
- Long-press a row: bottom sheet with Mark as read, Mute, Favorite, Leave.
- Swipe is not used (keeps it predictable).
- Scope: with a space selected, the list shows that space's rooms, including rooms in its subspaces, flattened. Direct messages have their own "Direct messages" entry in the switcher, and rooms that belong to no space go under "Other rooms". (Builder's call, flagged for review: whether DMs should also appear inside each space.)
- Empty state: short line of text and a "Join a room" button. No illustrations.

### 4. Space switcher (bottom sheet)

"Your spaces" list: each space with avatar, name, unread count, check on the current one. The current one is tinted and has a settings button at the end of its row, so it is clear which space it opens. Rows have no lines between them; a single full-width line parts the spaces from the other entries. Then "Direct messages", "Other rooms" (only if there are any), and "Join or create a space". Selection is remembered across restarts.

### 5. Room

- Top app bar: back (`ArrowLeft`), room avatar 36 dp, name (`# name` for rooms, person name for DMs) with a second line (member count · space name, or "online"/last seen for DMs if presence is available). Actions: agents (`Sparkles`, only when the room has agents the user may call), overflow (`EllipsisVertical`: Search in room, Pinned messages, Notifications, Room info).
- Timeline: rows as decided. Avatar 36 dp rounded square, name semibold 14 sp in the sender's tag color, time 11 sp muted, body 15 sp. Consecutive messages from the same sender within 5 minutes collapse under one header. Day separators as small centered chips. Replies show a compact quoted line above. Reactions as small chips under the message.
- Agent replies: the existing report card (AI tag, provider · model, "View answer") restyled as an inset card with thin border.
- Long-press a message: haptic, the message highlights, and a bottom sheet opens with a row of quick reactions and actions (Reply, Copy, Edit/Delete for own messages, Pin, Report). No hover toolbars.
- Composer pinned above the keyboard: attach (`Paperclip`, opens a sheet: Photo & video, Camera, File), text field with placeholder "Message #room", emoji (`Smile`), and send (`SendHorizontal`) which appears when there's text. Rounded field, 48 dp min height, grows to 5 lines.
- Enter on the keyboard starts a new line, also while editing a message; only the send button sends. A keyboard with Ctrl sends with Ctrl + Enter.
- Markdown takes its style while it is typed, as described in the [UX guide](ux-guide.md#writing). While text is selected, a row of 48 dp buttons shows at the top of the field: bold, italic, strikethrough, inline code, spoiler. They write the symbols around the text, or take them away. The field keeps focus, so the keyboard stays open.
- Keyboard: the composer and timeline resize with the keyboard (no jump, no content hidden behind it), and the timeline stays scrolled to the bottom when it was at the bottom.
- Room info is a pushed full screen: header with avatar and name, then grouped lists (Members, Files, Notifications, Encryption, Leave).

### 6. Agents (tab)

Top app bar "Agents" with search. List of agents the user can call in the current space (from `GET /v1/workspace/directory/agents` when the Gateway is configured, otherwise the static `agents` config, which then shows no description or model): avatar, name with AI tag, one-line description and number of rooms. Below, "Recent activity": the latest agent replies in rooms the user is in ("Scribe replied in #blueteam", provider, relative time); tap opens the message in its room. Tapping an agent opens a detail screen: description, rooms where it's available, provider and model, "Ask in a room" action. Admins (Agent Manager) see an extra "Manage agents" row that opens the existing manager in a full-screen page.

An agent's settings have a "Webhooks" section when the Gateway offers them: one row each (name, room, or the problem in red) and "New webhook". Creating, the webhook itself and its new secret are sheets; the address and secret appear with a copy button, the secret only that once, and revoking asks first. The webhook's sheet offers "Show as cards" when its room doesn't trust the agent's account yet. In the room an event is a card like the work notices': status and source, title, label and value columns, time, and the link with its real host.

"Schedules", above it, has one row each (name, then days and time, or in red that it failed or is paused) and "New schedule". The form is a sheet: what it does, name, instructions or question, room, for a standup who answers and for how long, then seven day toggles, the clock of the date picker and the time zone, which opens a sheet with a search. Its actions stay at the bottom while the form scrolls. A schedule's sheet says when it runs next, why it stopped, and offers "Resume" when it is paused; "Delete" asks first.

### 7. Activity (tab)

Top app bar "Activity". Segments (chips): All, Mentions, Invites. Rows for mentions and replies (room, sender, excerpt, time) and invites (with Accept and Decline inline). Uses the existing inbox data.

### 8. Profile & settings

Opened from the avatar. Full-screen Android-style settings: profile header (avatar, display name, Matrix ID in muted small text), then grouped list rows with a leading Lucide icon, title and summary line, chevron for sub-screens:

- Account (`User`), Notifications (`Bell`), Appearance (`Palette`: theme follows system / light / dark), Devices & security (`ShieldCheck`), Agents (admins only, `Sparkles`), About (`Info`, includes version and licenses), Sign out (`LogOut`, destructive color, confirm sheet).

Each sub-screen is a pushed full screen with its own top app bar and back. Devices & security is redesigned: this device's status as one calm row ("Verified" with check, or "Not verified" with a "Verify" button that opens screen 2), other sessions as a list, and recovery key/backup as rows. No red slabs; warnings use the warning color on text and icon only.

### 9. Search

Pushed full screen with the search field in the top app bar, recent searches, and results grouped by room.

### 10. Photos, roles and permissions (added 2026-12-23)

- **Photo of a room or space.** Room settings and a space's screen start with the 96 dp picture and
  "Change photo" under it, the same as Account: a sheet with Choose a photo and, when there is one,
  Remove photo, which asks first. People whose role can't change it see only the picture. A direct
  message shows the other person's picture, so it has none of its own to change.
- **Roles and permissions.** A row in Room settings and on a space's screen opens one screen for
  both. Roles come first: Founder (rooms of version 12 and later), Admin, Moderator and any other
  role someone has, each with how many people have it. A role opens the list of its people; tapping
  a person changes their role, and "Give this role to someone" searches the members.
- Under the roles come the same permissions as desktop, by group, with who may do each. Every
  choice is saved on its own. A row above the user's own level shows its value and does nothing.
- Two choices can't be taken back, so they ask first: lowering one's own role, and giving someone
  one's own. "Reset permissions" is last, in red, and asks too; people keep their roles.
- A person's profile sheet shows their role, and changes it when the user may.

### 11. Calls (added 2026-12-16)

Voice and video calls use the same Element Call (LiveKit) embed as desktop, with phone chrome in
the spirit of a Slack huddle: people show as circles, and a call keeps running while the user
moves around the app.

- **Start.** In a room, the top app bar shows a camera action (`VideoCamera`, as on desktop) that
  opens "Start a call" with Video call and Voice call. While the user is in that room's call it is a
  phone (`Phone`) that goes back to it. It shows only when the server advertises a LiveKit focus (`org.matrix.msc4143.rtc_foci` in
  `.well-known/matrix/client`), the WebView has WebRTC, and the user may send call membership
  events. When the server or the user's role is what is missing, the overflow menu keeps "Start a
  call" and says which under its name. Rooms the app creates let every member join the call (`m.call.member` at power level
  0), as voice rooms already did. One call at a time: starting another explains that the user is
  already in a call, with "Go to the call".
- **Banner.** While a call runs in a room the user is not in, a banner under the top app bar
  shows the people as overlapping circles, "Call in progress · N people" and a Join button.
- **Call screen.** A full-screen petrol layer over every screen, with petrol system bars: minimize
  (`ChevronDown`, also the back gesture), the room name and "N people · m:ss" (or
  "Connecting…"). A voice call shows each person as an 88 dp circle with their name ("You" for
  the user) and a pulsing mint ring while they speak; the user's own muted microphone shows
  next to their name. Once anyone turns their camera on, the stage shows the call's video
  instead, placed and rounded over the stage. Round controls at the bottom: microphone, camera,
  sound and a red Leave.
- **Minimized.** A 44 dp mint bar sits above the current screen and runs up under the status bar:
  circles, "room · m:ss", a microphone toggle, and a tap anywhere else returns to the call.
- **Incoming.** A direct call that rings takes a full screen: who calls, "Incoming voice/video
  call", the ringtone, and round Decline and Accept buttons; back ignores it. A call starting
  in a group room shows as a card at the top instead ("carol started a call", Ignore, Join).
  A ring ends when the caller's time runs out (30 seconds in rimpo and Element) or the person
  answers or declines on another device; both go away when everyone leaves. With the app out of
  sight Android rings: a notification with Decline and Answer, and over the lock the same screen
  as in the app, drawn natively. On the desktop a dialog has the same parts, and a notification
  says who calls while the window is behind others or closed.
- **Android.** The manifest declares `CAMERA`, `RECORD_AUDIO` and `MODIFY_AUDIO_SETTINGS`, and a
  camera is not required to install the app. The WebView asks for the camera and microphone
  when a call starts.

## Agent Gateway access from the native apps

Decided with the user: agents must work fully inside the Android app, so this project includes Gateway work.

Today `agentManagerAvailable()` returns false under Tauri, and the client only reaches the Gateway through the same-origin proxy `/rimpo-gateway/`, which the bundled app origin (`https://tauri.localhost` on Android) can't use. The non-admin directory is per room and returns only name, Matrix ID and provider.

Changes:

- **Gateway URL for native builds.** `config.json` gets an absolute Gateway base URL for the workspace API (for example `agentManager.gatewayUrl`), used when the client runs inside Tauri. Without one, the app takes the address from `com.rimpo.gateway` in the homeserver's `.well-known/matrix/client` (added 2026-12-23), because the published installers serve any homeserver. Web builds keep the same-origin proxy.
- **CORS on the Gateway, allow-list only.** The workspace API (`/v1/workspace/...`) answers CORS preflight for an operator-configured list of origins (for example `RIMPO_GATEWAY_ALLOWED_ORIGINS`), defaulting to the native app origins. No wildcard, no cookies; the `Authorization` header carries the user's Matrix access token as today. The admin CLI API (`/v1/agents`) stays loopback-only and gets no CORS.
- **Same trust model.** Every workspace request is still checked with `whoami` against the configured homeserver, and admin routes still require the operator's admin list. Allowing an origin only lets the app call the API; it grants nothing by itself. The Gateway must never log the bearer token.
- **New user-scoped directory endpoint**, versioned, with Pydantic models: `GET /v1/workspace/directory/agents` returns the agents the caller may call, each with `id`, `name`, `matrixUserId`, `description`, `provider`, `model` and `roomIds` (rooms where the caller is an allowed sender, both the caller and the agent are joined, and the room is unencrypted, the same checks as the per-room directory). The client groups agents by space using its own room/space data. The per-room endpoint stays for the room button.
- **Recent activity** on the Agents tab comes from agent report events the client already has in joined rooms; no new endpoint.
- **Manage agents on Android** uses the existing workspace admin endpoints through the same cross-origin path, opened as a full-screen page.
- Tests: Gateway unit tests for the new endpoint's filtering and for CORS (allowed origin, unknown origin rejected, admin CLI API never CORS-enabled); the existing Synapse integration test extended to call the new endpoint.
- Docs: `gateway/README.md` explains the new config and origin list.

## Native integration (Android)

Handled in `MainActivity.kt` and small JS bridges, following the existing bridge pattern:

- Edge-to-edge is already enabled. Set status bar icons to light, navigation bar color/icon style per screen via a bridge message from the UI (`{ navBar: "surface" | "nav" , dark: boolean }`), and report system insets (status bar, navigation bar, IME) to the page as CSS variables if `env(safe-area-inset-*)` isn't reliable on the target WebView versions. Builder verifies which is needed on Android 10 and 14.
- System back: the UI owns back handling (close sheet → pop screen → switch to Conversations tab → let Android close the app). Builder confirms how Tauri 2 Android routes the back button and hooks it so the WebView history and the UI stack agree.
- Haptics: a bridge call `haptic: "tick" | "confirm"` using `View.performHapticFeedback`.
- Keyboard: the page keeps its height, and the activity publishes how much the keyboard covers as `--rimpo-inset-ime`. The composer, the sign-in form, form screens and every bottom sheet stay above it. A form screen or a sheet is never taller than what is left, scrolls the field being typed in into view, and a form's main button stays at its end. That inset already includes the navigation bar, so the larger of the two counts, never the sum.
- Disable WebView-only tells: overscroll glow style consistent with Android, no text selection on chrome, no tap highlight color, no long-press context menu on UI elements, no pinch zoom.

## Visual rules (against the generic look)

- Density of a work tool: 72 dp list rows, 4 dp spacing grid, 8–12 dp radii on controls and cards, 28 dp only on sheets. No pill buttons except the FAB-adjacent extended action if any.
- Flat surfaces with hairlines (`ContainerLine`) instead of shadows, where the [UX guide](ux-guide.md#lines) calls for a line; elevation only on the FAB, sheets and the top app bar when content scrolls under it.
- Color: petrol for chrome, green/mint only for primary actions, selection and unread markers. Everything else is ink and neutrals. Username and avatar colors use the muted palette from `src/index.css`.
- Type: system font, sentence case everywhere, no all-caps section labels except tiny group headers in settings.
- Copy: plain and short. "Continue", not "Let's go!". No emoji in UI copy.
- Icons: Lucide only, 1.75 stroke, 24 dp in app bars and nav, 20 dp in lists.

## Rollout

Every green push to `main` is published to the latest release, so a half-finished phone UI must not land there. The work happens on a feature branch, and the old mobile adaptations stay on `main` until the branch covers every screen in this document; then it merges once and the old mobile code is removed in the same change.

## Testing and validation

- Unit tests for the space-scoping and list-building logic (which rooms appear in which space entry, preview text for encrypted/undecryptable events).
- Playwright smoke at a 390 × 844 viewport against Synapse (extending `tests/matrix_smoke.py`): sign in, verification screen appears for an unverified session, switch space, open a room, send a message, long-press sheet, back navigation, settings navigation.
- On-device check on a physical Android phone and an emulator (Android 10 and 14): status/nav bar colors, insets with gesture and 3-button navigation, keyboard resize, back button through sheets and screens, haptics, light and dark themes.
- Desktop and tablet layouts are checked unchanged at 1440 and 1000 px wide.

## Left to the builder

- Component structure and file layout for the phone UI (suggested: `src/app/pages/client/mobile/` with one folder per screen, shared chrome components such as `TopAppBar`, `BottomNav`, `BottomSheet`, `Ripple`, `ListRow`).
- Whether transitions use CSS only or a small animation helper (no heavy animation library).
- How the phone route tree maps onto the existing routes (reuse paths so deep links and notifications keep working).
- Exact inset mechanism after testing on devices.
- Removing the current mobile adaptations (`MobileConversations`, mobile `SidebarNav`, mobile `ClientLayout` branch) once the new UI covers them.

## Visual v2 and app feel (approved 2026-12-03)

This section changes the earlier visual rules after main moved to a new palette, typography and sign-in. Where it conflicts with an earlier section, this section wins. Approved mockup: `docs/design/mockups/android-v2.html`.

### Palette and type

- Use main's tokens from `src/colors.css.ts` and `src/index.css`. Dark content is deep petrol (`#0E171C` background, `#121F27` surface, `#182831` raised), not graphite. Light content uses main's light theme.
- Mint is for actions and selected states. In the dark theme that is `#8AD3B8`; in the light theme it is `#287D67`.
- Coral `rimpoAccent.Main` (`#E9765A`) is for attention only: the mention badge in lists, mention highlights in messages, and the new-activity dot on the Activity tab. Plain unread counts stay mint.
- Type is Inter, from main's `--font-primary`, and code uses JetBrains Mono (`--font-mono`). The large screen title is 26 sp at weight 650 with -0.02em tracking. Row names are 16 sp at weight 600.

### App chrome

- **Tab-root header.** The tab-root screens are Rooms, Direct, Activity and My day.
  - The header has a 26 sp large title with the workspace name and a chevron under it. Tapping either opens the space switcher.
  - The workspace tile sits on the left. The user avatar sits on the right and opens Settings.
  - Under the title is a full-width search pill, 46 dp tall and fully rounded, that opens Search.
  - The header is flat, in both themes. A barely visible petrol-on-petrol depth would be allowed; mint or any second hue is not.
- **Filter chips.** Chips are 34 dp tall, fully rounded and filled with no outline. The selected chip uses a mint tint. A chip count uses the coral badge only for "Unread" when it contains mentions; otherwise the badge is mint.
- **Bottom navigation.** It replaces the full-width Material bar.
  - It is a floating pill holding the four tabs: 64 dp tall, radius 32, padding 6. It is up to 328 dp wide, and with the FAB fits a screen of 360 dp. A tab with a longer word is wider than one with a short word. Each has its icon above its label. The active tab gets a mint-tinted pill behind it.
  - It is centered, with the FAB beside it as a separate 64 × 64 dp button with radius 22, mint in the dark theme and `#287D67` in the light theme. The FAB uses `PenSquare` (new message) on Rooms and Direct, and is hidden on Activity. On My day it is a plus sign that creates what the view holds, or asks which on Today.
  - A fade from transparent to the background, behind the bar, keeps list content readable as it scrolls under.
  - The bar sits above `--phone-bottom`, and it hides on pushed screens.
- **Lists.**
  - Rows are 72 dp. Room avatars are 48 dp squares with radius 14, using a tinted background and a Lucide glyph or initials. People avatars are circles with a presence dot.
  - Rooms with agents get a small mint `Bot` tag at the bottom-right of the avatar.
  - Muted rooms show `BellOff` at 50% opacity.
  - "Pinned" and "Recent" section labels appear only when favorites exist.

### Room

- Day separators are centered chips, 12 sp at weight 600, on the raised surface.
- Thread summaries under a root message show as one line: stacked 20 dp avatars of the participants, then "N replies" in mint. Tapping the line opens a pushed thread screen, `/…/room/:roomId/thread/:eventId/`, which has the same timeline and composer as the room. The desktop side panel is never shown on phone.
- Mentions are highlighted with a coral tint and coral text.
- Agent reports render as an inset card on the surface color, with a hairline border and a mint title row.
- The composer is a pill field, 48 dp minimum height and fully rounded, with emoji on the left and attach on the right inside the field. The 48 dp mint send circle appears only when there is text.
- The emoji picker opens as a bottom sheet, not a popout.

### Sign in

- It follows main's new flow: server, then the choose step, then sign in or register, through the same `serverResolve` and step components. The phone presentation differs from desktop:
  - The screen is always dark, using `authTheme`, on petrol lit from the top.
  - The upper part holds the 64 dp app tile, a 30 sp headline "Your team's workspace", and a muted one-line description.
  - The form lives in a bottom sheet with a 28 dp top radius, anchored to the keyboard (`--rimpo-inset-ime`). It has no centered card and no footer.
  - Step changes slide horizontally, reusing main's `StepTransition`.

### Language

- Phone copy goes through i18n (`t()` keys in `public/locales/en.json`). English is the source and fallback. Every key gets an entry in each language of `src/app/languages.ts`, with that language's plural forms; `src/app/languages.test.ts` checks it. The language follows the device unless one is picked in Settings, Appearance.

### Every screen native

- No phone path may land on a desktop Cinny page or a centered modal. That covers:
  - create room, new direct message, join or create a space, the space lobby and explore;
  - every settings sub-page, pinned messages, the emoji and sticker pickers, and the user profile;
  - room settings, invite, report, and confirm dialogs.
- Each becomes a pushed phone screen or a bottom sheet built from the phone chrome.

### App feel and APK

- **Native splash.** The Android 12+ SplashScreen API shows a petrol background and the app icon. The WebView background is set to the theme background before the first paint, so there is no white flash, and the splash holds until the first frame of the React app.
- **No web tells on phone.**
  - No text selection on chrome. Holding a message never selects a word: it opens the action sheet, where "Copy text" copies all of it and "Select", beside the message, opens the whole text to choose a part.
  - `-webkit-tap-highlight-color: transparent`, `overscroll-behavior: none` on app scroll containers (the Android WebView shows no glow), and `touch-action: pan-x pan-y` (no pinch or double-tap zoom; the viewport also sets `maximum-scale=1, user-scalable=no` while the phone UI is up).
  - No hover styles under `(hover: none)`.
  - No focus rings on touch, only `:focus-visible`.
  - No link-styled navigation.
- **Motion.**
  - Pushed screens slide in from the right over 250 ms with standard easing, and the previous screen shifts left 30%.
  - Sheets slide up and follow drag-to-dismiss.
  - Tabs crossfade.
  - All motion respects `prefers-reduced-motion`.
- **Release APK.**
  - R8 minify and resource shrinking for release.
  - Per-ABI splits (`arm64-v8a`, `armeabi-v7a`, `x86_64`) plus a universal APK for the rolling release.
  - The AAB keeps all ABIs.
- **Bundle.** Desktop-only heavy paths (desktop settings modal, call UI, devtools) are lazy-loaded so they don't block phone first paint. The target is first contentful paint of the Rooms screen under 1.5 s on a mid-range device from a warm start, recorded in the device checklist.

## Shared with desktop (2026-12-22)

This section wins over everything above it. The names, colors, motion and gradient rules are in the [design guide](rimpo-design-guide.md) and hold for both platforms.

- **Names.** The tabs are Rooms, Direct, Activity and My day. Where this document says Chats, Conversations, session or Matrix ID, the app says Rooms, device and address. `Sparkles` is not used; agents have the `Bot` icon.
- **Rooms.** Beside the All and Unread chips, a Mentions chip opens Activity on its mentions. It is the only shortcut there, because threads across rooms have no list to lead to.
- **Direct.** A person without a picture has the color of their messages. Messages to myself, the conversation with oneself, is always the first row, with its own icon and its last message under the name.
- **Activity.** "Needs you", "Updates" and "Earlier", the same as on desktop. The chips are All, Mentions and Invites. An invite says who sent it and what it is for, and is answered in the row. A due reminder comes first under "Needs you", with Done and Postpone; those to come are in My day.
- **Explore.** A phone screen: a search field, All, Rooms and Spaces chips, the server it looks at (tap to change it), and rows that open a preview before joining.
- **My day.** Five views under one header: Today, Tasks, Agenda, Notes and Saved. The row of views is 48 dp tall, with a 3 dp line under the open one, and scrolls sideways where the words are long. Changing the view adds no step back. A page of notes is a screen of its own over the tab: its bar is under the status bar, and its tools stay over the gesture bar and the keyboard, with the line being written in view. What was created, finished or removed is confirmed at the bottom for a few seconds, with Undo; a change to a task says so while it is still being sent. Back leaves one step at a time, also in the calendar of a due date.
- **Today.** The hours of the day: what is over is folded in one line, the current time is a red line, and what is next is larger with its actions. Free time of 45 minutes or more offers to be kept for a task. Below are tomorrow in a sentence, today's tasks and the latest notes.
- **Tasks.** One line to add a task, where `#` lists the rooms in 48 dp rows with picture and space, and the chosen one becomes a chip that can be removed. A new task takes its place at once; one that wasn't sent stays, with Try again and Delete. Then Overdue, Today, Next 7 days, Later, No date and Done today. A task opens in a sheet, or beside the list on the desktop.
- **Agenda.** A view of My day. Its days also have the person's appointments, reminders, scheduled messages and time kept for tasks, with or without a connected calendar. On a phone the week is above the hours of a day. List, Day, Week and Month in one control that is remembered; the list is the first. Day and Week are a grid of hours that starts an hour before now, with a line at the current time, events of whole days above it and events at the same time side by side. The grid goes on under the floating bar, and its last hour can be scrolled over it. On a phone a month is a compact grid with 48 dp rows, where up to three dots stand for events and a ring for tasks due, and the chosen day is listed under it with "See the day" to go to its hours; the arrows open another month on its first day, and this one on today. On the desktop a month fills the page with up to three titles a day, and a day opens from anywhere in it. The list has the tasks due as well, and says so when nothing is planned. A phone's week has days of 98 dp, so about three are seen, starting with today, and it scrolls sideways beside its hours. In a month or a day a sideways swipe does what the arrows do. Back from a day opened in a month or a week returns to it. What was just done, with its Undo, is said inside the sheet when one is open. An event opens its details.
- **Status.** The emoji of a person's status is beside their name in Direct, messages and members; the whole status is under the name in a direct chat and in the profile, in place of "Online". It is set in Settings, Account, where the automatic ones can be turned off.
- **Attach.** Photo & video, Camera, File, Poll and Task; under a line, Templates and Schedule message. Where a message can't be scheduled the entry stays and says why under its name. On desktop the plus button opens the same list, without the entries only a phone needs.
- **Scheduled messages.** One row over the message field says how many wait in this conversation and opens them. A text that is no longer scheduled is shown there too, to put back in the field or discard.
- **Settings.** Account, Notifications, Appearance, Devices & security and About, as on desktop. Appearance has theme, the colors of the light and dark themes, text size and message spacing. The layout holds at 125% text.
- **Shared screens.** Loading, connection errors, unknown pages and the start screen look the same on both platforms.

## Reading for one person (2026-12-23)

- "Summarize what I missed" sits under the "New messages" line, when five or more messages were missed and an agent that reads is in the room. The same action and "Find tasks in a transcript" are the first rows of "Ask an agent". A text or subtitle file, and a message of 500 characters or more, has "Find tasks" in its menu. Without such an agent none of these exist.
- One sheet (a dialog on the desktop) goes from the question to the answer. The question is rows of facts: what and from when to when, the agent, who receives it. A limit is said under the row it limits. The solid button names the provider, and nothing is sent before it.
- A summary is a list of plain text, each point with its messages under it as links ("Marina, Today, 6:04 PM"). Opening one closes the sheet; the offer in the room then says "Show my summary".
- Proposed tasks are ticked, except those without an owner: ticking one opens it to choose. Each shows what was said in italics, and the pencil opens the task form. The button counts the tasks it creates.
