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

Nothing is kept on one device only, and nothing here needs a service besides the homeserver. The connected calendars are the exception: they are read through the Gateway and stay in memory ([Calendars](calendar.md)).

| What                 | Where                                                                                  |
| -------------------- | -------------------------------------------------------------------------------------- |
| Tasks                | Messages in their rooms, with the list in `com.rimpo.my_tasks` ([Tasks](tasks.md))     |
| Time kept for a task | `com.rimpo.task_slots` in account data                                                 |
| Appointments         | An encrypted message in the Notes room, with its time in `com.rimpo.appointments`      |
| Notes                | An encrypted message in the Notes room for each page, listed in `com.rimpo.note_pages` |
| Reminders, saved     | Account data, as described in the [architecture notes](../ARCHITECTURE.md)             |
| Scheduled messages   | The homeserver, where it supports them ([Scheduled messages](scheduled-messages.md))   |

Account data isn't encrypted, so its lists have IDs and times and never a title or a note. The server can therefore tell when somebody has an appointment, and not what it is about.

A task written in My day without a room goes to the Notes room, where only the person is. With `#room` it is a message in that room, for everybody in it to see, and the line says so before it is sent.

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

`com.rimpo.note_pages` has no times. `end_ts` is after `start_ts`, both in milliseconds. A write starts from the server's copy, checks afterwards that its change is there, and never replaces a list from a newer version. A full list drops what is over the longest; the list of pages drops nothing and says that it is full.

## A page of notes

A page is an `m.room.message` with `msgtype` `m.text`, in the encrypted Notes room, so another Matrix app shows it as text and can edit it. Changing it sends an `m.replace` edit.

- `body` has the title in the first line, and the lines of the page after it. Headings start with `# `, items with `- `, and those that can be ticked with `☐ ` or `☑ `.
- `formatted_body` has the same in HTML, with headings, lists, bold and italic. It is read back through a fixed set of tags; everything else becomes plain text.
- `com.rimpo.note` with `{ "version": 1 }` only says that the message is a page.

A page is saved 2.5 seconds after the last key, at least every 20 seconds while typing, and when it is closed. An unencrypted page may have 44,000 bytes, which leaves room for encryption within the 64 KB of an event. If another device changed the page meanwhile, what was typed here becomes a page of its own, and the person is told; nothing is merged or lost without a word. If saving fails, it is tried again while the app is open, and closing the window asks first.

## An appointment

The message has the title, day and room as text, and:

```json
{ "com.rimpo.appointment": { "version": 1, "title": "Dentist", "room": "!room:example.org" } }
```

`room` is optional: it is where the person will be, with a way to open it. Nobody is invited. An appointment made here isn't sent to Google or Outlook, which rimpo can only read.

## The day

Free time is shown from 45 minutes, until 18:00. Reserving it keeps up to an hour for a task, from the next quarter of an hour. What is next, or within an hour, is larger and has its actions beside it.

A line such as `Send the report Friday #marketing` makes a task with a day and a room. A day counts at the start or the end of the line only, in the app's language, and the beginning of a room's name is enough where one room has it. Below the line the app shows what it understood.

## What was tried

In Chromium at phone and desktop sizes, on a local Synapse, with two sessions of one account: a task from one line, time kept for it, an appointment and a page on both devices, saved messages, and that no title or note is readable in account data or in the Notes room (`my_day` in `tests/phone_smoke.py`). The calendars were simulated. The reading of lines, plans, pages and lists has unit tests.

Not tried: a physical phone, the native Windows and macOS apps, and pages changed from another Matrix app on a real server.
