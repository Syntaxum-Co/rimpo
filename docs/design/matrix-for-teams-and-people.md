# Matrix for teams and people

How Matrix works, what it means for a small company and for a family, and what rimpo could do
next. The ranked list is a set of proposals, not commitments.

Marks: **[S]** in the Matrix spec (v1.20, December 2026); **[T]** tested here on Synapse 1.166.0;
**[K]** general knowledge, not checked. Statements about rimpo come from reading its code.

## The mental model

- **An address belongs to a server.** `@ana:clinic.example` works like an e-mail address. The
  server's owner creates and closes accounts. An address can't move to another server [K].
- **A room is a shared copy.** Every server with a member keeps the room's messages and settings
  [S]. Inviting a client from another server gives that server a copy. Deleting asks the other
  servers to delete too; it can't force them [K].
- **A space is a room that lists rooms.** Joining it does not join its rooms. Rooms can let the
  space's members in without an invite, but that is checked only when joining: someone removed
  from the space stays in every room, and can still write there [S, T].
- **Permissions are per room.** Each person has a level and each action needs one. The creator of
  a new (version 12) room outranks everyone, for good [S].
- **History has a start.** Newcomers see everything, or messages from their invite or from when
  they join. The setting applies to messages sent after it changes [S].
- **Encryption belongs to devices.** The server holds locked messages; devices hold the keys. A
  recovery key opens the backup. Without another device, that key or an exported file, old messages
  are gone. Encryption can't be turned off in a room [K].
- **An agent is an account.** It reads what a member reads, and what it reads may go to a model
  provider.

## Journey 1: a small company

| Job                    | Matrix gives                                                                         | rimpo today                                                                   | Gap                                                                         | Say                                                     |
| ---------------------- | ------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------- | --------------------------------------------------------------------------- | ------------------------------------------------------- |
| Bring someone in       | Server account or SSO; OAuth sign-in [S]                                             | Password and SSO (`pages/auth/login`)                                         | No OAuth sign-in; no "start here"                                           | "Join these rooms to start"                             |
| Organize teams         | Spaces; rooms open to members                                                        | `create-room/utils.ts` sets the rule                                          | "Ask to join" requests are only timeline lines (`useMemberEventParser.tsx`) | "Rui wants to join. Let in / Decline"                   |
| Work with a client     | Invite across servers; server block lists                                            | "Allow Federation" switch; `/acl` text command                                | Consequences were not stated                                                | "client.example will keep its own copy of this room"    |
| Someone leaves         | Removal per room; admins can lock or suspend an account [S]                          | Remove, one room at a time (`UserModeration.tsx`)                             | Easy to miss rooms                                                          | "Remove from Team and its 6 rooms"                      |
| Keep or delete records | Nothing standard: no retention module in the spec; servers have their own policy [K] | Nothing                                                                       | People can't see the server's policy                                        | "This server deletes messages after 90 days"            |
| Audit                  | Server logs; encrypted text is unreadable to the server                              | Server search skips encrypted rooms (`PhoneSearch.tsx`)                       | The trade-off isn't stated on creation                                      | "Encrypted: search and server agents won't work here"   |
| Use agents             | An account per agent                                                                 | Provider and warning before sending; Gateway agents only in unencrypted rooms | Not listed among who can read                                               | "Triage (agent, OpenRouter) reads this room when asked" |

For a company, room encryption is a real choice, not a default to push: it protects against the
server's operator, and costs search, Gateway agents and audit.

## Journey 2: people

| Job                   | Matrix gives                                                                             | rimpo today                                                              | Gap                                                                                                 | Say                                                       |
| --------------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| Family and friends    | A space and rooms; direct chats                                                          | Direct chats start encrypted; rooms don't                                | Different defaults, unexplained                                                                     | "Encrypted: only the people here can read this"           |
| Join a community      | Public rooms; reports; servers can refuse all invites (`m.invite_permission_config`) [S] | Possible spam grouped, ignore, report                                    | No "nobody can invite me" switch                                                                    | "Who can invite you: anyone / no one"                     |
| Stay private          | Private read receipts; ignore list                                                       | One switch hides reading and typing (`hideActivity`)                     | Other servers see what is sent                                                                      | "Your server and theirs keep this"                        |
| Change phone          | Confirm with another device, or the recovery key; the spec also has QR codes             | Emoji comparison or recovery key (`verify/ProtectDevice.tsx`)            | No QR                                                                                               | "Confirm on your old phone"                               |
| Lose the phone or key | Reset identity; old encrypted messages stay locked                                       | Reset exists on desktop (`settings/devices/Verification.tsx`), not phone | The start checklist doesn't mention the key | "Without your recovery key, old messages can't be opened" |

Android notifications work only while the app runs (README). That matters more to a family than
any feature above.

## Words

| Matrix             | English                         | pt-BR                                   |
| ------------------ | ------------------------------- | --------------------------------------- |
| Homeserver         | Server                          | Servidor                                |
| Matrix ID          | Address (`@name:server`)        | Endereço                                |
| Federation         | People from other servers       | Pessoas de outros servidores            |
| Room / direct room | Room / Direct                   | Sala / Diretas                          |
| Join rule          | Who can join                    | Quem pode entrar                        |
| Restricted         | Space members                   | Membros do espaço                       |
| Knock              | Ask to join                     | Pedir para entrar                       |
| History visibility | Message history                 | Histórico de mensagens                  |
| Power level        | Role: admin, moderator, member  | Papel: administrador, moderador, membro |
| Kick               | Remove                          | Remover                                 |
| Device, session    | Device                          | Dispositivo                             |
| Verify             | Confirm it's you                | Confirmar que é você                    |
| Key backup         | Message backup                  | Backup de mensagens                     |
| Secret storage key | Recovery key                    | Chave de recuperação                    |
| Unable to decrypt  | This device can't open this yet | Este dispositivo ainda não abre isto    |

Today the UI mixes "User ID" and "Matrix ID", "device" and "session", and in Portuguese
"aparelho" and "dispositivo".

## What is rimpo's own

- **Facts at the moment of deciding.** Matrix already knows who can read, from when, and on which
  servers. rimpo can say it in one line at the invite, not in a settings page.
- **Activity as "what needs me".** Invites, requests to join, new devices and agent approvals are
  all events waiting for one person's answer. One list serves an office and a family.
- **Agents as accountable members.** Visible account, provider and rooms, with removal like
  anyone else's.
- **One app across companies.** A client keeps their own server and app. No guest account is needed
  when both servers federate.

## Ranked improvements

"No server" means no server change.

1. **Say what an invite means.** Both. High value, small. _Done on desktop_
   (`utils/roomFacts.ts`, `invite-user-prompt/InviteFacts.tsx`). Phone: add `<InviteFacts>` to
   `phone/room/InviteSheet.tsx`. No server. Verify: rooms with each history setting.
2. **Remove from a space and its rooms.** Companies. High, medium. New `features/offboarding/`,
   `UserModeration.tsx`, phone profile. No server. Show rooms you can't manage; confirm first;
   report each failure. Verify: the person is in none of the listed rooms.
3. **Requests to join in Activity.** Both. High, medium. `pages/client/inbox`,
   `phone/activity`, a way to ask in `join-address-prompt`. No server. Verify: ask, let in, decline
   with two accounts.
4. **Don't lose keys.** People. High, medium. _Partly done:_ when the server says a session only
   expired, the keys stay and the next sign-in uses the same device (`state/expiredSession.ts`;
   tested in Chromium with Synapse's `session_lifetime`). Left: recovery key in the start
   checklist, reset on phone, and a sign-in screen that says whose session expired. No server.
5. **Notifications with the app closed.** People. High, large. `plugins/android`. Needs a push
   gateway. Verify on a device.
6. **Say that leaving a space keeps its rooms.** Both. Medium, small. _Done on desktop_
   (`leave-space-prompt/`); the phone already said it. No server. Verify: leave, count rooms.
7. **"Who can read this" in room info.** Both. High, medium. People, agents with provider, other
   servers, history. Extend `utils/roomFacts.ts`; room settings and `phone/room/RoomInfo.tsx`. No
   server. Verify against members and state.
8. **"Start here" after joining a space.** Companies. Medium, medium. `features/lobby`, using the
   existing "suggested" mark. No server. Verify: a new account joins the marked rooms only.
9. **Refuse all invites.** People. Medium, small. Account settings. Needs spec v1.18 support.
   Verify: an invite fails with `M_INVITE_BLOCKED`.
10. **Explain a locked or suspended account.** Companies. Medium, small. `ClientRoot.tsx`. Needs
    server support. Verify: lock, see the message, unlock with keys intact.
11. **Send keys only to confirmed devices.** Both. Medium, medium. `client/initMatrix.ts`. No
    server, but unconfirmed people and bots stop reading. Verify with one of each.
12. **Show the server's retention period.** Companies. Medium, large. Needs a server-side source;
    nothing standard exists.

## Checked and not checked

Tested against Synapse 1.166.0 with one server: an invite from a confirmed device to an encrypted
room with open history gives the newcomer the earlier keys; from an unconfirmed device it does not;
with history from joining, the server refuses earlier messages. The SDK does this by itself, which is
why the invite now says so. Removal from a space and space-member joining were also tested.

Not confirmed: behavior between two real servers, Tuwunel, how rimpo reacts to locked accounts,
bridges, policy servers, and legal duties for retention or audit. Sliding sync is an accepted
proposal, absent from the v1.20 text; rimpo uses the older sync. Delayed events ("send later") are in v1.20,
but the tested server has them off.
