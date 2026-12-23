# Scheduled messages

rimpo schedules a message with the homeserver's delayed events
([MSC4140](https://github.com/matrix-org/matrix-spec-proposals/pull/4140)). The server holds the
text and sends it at its time, with rimpo open or closed. The feature is still experimental in
Matrix, and Synapse has it off until an administrator sets a limit.

## Turning it on in Synapse

Add this to the top level of `homeserver.yaml` and restart Synapse:

```yaml
max_event_delay_duration: 30d
```

The value is the longest time a message may wait. `30d` suits most teams: people can schedule up
to a month ahead. A number with `s`, `m`, `h`, `d` or `w`, or a plain number of milliseconds, is
accepted; zero is refused at startup. With less than five minutes rimpo treats scheduling as
unusable and says that the limit is too short.

Checked with Synapse 1.166.0.

## Checking it

```sh
curl -s https://matrix.example.org/_matrix/client/versions | grep -o '"org.matrix.msc4140":[a-z]*'
```

It prints `"org.matrix.msc4140":true` when it is on. In rimpo, the row "Scheduled messages" says On,
Off on this server, or Couldn't check: on a desktop in Settings, Messages; on a phone in Settings,
Appearance. rimpo asks the server again each time the composer's menu opens, so nobody has to sign
in again after the change.

## Without it

"Schedule message" stays in the composer's menu with "Off on this server" under it. Tapping it
explains that an administrator can turn it on, and the text stays in the message field. rimpo has
no timer of its own to fall back to: one would send nothing while the app is closed.

## What to know

- **Encrypted rooms:** nothing can be scheduled there. The server would have to hold the text
  unencrypted until its time. If a room becomes encrypted while a message waits, rimpo cancels the
  message and keeps its text on the device. This needs rimpo open on one of the person's devices
  before the message's time; otherwise the server sends it unencrypted.
- **Who can read it:** the server's administrator can read a waiting message, as any message in a
  room without encryption.
- **Signing out** doesn't cancel anything: the server still sends what waits.
- **Leaving the room** cancels it: Synapse drops what the person had scheduled there.
- **Limits:** Synapse holds 100 messages for each person by default.
- **Files, stickers and voice messages** can't be scheduled, only text with its formatting,
  mentions, reply and thread.
