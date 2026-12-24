# Rimpo client visual direction

**Concept:** Matrix-first, AI-native. A calm, private and interoperable workplace where chat is the main experience and agents take part as members of the team. The name comes from 隣保 (rinpo), the Japanese idea of neighbors who help each other.

## Brand files

- `rimpo-icon.svg`: app icon, 128 × 128, petrol-blue background with a vector mark.
- `rimpo-logo.svg`: horizontal logo for light surfaces.
- `rimpo-logo-dark.svg`: horizontal logo for dark surfaces.
- Logo lettering is converted to outlines, so no external font is needed.

The identity is original. The R is drawn as a light path joined by a mint diagonal, a nod to collaboration and autonomy.

## Tokens

| Token             | Light   | Dark    |
| ----------------- | ------- | ------- |
| brand / sidebar   | #182C38 | #182C38 |
| brand surface     | #203642 | #203642 |
| accent/action     | #287D67 | #8AD3B8 |
| accent-on         | #FFFFFF | #182C38 |
| accent decorative | #8AD3B8 | #8AD3B8 |
| canvas            | #FFFFFF | #121F27 |
| surface           | #F3F6F5 | #182831 |
| ink               | #192D38 | #F4F8F6 |
| muted             | #637580 | #B4C6C9 |
| border            | #E1E8E6 | #2A363D |
| selected room     | #36515C | #36515C |
| warning           | #92621C | #F5C87C |
| destructive       | #B54747 | #F2A4A4 |

The icon rail is petrol in both themes. In the light theme the list beside it (rooms, people, Activity, Explore) is a light surface with ink text; in the dark theme it is petrol like the rail, and the conversation is a darker shade of the same petrol. Use mint as an accent, never for small text on light backgrounds.

Username and room avatar colors come from eight muted hues (`--mx-uc-1` to `--mx-uc-8` in `src/index.css`). Keep their saturation around 40–60% so they sit with petrol and mint, and keep at least 4.5:1 contrast against the timeline in both themes.

Icons come from [Lucide](https://lucide.dev) (ISC license), wrapped in `src/app/icons`. That module exports an `Icons` object with the same names as folds, so components keep using folds' `<Icon>` for size and color. Strokes are 1.75; an icon marked `filled` (active tab, selected item) gets a 2.25 stroke, because Lucide has no filled variants. Rooms and spaces with a join rule show a small globe or lock badge in the corner. Import `Icons` from that module, not from folds, and add new icons there.

Typography: Inter, and JetBrains Mono for code. Body 14–15 px, section headers 13 px, page titles 20–28 px. Use a 4 px spacing scale. Radii: 8 px for controls, 12 px for menus and cards, 14 px for panels, 28 px for sheets. Prefer low-contrast hairlines; only floating things (menus, dialogs, the phone's bar) cast a shadow. Numbers that change use tabular figures. Text keeps at least 4.5:1 contrast, and focus is always visible.

## Names

One word for one thing, on every platform and in every language. The full glossary, with the Portuguese words, is in [Matrix for teams and people](matrix-for-teams-and-people.md).

- Places: Rooms, Direct, Activity, My day, Agents, Explore, Search, Settings.
- Notes are the pages in My day. The conversation with oneself, first in Direct, is Messages to myself, with a different icon.
- Actions: Sign in, Sign out, Forgot password?, New message, Create room, Create space, Leave room, Leave space, Mark as read.
- Things: a person or a room has an **address** (not a Matrix ID or user ID), a sign-in is a **device** (not a session), and the homeserver is the **server** (not a workspace). The people who run it are the server's administrators.
- Sentence case everywhere. An address is never used as a title when there is a name.
- Copy says what happens, without filler. Every string goes through `t()` with English and Portuguese entries.

## Desktop layout

- **Icon rail.** Petrol, with labels under the icons: Rooms, Direct, Activity, My day, Agents, Explore and Search, then the spaces, and your account at the bottom.
- **List.** Beside the rail: the rooms of a space, the people, the servers in Explore, or the Activity items. All use the same surface, header height and hairline.
- **Content.** The conversation, or the page that was opened. Details of a room open in a panel at its right and can be closed; they are never needed to read the conversation.
- **Activity.** The list stays while an item is read and answered beside it. "Needs you" holds invites, mentions and replies; "Updates" holds the rest; what was read moves to "Earlier". Each item has one line above it that says why it is there.
- **My day.** The person's own things in one place, instead of an entry in the rail for each: Today, Tasks, Agenda, Notes and Saved messages, with a small month under them. Work that belongs to a conversation always has a way back to it.
- **Switcher (Ctrl+K).** Goes to a room, a person or a space, and does things such as New message and Create room. It looks at names; Search looks inside messages. The keyboard shortcuts dialog lists only shortcuts that work.
- **Settings.** Account, Notifications, Appearance, Devices & security and About are the same on desktop and phone, with the same names and choices. Agents shows for those who can manage them. Messages, Emojis & stickers and Developer tools are desktop only.
- **Forms.** The name comes first, and what few people change is under "Advanced options". Creating a room asks the same things in the same order on desktop and phone.
- **Space lobby.** Its rooms are rows like the room list's, with the topic. The whole row opens the room.
- Messages are compact rows with avatar, name, time and text. Agents carry a labelled badge, not only a color.
- Agent approvals show the proposed operation and its scope. The backend enforces the decision, not the UI.
- Show encryption, federation and agent access from real state. Never show a reassuring badge that nothing proves.

## Consistency rules

How screens behave (lines, sheets, confirmations, choices, settings, targets) is in the [UX guide](ux-guide.md), with a checklist to go through before merging a screen.

- **Unread:** the name turns bold. The count is mint. A mention or an invite is coral (`rimpoAccent`), the only use of coral. A muted room is dimmed, with a crossed bell. Badges are never black, white, grey or red.
- **Avatars:** people are circles, rooms and spaces are rounded squares. A person without a picture has the same color in lists, messages and Activity: it comes from their address, not from the room.
- **Buttons:** one solid primary button per view. The others are tinted or outlined in the palette, never neutral grey, brown or black.
- **Icon buttons** have an accessible name and a tooltip, and at least 32 px of hit area on desktop and 48 px on phones.
- **Errors** say what failed and what to do. Exception names and server codes stay in the logs.

## Motion and softness

- Motion comes from `src/app/styles/Motion.css.ts`: opacity and transform only, at most 250 ms (450 ms for the bell). Nothing loops except a spinner, a loading placeholder and the typing dots. Everything stops with reduced motion.
- An icon moves once, when it tells you something: the bell rings on hover, a gear turns, an arrow nudges.
- A pressed control gives a little. New content fades in; it does not fly.
- **Gradients** are soft, stay within one hue (mint in light themes, petrol in dark ones) and always fade into the background. They mark where something begins: the sign-in screen (lit from the top, over a still grid that fades away), the top of the desktop navigation, desktop pages that open with a large title, a space's cover, the header of the phone's tabs and the cover of a person's card (in their own color). The styles are in `src/app/styles/Wash.css.ts`. Messages, lists, cards, buttons, text and borders stay flat; no blends between other hues and no animated backgrounds.
- The result must not look generated: no marketing cards inside the app, sparkle icons, glass blur, oversized centered headings, an icon in a tinted tile on every row, colored left borders on cards, or everything as a pill.

## Responsive layouts

- Web and desktop (Windows/macOS/Linux) use the same layout and design tokens.
- Tablet: collapse the inspector into a right drawer, keep a narrower room sidebar.
- Phones and Android (up to 750 px wide) use the dedicated phone UI described in the [Android and phone redesign spec](phone-ui-spec.md): bottom navigation with Rooms, Direct, Activity and My day, Agents from the header, settings from the avatar, native screens and bottom sheets instead of desktop dialogs. Keep system back navigation and minimum touch targets of 48dp.
- Preserve system light/dark preferences and offer an explicit override. Provide keyboard navigation, screen-reader names, reduced-motion support, scalable fonts and visible focus.

## Implementation principles

Design references are illustrative, not functional or verified security states. Keep the Matrix core fully usable without the agent runtime. Do not require a Syntaxum account, central telemetry, or third-party AI to use the client. Favor native Matrix SDK capabilities, existing Matrix room semantics and isolated agent extensions. Use real permission and device-verification states, and show where content is sent when external LLMs or tools are selected.

Avoid cloning another proprietary product's visual identity. The desktop concept references familiar channel-based workflows while maintaining original color, typography, layout details and branding.
