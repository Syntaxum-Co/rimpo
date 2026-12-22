/**
 * A person's Matrix client for the tests: matrix-js-sdk with its Rust crypto, as in the app.
 * Reads one JSON request per line on stdin and answers each with one line on stdout.
 * Usage: node matrix_client.mjs <path to matrix-js-sdk>
 */
import { createInterface } from 'node:readline';
import { pathToFileURL } from 'node:url';

// Standard output carries the answers, so the SDK must not log to it.
for (const level of ['log', 'info', 'debug', 'trace', 'warn', 'error']) console[level] = () => {};
const sdk = await import(pathToFileURL(`${process.argv[2]}/lib/index.js`).href);

let client;
let password;

const until = async (check) => {
  const end = Date.now() + 20000;
  for (;;) {
    const value = await check();
    if (value) return value;
    if (Date.now() > end) throw new Error('timed out');
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
};

const crossSign = () =>
  client.getCrypto().bootstrapCrossSigning({
    setupNewCrossSigning: true,
    authUploadDeviceSigningKeys: (request) =>
      request({
        type: 'm.login.password',
        identifier: { type: 'm.id.user', user: client.getUserId() },
        password,
      }),
  });

const operations = {
  async start({ baseUrl, user, password: secret, crossSigned }) {
    password = secret;
    const login = await sdk.createClient({ baseUrl }).loginRequest({
      type: 'm.login.password',
      identifier: { type: 'm.id.user', user },
      password,
    });
    client = sdk.createClient({
      baseUrl,
      userId: login.user_id,
      deviceId: login.device_id,
      accessToken: login.access_token,
    });
    await client.initRustCrypto({ useIndexedDB: false });
    await client.startClient({ initialSyncLimit: 50 });
    await until(() => client.isInitialSyncComplete());
    if (crossSigned) await crossSign();
    return { userId: login.user_id, deviceId: login.device_id, token: login.access_token };
  },
  crossSign,
  async createRoom({ invite, encryption }) {
    const { room_id: roomId } = await client.createRoom({
      preset: 'private_chat',
      invite,
      initial_state: encryption
        ? [{ type: 'm.room.encryption', state_key: '', content: encryption }]
        : [],
    });
    // The room can arrive before its encryption event, and what is sent then goes in the clear.
    if (encryption) await until(() => client.getRoom(roomId)?.hasEncryptionStateEvent());
    return roomId;
  },
  async encryptRoom({ room, encryption }) {
    await client.sendStateEvent(room, 'm.room.encryption', encryption, '');
  },
  invite: ({ room, user }) => client.invite(room, user),
  async join({ room }) {
    await client.joinRoom(room);
  },
  /** Waits until this client knows the member, whose devices then get the room key. */
  async waitForMember({ room, user }) {
    await until(() => client.getRoom(room)?.getMember(user)?.membership === 'join');
  },
  async send({ room, content, type = 'm.room.message' }) {
    await until(() => client.getRoom(room));
    return (await client.sendEvent(room, type, content)).event_id;
  },
  /** Uploads what is already encrypted, as the app does. */
  async upload({ data }) {
    const { content_uri: uri } = await client.uploadContent(Buffer.from(data, 'base64'), {
      type: 'application/octet-stream',
      includeFilename: false,
    });
    return uri;
  },
  async download({ uri }) {
    const url = client.mxcUrlToHttp(uri, undefined, undefined, undefined, false, true, true);
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${client.getAccessToken()}` },
    });
    return Buffer.from(await response.arrayBuffer()).toString('base64');
  },
  async rotate({ room }) {
    await client.getCrypto().forceDiscardSession(room);
  },
  /** The room as this person sees it: decrypted where possible. */
  async read({ room }) {
    const events = client.getRoom(room)?.getLiveTimeline().getEvents() ?? [];
    await Promise.all(events.map((event) => client.decryptEventIfNeeded(event)));
    return Promise.all(
      events.map(async (event) => ({
        id: event.getId(),
        sender: event.getSender(),
        type: event.getType(),
        content: event.getContent(),
        encrypted: event.isEncrypted(),
        failed: event.isDecryptionFailure(),
        shield: event.isEncrypted()
          ? (await client.getCrypto().getEncryptionInfoForEvent(event))?.shieldColour
          : null,
      }))
    );
  },
};

for await (const line of createInterface({ input: process.stdin })) {
  let answer;
  try {
    const { op, ...parameters } = JSON.parse(line);
    answer = { ok: (await operations[op](parameters)) ?? null };
  } catch (error) {
    answer = { error: String(error) };
  }
  process.stdout.write(`${JSON.stringify(answer)}\n`);
}
process.exit(0);
