# Rimpo — direção visual do cliente

**Conceito:** Matrix-first, AI-native. Um workspace corporativo sóbrio, privado e interoperável, com o chat como experiência principal e os agentes como participantes da equipe. A marca se inspira em 隣保 (rinpo), a cooperação comunitária no Japão.

## Arquivos de marca

- `rimpo-icon.svg`: ícone do aplicativo, 128 × 128, com fundo azul-petróleo e símbolo vetorial.
- `rimpo-logo.svg`: logotipo horizontal para superfícies claras.
- `rimpo-logo-dark.svg`: logotipo horizontal para superfícies escuras.
- Os glifos dos logotipos estão convertidos em curvas; nenhuma fonte externa é necessária.

A identidade visual é original: a letra R é formada por um caminho claro e uma ligação diagonal em verde-menta, evocando colaboração e autonomia.

## Tokens

| Token | Light | Dark |
|--|--|--|
| brand / sidebar | #182C38 | #182C38 |
| brand surface | #203642 | #203642 |
| accent/action | #287D67 | #8AD3B8 |
| accent-on | #FFFFFF | #182C38 |
| accent decorative | #8AD3B8 | #8AD3B8 |
| canvas | #FFFFFF | #15262E |
| surface | #F3F6F5 | #203642 |
| ink | #192D38 | #F4F8F6 |
| muted | #637580 | #B4C6C9 |
| border | #E1E8E6 | #36515C |
| selected room | #36515C | #36515C |
| warning | #92621C | #F5C87C |
| destructive | #B54747 | #F2A4A4 |

Dark sidebar stays consistent across themes. Use mint as an accent, not small text on light backgrounds.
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
- Android: show a room list screen with bottom navigation (Home, Inbox, Agents, Settings). Opening a room opens its timeline with full-width composer; agent activity is a dedicated screen or bottom sheet. Keep system back navigation and minimum touch targets of 48dp.
- Preserve system light/dark preferences and offer an explicit override. Provide keyboard navigation, screen-reader names, reduced-motion support, scalable fonts and visible focus.

## Implementation principles

Design references are illustrative, not functional or verified security states. Keep the Matrix core fully usable without the agent runtime. Do not require a Syntaxum account, central telemetry, or third-party AI to use the client. Favor native Matrix SDK capabilities, existing Matrix room semantics and isolated agent extensions. Use real permission and device-verification states, and show where content is sent when external LLMs or tools are selected.

Avoid cloning another proprietary product's visual identity. The desktop concept references familiar channel-based workflows while maintaining original color, typography, layout details and branding.
