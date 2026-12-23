# Plain notices from any tool with Hookshot

A script, a form or a monitoring tool that can only call an address can post in a room through a
generic webhook of [Hookshot](integrations-hookshot.md). There is nothing to sign, which is also the
limit: **whoever has the address can post**. For events that must be proven, that show as a card with
their own fields, or that start an agent, use the [Gateway's webhooks](../gateway/WEBHOOKS.md).

This refers to **Hookshot 7.7.0**, and was checked in its documentation and source. It was not run
for this guide. [Install it](integrations-hookshot.md#install) first.

## Create it, with an end date

1. Invite `@hookshot:example.org` to the room and give it power level 50.
2. Send `!hookshot webhook backups 90d`. The last part is how long it lives; at least one hour.
   Without it, the webhook never expires.
3. Hookshot sends the address to your private room with it, not to the room.

These settings under `generic:` in `config.yml` are worth having:

```yaml
generic:
  enabled: true
  urlPrefix: https://hookshot.example.org/webhook/
  maxExpiryTime: 90d # nobody can ask for longer
  requireExpiryTime: true # new webhooks only
  sendExpiryNotice: true # says so in the room in the last 3 days
  includeHookBody: false # see below
```

- Leave `enableHttpGet` off, as it is by default. With it, an app that previews links can post by
  opening the address.
- With `includeHookBody` on, the default, everyone in the room can read all that the tool sent in
  the message's source. The [cards for GitHub, GitLab and Figma](integrations-hookshot.md) need it,
  so turn it off only if you don't use them.

## Post

```bash
curl "$ADDRESS" -H 'Content-Type: application/json' \
  -d '{"text": "**Backup** finished: 18.4 GB", "username": "Backups"}'
```

`text` is Markdown. `username` is optional and goes before the text. A body without `text` is posted
whole, as JSON. Keep `$ADDRESS` where the tool keeps its passwords, and never in a repository, a
ticket or a log.

The message shows as text in rimpo, also when the room trusts Hookshot's account.

## When it expires

The address answers 404 and nothing is posted. The date is in the room's state
(`expirationDate` in the webhook's `uk.half-shot.matrix-hookshot.generic.hook` event), so those who
may manage the room's connections can change it. A longer life is a choice, though: a new webhook
with a new address is safer.

## If the address leaked

The address can't be changed, so replace the webhook:

1. Send `!hookshot webhook remove backups`. `!hookshot webhook list` shows the names.
2. Check that the old address is dead. It has to answer 404:

   ```bash
   curl -i -X POST "$OLD_ADDRESS" -H 'Content-Type: application/json' -d '{"text": "test"}'
   ```

3. Create another **with a different name**, for example `!hookshot webhook backups-2 90d`. Hookshot
   keeps the address under the webhook's name, and a name used again could bring the old one back.
4. Give the new address to the tool, and find out where the old one was seen: a repository's
   history, a build log, a screenshot.
5. Look at what was posted meanwhile. The messages come from Hookshot's account whoever sent them, so
   treat their links as suspicious, and remove what isn't yours.
