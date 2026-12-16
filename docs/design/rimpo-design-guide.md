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
| canvas            | #FFFFFF | #131A1E |
| surface           | #F3F6F5 | #1A2328 |
| ink               | #192D38 | #F4F8F6 |
| muted             | #637580 | #B4C6C9 |
| border            | #E1E8E6 | #2A363D |
| selected room     | #36515C | #36515C |
| warning           | #92621C | #F5C87C |
| destructive       | #B54747 | #F2A4A4 |

The dark sidebar stays the same in both themes. In dark mode the conversation sits on a near-neutral graphite, so the petrol navigation reads as its own column. Use mint as an accent, never for small text on light backgrounds.

Username and room avatar colors come from eight muted hues (`--mx-uc-1` to `--mx-uc-8` in `src/index.css`). Keep their saturation around 40–60% so they sit with petrol and mint, and keep at least 4.5:1 contrast against the timeline in both themes.

Icons come from [Lucide](https://lucide.dev) (ISC license), wrapped in `src/app/icons`. That module exports an `Icons` object with the same names as folds, so components keep using folds' `<Icon>` for size and color. Strokes are 1.75; an icon marked `filled` (active tab, selected item) gets a 2.25 stroke, because Lucide has no filled variants. Rooms and spaces with a join rule show a small globe or lock badge in the corner. Import `Icons` from that module, not from folds, and add new icons there.

Typography: system sans or Noto Sans. Body 14–15 px, section headers 13 px, room title 20–22 px. Use a 4 px spacing scale, 6–10 px radius for controls, 8–12 px for cards. Prefer thin borders over heavy shadows. Provide accessible focus styles and test contrast.

## Desktop layout

- Left sidebar (~272 px, resizable): workspace switcher, Home, direct messages, inbox, agents; Matrix spaces with nested rooms; direct messages; account and settings.
- Top global bar (64 px): breadcrumbs, global search / Ctrl+K, instance status.
- Main area: room header, messages, files, pins, agents tabs; scrollable timeline; persistent composer and inline thread links.
- Optional right inspector (~340–360 px): agent state, steps, approvals, local/cloud execution context, tool history. It is collapsible and never required to read a conversation.
- Messages use compact rows with avatars, username, timestamp and text; agent identity uses a clearly labelled AI badge (not color alone).
- Show actionable agent approval cards with proposed operation, scope, diff/action review, approve and reject; permission decisions must be enforced by the backend, not just the UI.
- Display verified room encryption, federation, agent/provider access and data boundaries based on actual state. Do not display reassuring badges if the backend cannot prove them.

## Responsive layouts

- Web and desktop (Windows/macOS/Linux) use the same layout and design tokens.
- Tablet: collapse the inspector into a right drawer, keep a narrower room sidebar.
- Phones and Android (up to 750 px wide) use the dedicated phone UI described in the [Android and phone redesign spec](../superpowers/specs/2026-12-02-android-mobile-redesign-design.md): bottom navigation with Chats, Direct and Activity, Agents from the header, settings from the avatar, native screens and bottom sheets instead of desktop dialogs. Keep system back navigation and minimum touch targets of 48dp.
- Preserve system light/dark preferences and offer an explicit override. Provide keyboard navigation, screen-reader names, reduced-motion support, scalable fonts and visible focus.

## Implementation principles

Design references are illustrative, not functional or verified security states. Keep the Matrix core fully usable without the agent runtime. Do not require a Syntaxum account, central telemetry, or third-party AI to use the client. Favor native Matrix SDK capabilities, existing Matrix room semantics and isolated agent extensions. Use real permission and device-verification states, and show where content is sent when external LLMs or tools are selected.

Avoid cloning another proprietary product's visual identity. The desktop concept references familiar channel-based workflows while maintaining original color, typography, layout details and branding.
