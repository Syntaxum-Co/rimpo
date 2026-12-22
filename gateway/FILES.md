# Questions about CSV and Excel files

Someone in a room can reply to a CSV or XLSX file and ask an agent about it. The Gateway reads the
file and does the arithmetic; the model decides what to compute and explains the result. The agent
can also send a result back as a file. Any agent with [autonomous tools](AUTONOMOUS_TOOLS.md)
can do this, and nothing else needs configuring.

## Asking

In rimpo, reply to the file and choose **Ask** and the agent's name, or mention the agent. Before
sending, the composer says which provider the question goes to and what of the file goes with it.
Sending is the confirmation. Other clients can send the same message:

```json
{
  "msgtype": "m.text",
  "body": "--openrouter what is the total by city?",
  "m.mentions": { "user_ids": ["@agent:example.org"] },
  "m.relates_to": { "m.in_reply_to": { "event_id": "$file" } },
  "com.rimpo.agent.file": { "version": 1, "event_id": "$file", "language": "pt-BR" }
}
```

- The event ID must be the one the message replies to, so the room sees which file is read. A
  request that doesn't match, or of another version, is ignored.
- A file is never read because it was posted, or because someone mentioned the agent in a reply
  without this field.
- Every check of an ordinary request applies, again when it runs: sender policy, both memberships,
  confirmed provider and daily limit. The Gateway fetches the event itself, from that room, with the
  agent's account, and downloads only from its own homeserver.
- `language` is optional and picks the language of a refusal: Portuguese, or else English.

If the file can't be read the agent says why in a reply. The provider isn't called, but the request
counts towards the daily limit. The history has `file_refused` and a reason such as `too_large`.

## What goes to the provider

With the question: the file's name, its sheets, the number of rows, the names and types of up to 60
columns, and the first 5 rows, with long cells cut. At most about 5,000 bytes. After that, the result
of each query the model asks for, up to 50 rows and the same size. The file itself is never sent.

This is a limit on quantity, not on content: a model can ask for rows, and several queries can cover
more of a small file.

## What it computes

The model fills in a typed query, checked by Pydantic: filters, groups (with dates by year, month or
day), count, distinct, sum, average, minimum, maximum, share, columns, sorting and a limit. There is
no SQL, formula or code. Arithmetic is decimal and exact, so 0.1 + 0.2 is 0.3. Results can feed the
[tables and charts](README.md#answers-with-data) of an answer. The model still writes the
answer, so it can misquote a figure or choose the wrong column.

- **Formats.** CSV may use `;`, `,`, tab or `|`, in UTF-8, UTF-16 or Windows-1252, with numbers such
  as `1.234,56`, `1,234.56` or `R$ 10,00`, and dates such as `31/12/2026`.
- **Ambiguity.** If nothing in a column says whether `1.234` is a thousand or one and a bit, or
  whether `03/04` is in March or April, the column is reported as ambiguous and a query that needs
  it fails until a format is named. The agent is told to ask.
- **Cells left out.** A result says how many cells weren't numbers or dates.
- **Excel.** Formulas are never calculated. The value Excel saved is used and the agent is told so,
  as well as of formulas with no saved value. Hidden sheets are marked. `.xls` and files with a
  password are refused.

## Limits

| What                          | Limit                                       |
| ----------------------------- | ------------------------------------------- |
| File                          | 10 MB                                       |
| XLSX once unpacked            | 100 MB, 1,000 entries, counted while opened |
| Table                         | 100,000 rows, 200 columns, 2 million cells  |
| Sheets                        | 50                                          |
| Memory and CPU of its process | 1 GB, 40 seconds                            |
| Files sent back in one answer | 3, of 10 MB each                            |

The Gateway needs that memory free for each file being read at the same time.

## The isolated process

Each file is parsed in a process of its own, which ends with the request. It gets the bytes through
a pipe and an empty environment. Before it sees the file it gives up the right to open files, sockets
and processes (`RLIMIT_NOFILE`, `RLIMIT_NPROC` and `RLIMIT_FSIZE` of zero) and limits its memory and
CPU. If it crashes or runs out of either, the file is refused and the Gateway goes on.

It runs as the Gateway's own user, without a separate container, namespace or seccomp filter. An
attacker who gained code execution through a parser bug could still make other system calls.
`RLIMIT_NPROC` doesn't bind root, so run the image as its default user.

## What a file says is untrusted

A cell can hold instructions meant for the model. From the start of a request about a file, the run
can't save notes, delegate, use tools that read from the network, or create, change or publish tools,
and its answer has no buttons. Reading a [connected service](CONNECTIONS.md) still takes an
administrator's approval, which shows the arguments. The answer's text can still be influenced by the file.

## Files sent back

`send_file` writes a query's result as CSV or XLSX and posts it as `m.file` in reply to the request,
after the same access checks as an answer. The CSV follows the source's delimiter and decimal mark.
File names are cleaned. In CSV, text that a spreadsheet would run as a formula gets a leading `'`. In
XLSX such text is stored as text.

## Encrypted rooms

The file's event is decrypted with the [agent's own device](ENCRYPTED_ROOMS.md), then the attachment,
after checking its hash. A file sent in the clear, from a device the agent doesn't trust or from
before it had the key is refused. Files sent back are encrypted before upload, without their name.
If the room turns encryption on in between, the file isn't posted; the upload stays on the
homeserver without a message that points to it.

The file, its name and the results exist only in memory. MongoDB keeps the ID of the file's event and
the language; the log keeps neither.

## Dependencies

[python-calamine 0.11.0](https://pypi.org/project/python-calamine/0.11.0/) (MIT) reads XLSX and
[XlsxWriter 3.3.7](https://pypi.org/project/XlsxWriter/3.3.7/) (BSD-2-Clause) writes it. Both come as
wheels, so the image needs no compiler. CSV uses Python's standard library.
