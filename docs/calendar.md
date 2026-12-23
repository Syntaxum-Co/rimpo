# Calendars

People can connect their own Google or Outlook calendar. They see their coming days in rimpo, and can ask an agent of the Gateway about them. The code is in `gateway/rimpo_gateway/calendars/` and `src/app/features/calendar/`.

It was exercised with simulated Google and Microsoft services. **It has not been tried with a real account of either.**

## What it reads and keeps

- Reading only. rimpo can't create, change or answer an event.
- Of each event: the title, the time, the place, and whether it is free or tentative. Descriptions, guests, attachments and meeting links are dropped in the Gateway. Outlook's permission (`Calendars.ReadBasic`) doesn't even give the text. Cancelled events and those the person declined are left out.
- Only the main calendar of each account.
- Events are never stored. The Gateway keeps one refresh token for each person and service, sealed with AES-256-GCM under a key that is only in a file, and bound to that person. Access tokens are only in memory.
- The Gateway's administrators can't see anyone's events through rimpo. Whoever controls its server and its key could.

## Setting it up

The operator registers an application with each service, once. People then only sign in.

The return address is the same for both, on the public address of the web host's proxy:

```
https://chat.example.com/rimpo-gateway/v1/workspace/calendars/callback
```

### Google

1. In a Google Cloud project, enable the Google Calendar API and the Calendar MCP API (`calendarmcp.googleapis.com`).
2. In Google Auth Platform, fill in Branding. Under Audience choose **Internal** if everyone is in your Google Workspace. **External** needs Google's verification for this permission; until then it only works for the test users you list.
3. Under Data Access add the scope `https://www.googleapis.com/auth/calendar.events.readonly`.
4. Create a client of the type Web application with the return address, and select **Use this client for an AI-powered agent**. The MCP server refuses other clients.

From February 1, 2027 Google wants agents to read its services through its own MCP servers, so that is what the Gateway uses, for the list of events too. See [Google's guide](https://developers.google.com/workspace/calendar/api/guides/configure-mcp-server) and check the limits and terms of your project there.

### Outlook

1. In Microsoft Entra, register an application with the return address, of the type Web.
2. Add the delegated Microsoft Graph permissions `Calendars.ReadBasic` and `offline_access`.
3. Create a client secret, and note when it expires.

`RIMPO_OUTLOOK_TENANT` says who can sign in: `common` for work and personal accounts, `organizations`, `consumers`, or the ID of your tenant. An organization can require an administrator's consent.

### The Gateway

| Variable                                                      | What it is                                                                                  |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `RIMPO_CALENDAR_URL`                                          | The public address up to `/rimpo-gateway`, such as `https://chat.example.com/rimpo-gateway` |
| `RIMPO_CALENDAR_KEY_FILE`                                     | A file with at least 32 random characters, for example from `openssl rand -hex 32`          |
| `RIMPO_GOOGLE_CLIENT_ID`, `RIMPO_GOOGLE_CLIENT_SECRET_FILE`   | Google's client. Leave both out to not offer Google                                         |
| `RIMPO_OUTLOOK_CLIENT_ID`, `RIMPO_OUTLOOK_CLIENT_SECRET_FILE` | Microsoft's client. Leave both out to not offer Outlook                                     |
| `RIMPO_OUTLOOK_TENANT`                                        | Optional. `common` if not set                                                               |

[`gateway/compose.calendars.yaml`](../gateway/compose.calendars.yaml) sets them. With none of them the feature is off and the app doesn't show it. The key files must be readable by UID 65532. If the key changes, people sign in again.

The code of the sign-in comes back in the address. The bundled nginx configuration keeps that address out of its log; do the same in any other proxy in front.

## Signing in

1. The app asks for a sign-in and opens its address in the browser. The Gateway ties it to the person's Matrix account, with a state and PKCE, for 10 minutes.
2. The person allows the access. Google and Microsoft send the browser back to the Gateway.
3. The page shows a code of eight characters and the Matrix account it is for. The person types it in rimpo.

The code is there because the address of a sign-in can be sent to somebody else. Without it, a person tricked into opening it would connect their own calendar to the sender's account. It works once, for the account that started, with five tries.

Disconnecting deletes the token. Google is told as well. Microsoft has no way for an app to give back its access, so the app says where the person can remove it.

In the native apps, links to other sites open in the person's own browser, which Google requires for signing in.

## Asking an agent

Only the person sees the question and the answer. They aren't posted in a room, and aren't in the agent's history. As with [catching up](catch-up.md), there are two steps: the first answers with the events that would be sent, and the app shows them with the name of the provider. The second reads the calendar again and sends exactly that, or nothing if something changed in between.

The person has to be able to call the agent in some room, and that room has to share with the agent's provider. The room is only what allows it, and gets nothing. A question counts against the agent's daily limit.

If one of the person's calendars can't be read, the question isn't sent: an answer about half of the events could be wrong. Titles and places are other people's text. They go to the model as quoted material, in a call without tools. The app shows the words of the answer as plain text, next to the events they came from.

The provider receives the question, the time it is for the person, and the events, under its own terms.

## The API

Under `/v1/workspace`, with the person's Matrix access token. Unknown fields are refused, and no answer may be cached.

| Request                                 | Body                                                     | Answer                                         |
| --------------------------------------- | -------------------------------------------------------- | ---------------------------------------------- |
| `GET /calendars`                        |                                                          | For each service: `connected`, `sign_in_again` |
| `POST /calendars/{service}/sign-in`     | `language`                                               | `url`                                          |
| `POST /calendars/{service}/code`        | `code`                                                   |                                                |
| `DELETE /calendars/{service}`           |                                                          | `revoked`                                      |
| `POST /calendars/events`                | `first`, `last`, `zone`                                  | `events`, `more`, `unavailable`, `calendars`   |
| `POST /rooms/{room}/calendar/question`  | `first`, `last`, `zone`, `agent` (Matrix ID), `question` | `id`, `provider`, `events`, `more`             |
| `POST /rooms/{room}/calendar/{id}/send` | `first`, `last`, `zone`, `question`, `language`          | `provider`, `model`, `points`                  |

`service` is `google` or `outlook`. `first` and `last` are days, at most 42 of them, and `zone` is an IANA time zone. An event has `service`, `title`, `place`, `free`, `tentative`, and either `start` and `end`, or `first_day` and `last_day` when it takes whole days. At most 250 are returned, and at most 100 go to a provider; `more` says that there were others. A point is `{"text", "events"}`.

| Status | Meaning                                                                                      |
| ------ | -------------------------------------------------------------------------------------------- |
| 401    | No valid Matrix session                                                                      |
| 403    | This person can't call this agent there, or is an agent                                      |
| 404    | The service isn't set up or isn't connected, or the confirmation is unknown, used or expired |
| 409    | `sign in again`, or the calendar, the question or the agent isn't what was confirmed         |
| 422    | Not valid, or a wrong or expired code                                                        |
| 429    | The agent's daily limit                                                                      |
| 502    | The calendar, the homeserver or the provider failed                                          |
| 503    | Too many readings at once                                                                    |

## Status

While an event is on, the person's [status](status.md) says that they are in a meeting, without which one. The person is told before connecting, and can turn it off.
