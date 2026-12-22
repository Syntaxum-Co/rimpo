import { MatrixEvent } from 'matrix-js-sdk';
import { describe, expect, it } from 'vitest';
import { getRowEventType } from './matrix-crypto';

type Crypto = Parameters<MatrixEvent['attemptDecryption']>[0];

const encryptedEvent = () =>
  new MatrixEvent({
    event_id: '$event',
    type: 'm.room.encrypted',
    room_id: '!room:example.org',
    sender: '@alice:example.org',
    content: { algorithm: 'm.megolm.v1.aes-sha2' },
  });

const withoutKey = {
  decryptEvent: async () => {
    throw new Error('missing key');
  },
} as unknown as Crypto;

const withKey = {
  decryptEvent: async () => ({
    clearEvent: { type: 'm.room.message', content: { msgtype: 'm.text', body: 'hello' } },
  }),
} as unknown as Crypto;

describe('getRowEventType', () => {
  it('keeps the encrypted row until the event is decrypted', async () => {
    const event = encryptedEvent();
    expect(getRowEventType(event)).toBe('m.room.encrypted');
    await event.attemptDecryption(withoutKey);
    expect(event.getType()).toBe('m.room.message');
    expect(getRowEventType(event)).toBe('m.room.encrypted');
    await event.attemptDecryption(withKey);
    expect(getRowEventType(event)).toBe('m.room.message');
  });

  it('is the type of an event that was never encrypted', () => {
    expect(getRowEventType(new MatrixEvent({ type: 'm.sticker' }))).toBe('m.sticker');
  });
});
