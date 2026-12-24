# Tasks

A task is an ordinary message in a room that also says, for apps that know this contract, what has to be done, by whom and by when. Other Matrix clients show it as text. In an encrypted room it is encrypted like any other message. The client code is in `src/app/features/tasks/`.

The keys below are read as untrusted input. Anything that doesn't match, or has another `version`, is ignored, and the message shows as the text it is.

## The task: `com.rimpo.task`

```json
{
  "type": "m.room.message",
  "content": {
    "msgtype": "m.text",
    "body": "Task: Send the poster to the printer\nOwner: Bob\nDue: Thursday, December 24, 2026",
    "m.mentions": { "user_ids": ["@bob:example.org"] },
    "m.relates_to": { "m.in_reply_to": { "event_id": "$message" } },
    "com.rimpo.task": {
      "version": 1,
      "title": "Send the poster to the printer",
      "owner": "@bob:example.org",
      "due": "2026-12-24",
      "source": "$message"
    }
  }
}
```

| Field     | Rule                                                                                                                                                                           |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `version` | The integer `1`.                                                                                                                                                               |
| `title`   | Plain text on one line, not blank. Control and text-direction characters become spaces, and it is cut to 200 characters.                                                       |
| `owner`   | A Matrix user ID of at most 255 characters.                                                                                                                                    |
| `due`     | Optional. A day in the calendar, `YYYY-MM-DD`, that exists. It has no time and no time zone: it is the same day for everyone, and overdue once it is over where the reader is. |
| `source`  | Optional. The event ID of the message it was made from, in the same room.                                                                                                      |

- The body is in the language of whoever creates the task. `formatted_body` says the same, with the owner as a link and every value escaped.
- `m.mentions` names the owner only when that is someone else. Otherwise it is `{}`, so that a name in the text notifies nobody.
- A task made from a message replies to it, and stays in its thread.
- The task is read from the event as it was first sent. `m.replace` edits change what other apps show and nothing else, and the app doesn't offer to edit a task's message.
- Nothing in the contract needs a person at the keyboard: code can send the same event.

## Changes: `com.rimpo.task.change`

`m.replace` counts only from the original sender, so it can't let an owner finish a task that someone else made. A change is a message of its own that references the task:

```json
{
  "msgtype": "m.notice",
  "body": "Done: Send the poster to the printer",
  "m.mentions": {},
  "m.relates_to": { "rel_type": "m.reference", "event_id": "$task" },
  "com.rimpo.task.change": { "version": 1, "done": true }
}
```

It holds one or more of `done` (boolean), `owner` (user ID) and `due` (a day, or `null` for none). One malformed field makes the whole change invalid.

Changes show in the conversation as a line of text, in rimpo as in other apps, so everyone can see who did what. They are notices, which notify nobody. The exception is giving the task to someone else: that is an `m.text` that mentions the new owner, because push rules drop mentions in notices.

**Who may change a task.** Whoever created it, and everyone it was ever given to by someone who could. Changes from anyone else are ignored, by every client in the same way. The homeserver decides who may post in the room at all. Someone who left later keeps the changes they made; otherwise a departure would rewrite what was done. A moderator can delete a task or a change like any message.

**How changes settle.** `done`, `owner` and `due` each take the value of the last valid change that names them, so two people who change different things at once both get their way. "Last" is by `origin_server_ts`, then by event ID. Every client has both, whatever the order of arrival. This device's own changes that sync has not brought back come after those, in the order they were made. The server times come from the sender's homeserver: one with a wrong clock can make its users' changes win or lose against later ones. Only people who may change the task gain anything from that.

**Encrypted rooms.** Title, owner, date and changes are encrypted. The relation (`m.relates_to`) isn't, in Matrix: the server sees that a message references another, not what it says.

## My tasks

The list is a view of [My day](my-day.md). It has open tasks whose owner is the person, in rooms they are in. Leaving a room takes its tasks off the list at once; joining it again brings back those still on record.

The server can't search encrypted rooms, so each device reads what it receives and keeps the result in private account data, `com.rimpo.my_tasks`:

```json
{ "version": 1, "items": [{ "room_id": "!room", "event_id": "$task" }] }
```

What a device finds, or the person makes on it, is shown there at once, before the account has it. The client also follows the echo of its own messages: the SDK doesn't announce them again when they come back over sync.

Account data isn't encrypted, so it has IDs only. The server can tell from it which messages are the person's open tasks, not what they say. It holds at most 300, and an app never writes over a newer version. The list is only a way to find tasks: what is shown is read from the room each time.

Each device remembers the last message it read in every room (IDs, times and pagination tokens, in local storage). After a time away it reads back to that message, up to 1,000 messages for each room at once. A task that couldn't be loaded is tried again, also after a restart.

### What it can miss

- **Before the first use.** A device that never read a room starts with the messages the first sync brings. Tasks older than that, from before anyone's rimpo app recorded them, aren't found.
- **A long time away.** Past 1,000 messages in a room, the list says which rooms weren't read to the end and offers to look further back. This is told only on the device that was away.
- **Replies in threads.** They are read as they arrive. Those from while the device was away are found if they are in the room's history that it reads back.
- **Messages without a key.** They are checked when the key arrives while the app is open. A key that comes after a restart isn't noticed. A task already on the list that can't be read is counted at the top, not left out.
- **Many changes.** The newest 500 references to a task are read.
- **More than 300 open tasks.** The list says that it is full.

Opening a room repairs the list: a task card on screen that is open, belongs to the person and isn't listed is added.
