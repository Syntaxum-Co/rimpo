# My day

My day is the place for what is the person's own: the day by the hour, open tasks, their agenda, notes and saved messages. On phones it is the fourth tab. On the desktop it is in the rail, with the parts and a small month beside them. The client code is in `src/app/features/day/`.

| Address        | What it shows                                                                           |
| -------------- | --------------------------------------------------------------------------------------- |
| `/day/`        | Today: the hours with what is planned and what is free, tasks due, and the latest notes |
| `/day/tasks/`  | Open tasks from every room, and those finished today                                    |
| `/day/agenda/` | List, day, week and month. `?on=2026-12-23` opens a day                                 |
| `/day/notes/`  | The person's pages. `/day/notes/new/` starts one, and an event ID opens one             |
| `/day/saved/`  | Saved messages                                                                          |

`/tasks/`, `/agenda/` and `/saved/` lead to the new addresses.

## Where things are kept

The person's own room is an encrypted room with nobody else in it. Its conversation is **Messages to myself**, the first row in Direct; Notes in My day are pages only. Pages and appointments are kept in that room but are not shown in the conversation, nor as its last message. Tasks made without a room are. Another Matrix app shows all of them.

Nothing is kept on one device only, and nothing here needs a service besides the homeserver. The connected calendars are the exception: they are read through the Gateway and stay in memory ([Calendars](calendar.md)).

| What                 | Where                                                                                         |
| -------------------- | --------------------------------------------------------------------------------------------- |
| Tasks                | Messages in their rooms, with the list in `com.rimpo.my_tasks` ([Tasks](tasks.md))            |
| Time kept for a task | `com.rimpo.task_slots` in account data                                                        |
| Appointments         | An encrypted message in the person's own room, with its time in `com.rimpo.appointments`      |
| Notes                | An encrypted message in the person's own room for each page, listed in `com.rimpo.note_pages` |
| Reminders, saved     | Account data, as described in the [architecture notes](../ARCHITECTURE.md)                    |
| Scheduled messages   | The homeserver, where it supports them ([Scheduled messages](scheduled-messages.md))          |

Account data isn't encrypted, so its lists have IDs and times and never a title or a note. The server can therefore tell when somebody has an appointment, and not what it is about.

A task written in My day without a room goes to Messages to myself, where only the person is. With `#room` it is a message in that room, for everybody in it to see, and the line says so before it is sent.

## The lists

All three have this form, version 1, and at most 100 items:

```json
{
  "version": 1,
  "items": [
    {
      "room_id": "!notes:example.org",
      "event_id": "$event",
      "start_ts": 1798027200000,
      "end_ts": 1798030800000
    }
  ]
}
```

`com.rimpo.note_pages` has no times. `end_ts` is after `start_ts`, both in milliseconds. A write starts from the server's copy, checks afterwards that its change is there, and never replaces a list from a newer version. What this device writes shows at once and stays on the screen until sync brings a list that has it, however long that takes; if the server refuses it, it goes away again and the person is told. A full list drops what is over the longest; the list of pages drops nothing and says that it is full.

## A page of notes

A page is an `m.room.message` with `msgtype` `m.text`, in the person's own encrypted room, so another Matrix app shows it as text and can edit it. Changing it sends an `m.replace` edit.

- `body` has the title in the first line, and the lines of the page after it. Headings start with `# `, items with `- `, and those that can be ticked with `☐ ` or `☑ `.
- `formatted_body` has the same in HTML, with headings, lists, bold and italic. It is read back through a fixed set of tags; everything else becomes plain text.
- `com.rimpo.note` with `{ "version": 1 }` only says that the message is a page. `copy_of` in it is the ID of an edit whose text this page saved from being overwritten.

A page is saved 2.5 seconds after the last key, at least every 20 seconds while typing, when it is closed, and when the app leaves the screen. An unencrypted page may have 44,000 bytes, which leaves room for encryption within the 64 KB of an event. If saving fails, it is tried again while the app is open, and closing the window asks first. The list shows a page from its first letter, and says when it isn't saved yet.

Two devices may change a page at once; nothing is merged or lost without a word:

- If the other device's change arrives while there is unsaved text here, that text becomes a page of its own.
- Otherwise the server's order decides. After each save, the device asks for the edits before its own. If the last one isn't the version it wrote on, the device that saved last makes that text a page of its own, with `copy_of`.
- Both devices say that both texts are in the list. A page deleted elsewhere while there is unsaved text here is written again as a new one.

### Text not saved yet

A page with something left to save is also kept on the device, 0.3 seconds after the last key, so that it survives the app being closed. The next time the app opens, on any screen, it is sent. It is in the IndexedDB database `rimpo-note-drafts`, encrypted with AES-GCM. The key is made on the device and marked as not extractable, so the app can use it but not read it, and the text isn't in the database's files in the clear. That does not protect it from somebody who can run code as this person in the browser, who could read the account's messages too. Drafts of messages to encrypted rooms still stay in memory only.

A draft is deleted when its page is saved, and the whole database at sign-out, so text that was never sent is lost by signing out. It belongs to one account and one tab: other tabs take it only once that tab is closed. Where the browser lacks these features the text stays in memory.

## An appointment

The message has the title, day and room as text, and:

```json
{ "com.rimpo.appointment": { "version": 1, "title": "Dentist", "room": "!room:example.org" } }
```

`room` is optional: it is where the person will be, with a way to open it. Nobody is invited. An appointment made here isn't sent to Google or Outlook, which rimpo can only read.

## The day

Free time is shown from 45 minutes, until 18:00. Reserving it keeps up to an hour for a task, from the next quarter of an hour. What is next, or within an hour, is larger and has its actions beside it.

An appointment closes its form as soon as its message is sent; writing its time to the list goes on behind it. If that fails, the message is deleted and the form opens again with what was typed. The very first one also makes the Notes room, and waits for it to arrive with its encryption.

On a phone, a month is a small grid with the chosen day under it: its events, its tasks and the way to its hours. The green button makes an appointment on that day. The list of the coming days also has the tasks due on each. The week shows about three days from today and goes on sideways with the hours kept at its side. A day opened from the month or the week goes back there, and stays out of the remembered view. In the other views a finger going sideways over the days does the same as the arrows.

A line such as `Send the report Friday #marketing` makes a task with a day and a room. A day counts at the start or the end of the line only, in the app's language. Below the line the app shows what it understood.

Typing `#` lists the rooms where the person may write, the most recently active first, with each room's space. What follows filters them, whatever the case and accents. A press, Enter or Tab chooses; Escape closes the list and leaves the text alone. The chosen room leaves the text and becomes a button under the line, and pressing it takes the room away. A name written or pasted whole works without choosing, and so does its beginning where only one room has it. On the Tasks screen the list opens under the field, over the page and the bottom bar, and ends at the keyboard. In a sheet or dialog it is above the field.

A new task is in its place on the list as soon as it is sent from the line, and says "Sending…" if that takes more than a second. If it can't be sent it stays there as "Not sent", with Try again and Delete, and Today shows it whatever its day. Its words are in memory only, as a draft for an encrypted room is, so closing the app loses them; the browser asks first.

## What was tried

In Chromium at phone and desktop sizes, on a local Synapse, with two sessions of one account: a task from one line, time kept for it, an appointment and a page on both devices, saved messages, and that no title or note is readable in account data or in that room (`my_day` in `tests/phone_smoke.py`). Writing on a phone has a scenario of its own, `note_writing`: the cursor through saves, Enter as Android keyboards send it, and the bars with the system's insets and a keyboard, all simulated. `note_safety` covers a page changed on two devices at once, undoing a deletion, and text written without a network with the app closed before it was sent. With one session: new tasks with every answer of sync and every account data write held back for 4 seconds, the first task of an account, one written without a network and sent later, and rooms chosen after `#` by touch and by keyboard with a simulated keyboard inset (`day_tasks`). The calendars were simulated. The reading of lines, plans, pages and lists has unit tests.

For the phone's agenda (`phone_agenda`), without a connected calendar, with the space of the system's bars and at 360 × 780: months of four, five and six weeks whole over the floating bar, the last hour and the last week within reach at 360 × 640 with text at 125%, an appointment made, changed, deleted and brought back while sync was held and account data took 1.5 seconds each way, and sheets over a simulated keyboard of 300 dp.

Not tried: a physical phone and its keyboard's own suggestions, the native Windows and macOS apps, and pages changed from another Matrix app on a real server.
