# Android screen audit: every route and dialog reachable on phone

This audit drives Task 20 ("Every screen native") of the
[Android and phone redesign plan](2026-12-02-android-mobile-redesign.md). Each row is a route or
dialog that a phone user can reach (`ScreenSize.Mobile`). It records how the row rendered before
Task 20 and what the phone shows now.

Legend:

- **Native**: a phone screen or bottom sheet built from the phone chrome (top app bar, list rows,
  sheets). It has 48 dp targets and no folds `Modal`, `Overlay` or `PopOut`.
- **Desktop only**: the desktop surface still exists, but no phone path leads to it.
- **Remaining**: a phone user can still reach a desktop surface. Each one is listed under
  [Remaining rows](#remaining-rows).

Status after Task 20: every route and dialog the phone links to is native, except the rows
under [Remaining rows](#remaining-rows).

## Routes

| Route                                    | Before Task 20                                       | Phone version                                                                                                  |
| ---------------------------------------- | ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `/login`, `/register`, `/reset-password` | Native (earlier tasks)                               | Native                                                                                                         |
| `/home/`, `/direct/`, `/:space/`         | Native Conversations (Task 7)                        | Native                                                                                                         |
| `/home/create/`                          | Cinny's create room page                             | Native **CreateRoom** (`phone/create/CreateRoom.tsx`)                                                          |
| `/direct/create/`                        | Cinny's create chat page                             | Native **NewMessage** (`phone/create/NewMessage.tsx`); `?userId=` opens an existing DM or starts one           |
| `/home/join/`                            | Placeholder (`<p>join</p>`)                          | Remaining (no phone link reaches it)                                                                           |
| `/*/search/`                             | Native PhoneSearch (Task 19)                         | Native                                                                                                         |
| `/*/:room/`                              | Native PhoneRoom                                     | Native                                                                                                         |
| `/*/:room/info/`                         | Native RoomInfo                                      | Native; now links to settings, invite and pinned                                                               |
| `/*/:room/thread/`                       | Native thread (Task 16)                              | Native                                                                                                         |
| `/*/:room/settings/`                     | Did not exist (desktop uses the Room settings modal) | Native **RoomSettings** (`phone/room/RoomSettings.tsx`)                                                        |
| Unjoined room or space (any room route)  | Cinny's JoinBeforeNavigate card                      | Native **JoinPreview** (`phone/create/JoinPreview.tsx`), provided by the phone shell through `JoinPreviewSlot` |
| `/spaces/`                               | Cinny's Spaces page                                  | Native **JoinCreateSpace** (`phone/spaces/JoinCreateSpace.tsx`)                                                |
| `/create/`                               | Cinny's create space page                            | Native **CreateRoom kind="space"**                                                                             |
| `/:space/lobby/`                         | Cinny's Lobby (hover menus, drag and drop)           | Native **SpaceLobby** (`phone/spaces/SpaceLobby.tsx`)                                                          |
| `/explore/*`                             | Cinny's Explore pages                                | Remaining (no phone link reaches them)                                                                         |
| `/inbox/*`                               | Redirects to Activity (Task 12)                      | Native                                                                                                         |
| `/agents/*`                              | Native (Tasks 13 and 14)                             | Native                                                                                                         |
| `/settings/*`                            | Native PhoneSettings (Tasks 17 and 18)               | Native                                                                                                         |
| `/verify-device/`                        | Native ProtectDevice                                 | Native                                                                                                         |

## Dialogs and menus

| Dialog                                                 | Reached from                                         | Before Task 20                                  | Phone version                                                                                                                              |
| ------------------------------------------------------ | ---------------------------------------------------- | ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| New conversation                                       | Conversations FAB                                    | Native sheet                                    | Native; adds "Join or create a space"                                                                                                      |
| Join a room by address                                 | New conversation sheet                               | Native sheet                                    | Native; joins through JoinPreview                                                                                                          |
| Join a space by address                                | Spaces screen                                        | Cinny's JoinAddressPrompt modal                 | Native **JoinRoomSheet** with space copy                                                                                                   |
| Create room modal                                      | Desktop room nav                                     | Modal renderer mounted on phone                 | Desktop only (phone uses `/home/create/`)                                                                                                  |
| Create space modal                                     | Desktop space nav                                    | Modal renderer mounted on phone                 | Desktop only (phone uses `/create/`)                                                                                                       |
| Search modal (Ctrl+K)                                  | Keyboard shortcut                                    | Modal renderer mounted on phone                 | Desktop only (phone uses PhoneSearch)                                                                                                      |
| Room settings modal                                    | Desktop room menu                                    | Modal renderer mounted on phone                 | Desktop only (phone uses `/:room/settings/`)                                                                                               |
| Space settings modal                                   | Desktop space menu                                   | Modal renderer mounted on phone                 | Desktop only; see remaining rows                                                                                                           |
| User profile                                           | Timeline avatar, member row                          | Cinny's UserRoomProfile PopOut                  | Native **UserProfileSheet** (`phone/profile/UserProfileSheet.tsx`)                                                                         |
| Kick, ban, unban, invite back                          | User profile                                         | Cinny's PopOut prompts                          | Native in-sheet confirms                                                                                                                   |
| Invite people                                          | Room info                                            | Cinny's InviteUserPrompt modal (desktop header) | Native **InviteSheet** (`phone/room/InviteSheet.tsx`)                                                                                      |
| Invite people                                          | Room intro (start of the timeline)                   | Cinny's InviteUserPrompt (Overlay and Modal)    | Native **InviteSheet**, owned by PhoneRoom; the button shows only to those allowed to invite                                               |
| Incoming self-verification                             | Unprompted, when another session of the account asks | Cinny's DeviceVerification (Overlay and Dialog) | Native **IncomingVerificationSheet** (`phone/verify/IncomingVerificationSheet.tsx`), injected into Cinny's `ReceiveSelfDeviceVerification` |
| Edit message emoji board                               | Inline editor's emoji button                         | Cinny's EmojiBoard PopOut                       | Hidden on phone (`MessageEditor emojiPicker={false}`); the system keyboard has emoji                                                       |
| Pinned messages                                        | Room header, Room info                               | Cinny's RoomPinMenu in a phone wrapper          | Native **PinnedSheet** (`phone/room/PinnedSheet.tsx`), replaces the wrapper                                                                |
| Reaction viewer                                        | Long press on a reaction                             | Cinny's Overlay and Modal                       | Native **ReactionSheet** (`phone/room/ReactionSheet.tsx`)                                                                                  |
| Emoji and sticker board                                | Composer                                             | Native EmojiSheet, emoji only                   | Native; adds a Stickers tab that sends `m.sticker`                                                                                         |
| Room name, topic                                       | Room settings                                        | n/a                                             | Native TextEditSheet                                                                                                                       |
| Who can join, message history                          | Room settings                                        | n/a                                             | Native PickerSheet                                                                                                                         |
| Enable encryption                                      | Room settings                                        | n/a                                             | Native ConfirmSheet                                                                                                                        |
| Leave room                                             | Room info                                            | Native ConfirmSheet (earlier task)              | Native                                                                                                                                     |
| Message actions, edit, reply                           | Long press on a message                              | Native (earlier tasks)                          | Native                                                                                                                                     |
| Settings sub-dialogs (devices, profile, notifications) | Settings                                             | Native (Tasks 17 and 18)                        | Native                                                                                                                                     |

## Remaining rows

These rows can still reach a desktop surface on phone, or have no phone version yet. Each one
needs its own task.

1. **Image viewer** (moves to Extra D, the full-screen media viewer). `ImageContent` opens
   `ImageOverlay` in a folds `Overlay` and `Modal`.
   It needs a full-screen native viewer with pinch zoom and swipe to dismiss.
2. **File previews** (moves to Extra D). Text and PDF previews in `FileContent` (`PdfViewer`)
   open in an `Overlay`.
3. **Explore** (`/explore/featured/`, `/explore/:server/`). No phone link reaches these routes.
   A deep link still renders Cinny's pages, including the server PopOut.
4. **`/home/join/`.** Cinny's own placeholder route. A phone user joins by address from the
   New conversation sheet instead.
5. **Lobby tools for space admins.** These are adding existing rooms (`AddExisting`), reordering,
   suggested rooms, the hierarchy item menu, space settings and inviting to a space. The phone
   lobby lists, joins and opens children only.
6. **Advanced room settings.** These are the avatar, addresses and publishing, room upgrade,
   permissions and power levels, room emojis and stickers, and developer tools. The phone
   settings screen covers name, topic, who can join, message history and encryption.
7. **Calls.** The call embed and its controls (`CallControls`, `LiveChip`) still use Cinny's
   PopOut menus.
8. **Profile extras.** These are ignore and unignore, mutual rooms, and the power level and
   creator chips (`PowerChip`, `CreatorChip`), which use PopOut menus in Cinny.
9. **File drop zone.** `RoomInput` shows Cinny's drop-zone overlay while files are dragged over
   the room. Touch devices have no drag and drop, so a phone does not reach it; it is listed
   for completeness.

## How the rows were found

Besides the routes, I searched every `components/` and `features/` module that the phone pages
import for `Overlay`, `Modal`, `PopOut` and the `*Prompt` components. Each render site that a
phone path can reach is either replaced above or listed under remaining rows. Message actions,
delete and report use `MessageActionsSheet`; Cinny's hover menu and its dialogs in
`Message.tsx` render only without `onPhoneActions`. The composer's emoji pop-out and agent
dialog render only on desktop: the phone composer uses EmojiSheet and AskAgentSheet.
