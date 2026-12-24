# UX guide

How rimpo's screens behave, on the phone and on the desktop. The [visual direction](rimpo-design-guide.md) covers colors, type and names; the [phone spec](phone-ui-spec.md) covers each phone screen. When a screen and this guide disagree, fix the screen or change the guide in the same commit.

Each rule says what to do and is checkable on a screenshot or by a measurement. "Why" names the published guide behind it; the list is under [Sources](#sources). Where the big companies disagree, or where rimpo decides on its own, it says so.

## The ideas behind it

1. **An option sits next to the thing it changes.** Settings of a space are on that space's row, not in a list of spaces.
2. **One look means one thing.** A radio button always sets a value, red always removes or leaves, a chevron always opens a page.
3. **Space first, lines last.** Draw a line only when it says something that space can't.
4. **Say what will happen before it happens,** and only when it can't be undone.
5. **Everyone can use it:** by touch, by keyboard, with a screen reader, in bright sun.

## Lines

| Where                                                      | Line                                                                            |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Actions in a sheet or menu                                 | None between them. One full-width line before the group that removes or leaves  |
| Rows inside a titled section (settings, room info)         | None. The title and the band between sections group them                        |
| Two groups that do different things in one sheet           | One full-width line between the groups                                          |
| A long list of similar items that has no section around it | Optional line under the text, never under the picture, never after the last row |
| Desktop settings cards                                     | The card's own line between rows, because each row holds a separate control     |

Never put two lines within 20 dp of each other, and never draw a line under the last thing in a group.

Why: Android asks for lists held together by space or by visible dividers, and Material says to use dividers sparingly: full width between unrelated groups, inset between related items with a picture.

## Lists and rows

- The whole row is one target. A second action in a row gets its own 48 dp button at the end, with its own accessible name that includes the item: "Space settings: Northwind".
- A row's title says what it is; the second line shows its current value or one useful fact. Leave the second line out when it would repeat the title or the section.
- Values are short: "Off", not a sentence. The explanation belongs on the page or sheet that the row opens.
- The title has the same weight in every row: value rows, switches and choices.
- A chevron means that the row opens a page or a sheet with more to choose. Rows that act at once have none.
- An icon at the start of a row says what the row is about. An action, such as copying, has its icon at the end, muted and smaller. A row between facts without icons has none at the start, so that all of them share one edge.
- A value to copy, such as an ID, is shown whole, and tapping anywhere in its row copies it. The row says "Copied" in the place of its label, so the value doesn't jump.
- Never cut a setting's value or a button's label. Message previews and topics may be cut.

## Sheets, pages and dialogs

- Use a **sheet** on the phone for a short task about what is on the screen: actions on an item, one choice, one field, one confirmation. Use a **page** for anything longer.
- On the desktop, the same things are a menu, a popover or a dialog.
- One sheet at a time. A second step replaces the content of the first.
- Every sheet has a title on the same left edge as its rows. The message sheet shows the message instead of a title; tapping it opens the whole text, to copy a part.
- A sheet closes by dragging, by tapping outside, by system back and by Escape. A sheet with a form also has a button for it.
- A gesture is always a shortcut: what a long press or a swipe does is also reachable by a visible control.

Why: Apple (sheets, gestures), Nielsen Norman Group (back closes the sheet).

## Actions on an item

- Labels are verbs: Reply, Copy text, Leave. Navigation may use the name of the page: Room info.
- Order: the most used first, then the rest by group, and what removes or leaves last, in red, under the line. Aim for no more than three groups.
- Every action in the group has an icon, or none does. Two different actions in the same sheet never share an icon.
- Hide an action that the person can't use. Disable it only when it will become available on this screen.

Why: Apple (menus, context menus).

## Confirming

- Ask only when the action can't be undone or affects other people. Don't ask for mute, favorite or save.
- The title is the question and names the thing: **Leave general?** The text says what happens: "You will stop getting its messages." The text doesn't repeat the question.
- The buttons are Cancel and the verb from the title: Leave, Delete, Remove. Never OK, Yes or No.
- The button that destroys is filled red, on the right. While it works, it says so ("Leaving…") and doesn't act twice.
- The same action asks the same question everywhere it appears.

Why: Apple (alerts, writing).

## Choosing

| Choice                                  | Control                                                                                        |
| --------------------------------------- | ---------------------------------------------------------------------------------------------- |
| On or off                               | Switch; the whole row toggles it on the phone                                                  |
| One of a few values                     | Radio buttons in a sheet on the phone, a select on the desktop. Choosing applies it and closes |
| Filter of a list                        | Chips above the list                                                                           |
| Moving to another place (space, server) | A list with a check on where you are. This is navigation, not a setting                        |

- A choice called "Default" says under it what the default is.
- A setting that depends on another sits right under it.

Why: Android (settings).

## Settings

- A setting that belongs to one thing lives with that thing: a room's notifications are in the room, a space's name is in the space. The Settings page holds only what applies to the whole app or account.
- Group rows under short titles. A page with 15 or more rows is split.
- A page's title is the same text as the row that opened it.
- Start a label with the word that matters: "Notification sound", not "Enable sound for notifications". Avoid "Set", "Change", "Manage", "Your", and negative labels ("Don't show…").
- Follow the system for theme, language, text size and reduced motion until the person chooses otherwise.

Why: Android (settings), Apple (settings, writing).

## Empty, loading and failed

- An empty screen says what will appear there and how to make it happen. If the next step isn't already visible on the screen, give it a button; if it is, don't repeat it.
- While loading, show the shape of the content. Keep what was already on screen.
- An error stands next to what failed, says what happened and what to do, and offers "Try again" when that can work. No blame, no "Oops", no codes.

Why: Apple (writing).

## Words

- Sentence case everywhere, including group titles in pickers. No capitals for emphasis.
- Use the names in the [visual direction](rimpo-design-guide.md#names), one name for one thing, in all 11 languages.
- On the phone write "tap"; on the desktop "click", or better, neither.
- Text is translated by meaning. Leave room for 40% longer text, and check German, Russian and Portuguese.

## Touch and pointer

- On the phone everything that takes a tap reaches **48 × 48 dp**, even if it is drawn smaller. Extend the target with `TouchTarget` (`src/app/styles/TouchTarget.css.ts`) or an `::after`, and leave the drawing alone.
- On the desktop the target is at least 24 × 24 px, and 32 px for an icon button. Links in a footer or a line of text have no minimum.
- Accepted exceptions, because a larger target would cover its neighbors: names, pictures, quotes and reactions inside the message list, and the emoji board (40 dp). People can also be opened from the room info, and reactions added from the message sheet.

Why: Android (48 dp). Apple's 44 pt is smaller, so 48 covers both.

## Reading

- Text has a contrast of at least 4.5:1, including hints in empty fields, text on tinted buttons, and code. Large text, icons and field borders have at least 3:1.
- Never dim text with `opacity` without measuring the result in both themes.
- Text is 12 sp or larger. The labels of the bottom bar and the times of messages are 11: known, and to be reviewed together with the density of the message list.
- Color is never the only sign: red comes with a verb, unread comes with a number or weight.
- Every control has an accessible name: an icon button through `aria-label`, a field through its `label`, a switch through its row's title (`SettingTile` does it).

Why: Android and Apple (accessibility).

## Writing

Every field for messages (new, in a thread, edited, scheduled, a template) uses the editor in `src/app/components/editor`.

- With "Markdown" on in the settings, `**bold**`, `_italic_`, code, links, lists, quotes and the rest take their style while they are typed. The symbols stay in the text, dimmed. Nothing is replaced under the person's fingers, and the text that is copied, saved or undone is what they typed.
- Only what will be sent with a format looks formatted. The editor and the sent message read the same rules, in `src/app/plugins/markdown`; `markdownRanges.test.ts` compares both on thousands of random texts. A new rule goes in both `parser.ts` and `scan.ts`.
- Symbols that are ordinary writing stay ordinary: `snake_case_words`, `2 * 3 * 4`, `_____`, addresses.
- No style changes the size of the text, so a line keeps its height and the field doesn't jump.
- A new line in a list starts with the next item's symbol. A new line in an empty item ends the list.
- While a keyboard composes a word, its line keeps the pieces it had, and the new styles come when the word is done. Changing the page's text under an Android keyboard makes it lose or repeat letters.

## Motion

The rules in [Motion and softness](rimpo-design-guide.md#motion-and-softness) apply. Motion answers something the person did and shows where things went. With reduced motion on, everything works the same without it.

## Before merging a screen

- [ ] No line between actions or between settings; the destructive group is last, red and under one line.
- [ ] Sheet title and rows share the left edge.
- [ ] A confirmation is question, consequence, Cancel and verb.
- [ ] One value of several uses radio buttons, on or off uses a switch.
- [ ] Nothing important is cut, at 390 px wide and in German.
- [ ] Targets are 48 dp on the phone and 24 px on the desktop, or on the list of exceptions.
- [ ] Contrast is measured in light and dark, including field hints.
- [ ] Every control has an accessible name.
- [ ] Back and Escape close what was opened last.
- [ ] The empty and failed states say what to do next.

## Sources

Read in full in December 2026:

- Android: [Settings](https://developer.android.com/design/ui/mobile/guides/patterns/settings), [Accessibility](https://developer.android.com/design/ui/mobile/guides/foundations/accessibility), [Make apps more accessible](https://developer.android.com/guide/topics/ui/accessibility/apps), [Material components overview](https://developer.android.com/design/ui/mobile/guides/components/material-overview).
- Apple Human Interface Guidelines: [Lists and tables](https://developer.apple.com/design/human-interface-guidelines/lists-and-tables), [Menus](https://developer.apple.com/design/human-interface-guidelines/menus), [Context menus](https://developer.apple.com/design/human-interface-guidelines/context-menus), [Sheets](https://developer.apple.com/design/human-interface-guidelines/sheets), [Alerts](https://developer.apple.com/design/human-interface-guidelines/alerts), [Settings](https://developer.apple.com/design/human-interface-guidelines/settings), [Writing](https://developer.apple.com/design/human-interface-guidelines/writing), [Accessibility](https://developer.apple.com/design/human-interface-guidelines/accessibility).

Known only from search summaries, so check the page before leaning on a detail: Material 3 on [dividers](https://m3.material.io/components/divider/guidelines) and [lists](https://m3.material.io/components/lists/guidelines), Nielsen Norman Group on [bottom sheets](https://www.nngroup.com/articles/bottom-sheet/).

rimpo's own decisions, not taken from a guide: the 20 dp rule for close lines, no lines inside titled sections, the exceptions to 48 dp, and the 40% allowance for translations.
