/**
 * One agent's Matrix crypto state, kept by the Matrix.org Rust library.
 *
 * Reads one JSON request per line on stdin and answers each, in order, with one line on
 * stdout. It never opens a connection: the Gateway sends the requests this returns. Errors
 * are reported as fixed codes, because the library's messages can name users and rooms.
 */
import { createInterface } from 'node:readline';
import crypto from '@matrix-org/matrix-sdk-crypto-nodejs';

const {
  Attachment,
  CollectStrategy,
  DeviceId,
  DeviceLists,
  EncryptedAttachment,
  EncryptionAlgorithm,
  EncryptionSettings,
  HistoryVisibility,
  OlmMachine,
  RequestType,
  RoomId,
  ShieldStateCode,
  UserId,
} = crypto;

const STRATEGIES = {
  cross_signed: CollectStrategy.IdentityBasedStrategy,
  any: CollectStrategy.AllDevices,
};

const nameOf = (codes, value) => Object.keys(codes).find((name) => codes[name] === value);

let machine;

const users = (ids) => ids.map((id) => new UserId(id));

const describe = (request) =>
  request && {
    id: request.id,
    type: nameOf(RequestType, request.type),
    body: request.body,
    eventType: request.eventType,
    txnId: request.txnId,
  };

const operations = {
  async open({ user, device, path, key }) {
    machine = await OlmMachine.initialize(new UserId(user), new DeviceId(device), path, key);
    return { ed25519: machine.identityKeys.ed25519.toBase64() };
  },
  async sync({ toDevice, changed, left, oneTimeKeys, fallbackKeys }) {
    // The result holds decrypted room keys, so it goes no further than this process.
    await machine.receiveSyncChanges(
      JSON.stringify(toDevice),
      new DeviceLists(users(changed), users(left)),
      oneTimeKeys,
      fallbackKeys
    );
  },
  async requests() {
    return (await machine.outgoingRequests()).map(describe);
  },
  async sent({ id, type, response }) {
    await machine.markRequestAsSent(id, RequestType[type], JSON.stringify(response));
  },
  async track({ users: ids }) {
    await machine.updateTrackedUsers(users(ids));
  },
  async query({ users: ids }) {
    return describe(machine.queryKeysForUsers(users(ids)));
  },
  async claim({ users: ids }) {
    return describe(await machine.getMissingSessions(users(ids)));
  },
  async share({ room, users: ids, devices, rotationMs, rotationMessages }) {
    const settings = new EncryptionSettings();
    settings.algorithm = EncryptionAlgorithm.MegolmV1AesSha2;
    // The library takes the rotation period in microseconds.
    settings.rotationPeriod = BigInt(rotationMs) * 1000n;
    settings.rotationPeriodMessages = BigInt(rotationMessages);
    settings.historyVisibility = HistoryVisibility.Joined;
    settings.sharingStrategy = STRATEGIES[devices];
    return (await machine.shareRoomKey(new RoomId(room), users(ids), settings)).map(describe);
  },
  async encrypt({ room, eventType, content }) {
    return JSON.parse(
      await machine.encryptRoomEvent(new RoomId(room), eventType, JSON.stringify(content))
    );
  },
  async decrypt({ room, event }) {
    const decrypted = await machine.decryptRoomEvent(JSON.stringify(event), new RoomId(room));
    const code = decrypted.shieldState(false)?.code ?? ShieldStateCode.None;
    return { event: JSON.parse(decrypted.event), shield: nameOf(ShieldStateCode, code) };
  },
  /** A file of an encrypted room: `info` is what its event says about its key. */
  async openAttachment({ data, info }) {
    const attachment = new EncryptedAttachment(Buffer.from(data, 'base64'), JSON.stringify(info));
    return Buffer.from(Attachment.decrypt(attachment)).toString('base64');
  },
  async sealAttachment({ data }) {
    const attachment = Attachment.encrypt(Buffer.from(data, 'base64'));
    return {
      data: Buffer.from(attachment.encryptedData).toString('base64'),
      info: JSON.parse(attachment.mediaEncryptionInfo),
    };
  },
  async bootstrap() {
    const requests = await machine.bootstrapCrossSigning(false);
    return {
      deviceKeys: describe(requests.uploadKeysReq),
      signingKeys: JSON.parse(requests.uploadSigningKeysReq),
      signatures: describe(requests.uploadSignaturesReq),
    };
  },
};

for await (const line of createInterface({ input: process.stdin })) {
  let answer;
  try {
    const { op, ...parameters } = JSON.parse(line);
    answer = { ok: (await operations[op](parameters)) ?? null };
  } catch {
    answer = { error: true };
  }
  process.stdout.write(`${JSON.stringify(answer)}\n`);
}
// The library aborts the process if the store is still open when Node exits.
machine?.close();
