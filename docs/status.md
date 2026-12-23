# Status

A person's status is an emoji and a few words beside their name. rimpo sets it while they are in a call or in an event of a connected calendar, and they can write their own.

## Where it is kept

The status others see is the `status_msg` of the person's Matrix presence, for example `☎️ In a call`. Other Matrix apps that show presence show it too. The display name is never changed, because that would post a notice in every room.

What the person chose is in their account data, under `com.rimpo.status`, so that all their devices agree:

| Field           | Meaning                                                                         |
| --------------- | ------------------------------------------------------------------------------- |
| `version`       | `1`. Anything else is read as if nothing was chosen.                            |
| `text`          | The person's own status, at most 100 characters. Absent when there is none.     |
| `until`         | When it ends, in milliseconds since 1970. Absent when it doesn't end by itself. |
| `call`, `event` | Whether a call or a meeting may be said. Both are on until turned off.          |

## Which one is shown

1. A call, on any device of the person. It is read from their call membership in the rooms.
2. What they wrote, until it ends.
3. A meeting: an event with a time that is on now and is neither free nor unconfirmed. Whole days don't count. The status never has the event's title, place or calendar.

A status that another Matrix app set stays until rimpo has something to say.

## Limits

- A rimpo app of the person has to be open to change the status. A meeting that starts while all are closed isn't shown. One that ends then is hidden from rimpo's users while the person is offline, but another Matrix app may still show it.
- Calendars are read every 10 minutes, so an event added just before it starts can be missed at first.
- A homeserver with presence turned off shows no status.
- By default Synapse takes one change of presence every ten seconds per person, each sync counting as one, so a status can take that long to change. rimpo waits as long as the server asks and tries again.
- Synapse doesn't send the presence of people who are offline when an app starts from nothing, so the status of someone away can be missing until they come back.
- The words are in the language of the person whose status it is.
