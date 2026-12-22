import { describe, expect, it } from 'vitest';
import { oggCrc, opusSamples, webmToOggOpus } from './oggOpus';

// A streamed WebM as Chromium's MediaRecorder writes it: Segment and Cluster of unknown size,
// no length, one Opus packet per block.
const element = (id: number[], body: number[]) => [
  ...id,
  0x40 + Math.floor(body.length / 256),
  body.length % 256,
  ...body,
];
const UNKNOWN = [0x01, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff];
const PRE_SKIP = 312;
const HEAD = [
  ...Array.from('OpusHead', (char) => char.charCodeAt(0)),
  ...[1, 1, PRE_SKIP % 256, Math.floor(PRE_SKIP / 256), 0x80, 0xbb, 0, 0, 0, 0, 0],
];
// Configuration 9 (wideband, 20 ms), one frame.
const packet = (size: number, fill: number) => [9 * 8, ...new Array<number>(size - 1).fill(fill)];
const webm = (packets: number[][], flags = 0x80) =>
  Uint8Array.from([
    ...element([0x1a, 0x45, 0xdf, 0xa3], [0x42, 0x82, 0x84, 0x77, 0x65, 0x62, 0x6d]),
    ...[0x18, 0x53, 0x80, 0x67, ...UNKNOWN],
    ...element([0x16, 0x54, 0xae, 0x6b], element([0xae], element([0x63, 0xa2], HEAD))),
    ...[0x1f, 0x43, 0xb6, 0x75, ...UNKNOWN],
    ...element([0xe7], [0]),
    ...packets.flatMap((body) => element([0xa3], [0x81, 0, 0, flags, ...body])),
  ]);

type Page = { flags: number; granule: number; sequence: number; packets: Uint8Array[] };
const readOgg = (bytes: Uint8Array): Page[] => {
  const pages: Page[] = [];
  let at = 0;
  while (at < bytes.length) {
    const view = new DataView(bytes.buffer, at);
    const lacing = bytes.subarray(at + 27, at + 27 + bytes[at + 26]);
    const bodyAt = at + 27 + lacing.length;
    const packets: Uint8Array[] = [];
    let start = bodyAt;
    let end = bodyAt;
    lacing.forEach((size) => {
      end += size;
      if (size < 255) {
        packets.push(bytes.subarray(start, end));
        start = end;
      }
    });
    const checked = bytes.slice(at, end);
    const crc = view.getUint32(22, true);
    checked.fill(0, 22, 26);
    expect(new TextDecoder().decode(bytes.subarray(at, at + 4))).toBe('OggS');
    expect(oggCrc(checked)).toBe(crc);
    pages.push({
      flags: bytes[at + 5],
      granule: view.getUint32(6, true),
      sequence: view.getUint32(18, true),
      packets,
    });
    at = end;
  }
  return pages;
};

describe('webmToOggOpus', () => {
  it('keeps every Opus packet and gives the exact length', () => {
    // 255 and 510 bytes need an extra empty segment.
    const packets = Array.from({ length: 120 }, (_, i) => packet([40, 255, 510, 300][i % 4], i));
    const ogg = webmToOggOpus(webm(packets));
    expect(ogg?.durationMs).toBeCloseTo((120 * 960 - PRE_SKIP) / 48);
    const pages = readOgg(ogg?.bytes ?? new Uint8Array());
    expect(Array.from(pages[0].packets[0])).toEqual(HEAD);
    expect(new TextDecoder().decode(pages[1].packets[0].subarray(0, 8))).toBe('OpusTags');
    expect(pages.slice(2).flatMap((page) => page.packets.map((p) => Array.from(p)))).toEqual(
      packets
    );
    expect(pages.map((page) => page.sequence)).toEqual(pages.map((_, i) => i));
    expect(pages[0].flags).toBe(2);
    expect(pages[pages.length - 1]).toMatchObject({ flags: 4, granule: 120 * 960 });
  });

  it('keeps the whole packets of a recording that is cut short', () => {
    const cut = webm([packet(40, 1), packet(40, 2), packet(40, 3)]).slice(0, -10);
    expect(webmToOggOpus(cut)?.durationMs).toBeCloseTo((2 * 960 - PRE_SKIP) / 48);
  });

  it('leaves anything else alone', () => {
    expect(webmToOggOpus(new Uint8Array())).toBeUndefined();
    expect(webmToOggOpus(new TextEncoder().encode('OggS not webm'))).toBeUndefined();
    expect(webmToOggOpus(webm([]))).toBeUndefined();
    // Laced blocks hold several frames; MediaRecorder does not write them.
    expect(webmToOggOpus(webm([packet(40, 1)], 0x82))).toBeUndefined();
  });
});

describe('opusSamples', () => {
  it('reads the frame size and count from the packet', () => {
    expect(opusSamples(Uint8Array.of(9 * 8))).toBe(960);
    expect(opusSamples(Uint8Array.of(3 * 8 + 1))).toBe(5760);
    expect(opusSamples(Uint8Array.of(31 * 8 + 3, 3))).toBe(2880);
    expect(opusSamples(Uint8Array.of(16 * 8))).toBe(120);
    expect(opusSamples(new Uint8Array())).toBe(0);
  });
});
