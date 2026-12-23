import { describe, expect, it } from 'vitest';
import type { MatrixEvent } from 'matrix-js-sdk';
import { GatewayRequestError } from '../agentManagerApi';
import { countMissed } from './missed';
import { readingError } from './readingApi';
import { holdsTranscript, MAX_TRANSCRIPT_BYTES, transcriptFromFile } from './transcript';

const event = (
  id: string,
  { sender = '@bob:x', type = 'm.room.message', redacted = false, relation = '' } = {}
) =>
  ({
    getId: () => id,
    getSender: () => sender,
    getType: () => type,
    isRedacted: () => redacted,
    getRelation: () => (relation ? { rel_type: relation } : null),
  } as unknown as MatrixEvent);

describe('countMissed', () => {
  const events = [
    event('$0'),
    event('$1'),
    event('$2', { sender: '@me:x' }),
    event('$3', { redacted: true }),
    event('$4', { relation: 'm.replace' }),
    event('$5', { type: 'm.reaction' }),
    event('$6', { type: 'm.room.encrypted' }),
    event('$7', { relation: 'm.thread' }),
  ];

  it('counts what others wrote after the position, and nothing else', () => {
    expect(countMissed(events, '$0', '@me:x')).toBe(3);
    expect(countMissed(events, '$7', '@me:x')).toBe(0);
  });

  it('knows that a position it doesn’t have is further back', () => {
    expect(countMissed(events, '$old', '@me:x')).toBe(Infinity);
    expect(countMissed([], '$old', '@me:x')).toBe(Infinity);
  });
});

describe('holdsTranscript', () => {
  const file = (body: string, mimetype?: string, msgtype = 'm.file') => ({
    msgtype,
    body,
    url: 'mxc://x/y',
    info: { mimetype },
  });

  it('takes text and subtitle files by name or type', () => {
    expect(holdsTranscript(file('call.vtt', 'application/octet-stream'), undefined)).toBe(true);
    expect(holdsTranscript(file('CALL.SRT'), undefined)).toBe(true);
    expect(holdsTranscript(file('notes', 'text/plain; charset=utf-8'), undefined)).toBe(true);
  });

  it('leaves other files and short messages alone', () => {
    expect(holdsTranscript(file('plan.pdf', 'application/pdf'), undefined)).toBe(false);
    expect(holdsTranscript(file('page.html', 'text/html'), undefined)).toBe(false);
    expect(holdsTranscript(file('call.vtt', undefined, 'm.image'), undefined)).toBe(false);
    expect(holdsTranscript({ msgtype: 'm.text' }, 'See you at three.')).toBe(false);
    expect(holdsTranscript({ msgtype: 'm.text' }, 'Bob: yes. '.repeat(60))).toBe(true);
  });
});

describe('transcriptFromFile', () => {
  const load = (content: BlobPart, name = 'call.txt') =>
    transcriptFromFile(new File([content], name)).load();

  it('reads text', async () => {
    await expect(load('Bob: I’ll send it.')).resolves.toBe('Bob: I’ll send it.');
  });

  it('refuses what is too long, empty or no text', async () => {
    await expect(load('a'.repeat(MAX_TRANSCRIPT_BYTES + 1))).rejects.toMatchObject({
      code: 'too_long',
    });
    await expect(load(' \n ')).rejects.toMatchObject({ code: 'empty' });
    await expect(load(new Uint8Array([0, 1, 2, 0, 255, 0]))).rejects.toMatchObject({
      code: 'empty',
    });
  });

  it('keeps a name in one short line', () => {
    const { name } = transcriptFromFile(new File(['a'], `a\u202eb\n${'c'.repeat(100)}.txt`));
    expect(name).toMatch(/^a b c+…$/);
    expect(Array.from(name)).toHaveLength(60);
  });
});

describe('readingError', () => {
  it('says what a person can do something about', () => {
    const code = (status: number) => readingError(new GatewayRequestError('x', status));
    expect([401, 403, 404, 409, 413, 422, 429, 502, 503].map(code)).toEqual(
      'denied denied failed failed too_long empty limit failed failed'.split(' ')
    );
    expect(readingError(new TypeError('offline'))).toBe('failed');
  });
});
