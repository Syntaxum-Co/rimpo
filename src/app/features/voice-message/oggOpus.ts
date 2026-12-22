/**
 * Moves an Opus recording from WebM to Ogg without encoding it again.
 *
 * Chromium (and so the Android and Windows apps) records Opus only in WebM. Voice messages are
 * Ogg/Opus in Matrix clients: Element on iOS does not read WebM, and a WebM recording carries no
 * length, so players cannot seek in it. The Opus packets are the same in both files; only the
 * wrapping changes (Matroska, RFC 7845 and RFC 3533).
 */

const HEAD = [0x4f, 0x70, 0x75, 0x73, 0x48, 0x65, 0x61, 0x64]; // "OpusHead"
const TAGS = 'OpusTags';
const VENDOR = 'rimpo';
const SAMPLES_PER_MS = 48;

/** Matroska elements whose children matter; the rest is skipped. */
const CONTAINERS = new Set([
  0x18538067, // Segment
  0x1654ae6b, // Tracks
  0xae, // TrackEntry
  0x1f43b675, // Cluster
  0xa0, // BlockGroup
]);
const CODEC_PRIVATE = 0x63a2;
const SIMPLE_BLOCK = 0xa3;
const BLOCK = 0xa1;

type Vint = { value: number; length: number; unknown: boolean };

/** A Matroska variable-length number; `keepMarker` reads an element ID. */
const readVint = (bytes: Uint8Array, at: number, keepMarker: boolean): Vint | undefined => {
  const first = bytes[at];
  if (!first) return undefined;
  const length = Math.clz32(first) - 23;
  if (at + length > bytes.length) return undefined;
  let value = keepMarker ? first : first % 2 ** (8 - length);
  let unknown = value === 2 ** (8 - length) - 1;
  for (let i = 1; i < length; i += 1) {
    value = value * 256 + bytes[at + i];
    unknown = unknown && bytes[at + i] === 0xff;
  }
  return { value, length, unknown };
};

type OpusStream = { head: Uint8Array; packets: Uint8Array[] };

const startsWith = (bytes: Uint8Array, prefix: readonly number[]): boolean =>
  prefix.every((byte, i) => bytes[i] === byte);

const readWebm = (bytes: Uint8Array): OpusStream | undefined => {
  let head: Uint8Array | undefined;
  const packets: Uint8Array[] = [];
  let at = 0;
  while (at < bytes.length) {
    const id = readVint(bytes, at, true);
    const size = id && readVint(bytes, at + id.length, false);
    if (!id || !size) break;
    at += id.length + size.length;
    // Children are read in the same loop, so containers of unknown size need no special care.
    if (!CONTAINERS.has(id.value)) {
      const end = at + size.value;
      if (size.unknown || end > bytes.length) break;
      const body = bytes.subarray(at, end);
      if (id.value === CODEC_PRIVATE) head = body;
      if (id.value === SIMPLE_BLOCK || id.value === BLOCK) {
        const track = readVint(body, 0, false);
        // Track number, a 16-bit time and the flags, then one frame (no lacing).
        if (!track || body[track.length + 2] % 8 >= 2) return undefined;
        packets.push(body.subarray(track.length + 3));
      }
      at = end;
    }
  }
  if (!head || !startsWith(head, HEAD) || packets.length === 0) return undefined;
  return { head, packets };
};

/** Samples at 48 kHz in an Opus packet, from its first bytes (RFC 6716, section 3.1). */
export const opusSamples = (packet: Uint8Array): number => {
  if (packet.length === 0) return 0;
  const config = Math.floor(packet[0] / 8);
  let perFrame: number;
  if (config < 12) perFrame = [480, 960, 1920, 2880][config % 4];
  else if (config < 16) perFrame = [480, 960][config % 2];
  else perFrame = [120, 240, 480, 960][config % 4];
  const code = packet[0] % 4;
  if (code === 0) return perFrame;
  if (code < 3) return perFrame * 2;
  return perFrame * ((packet[1] ?? 0) % 64);
};

/* eslint-disable no-bitwise -- a CRC is bit arithmetic */
const CRC_TABLE = Array.from({ length: 256 }, (_, index) => {
  let value = index << 24;
  for (let bit = 0; bit < 8; bit += 1) {
    value = value & 0x80000000 ? (value << 1) ^ 0x04c11db7 : value << 1;
  }
  return value >>> 0;
});

/** The checksum of an Ogg page (its own field read as zero). */
export const oggCrc = (page: Uint8Array): number => {
  let crc = 0;
  for (let i = 0; i < page.length; i += 1) {
    crc = ((crc << 8) ^ CRC_TABLE[((crc >>> 24) ^ page[i]) & 0xff]) >>> 0;
  }
  return crc;
};
/* eslint-enable no-bitwise */

const FIRST_PAGE = 2;
const LAST_PAGE = 4;
const MAX_SEGMENTS = 255;

const segmentsOf = (packet: Uint8Array): number => Math.floor(packet.length / 255) + 1;

const oggPage = (
  packets: readonly Uint8Array[],
  granule: number,
  sequence: number,
  flags: number,
  serial: number
): Uint8Array => {
  const lacing = packets.flatMap((packet) => [
    ...new Array<number>(segmentsOf(packet) - 1).fill(255),
    packet.length % 255,
  ]);
  const bodyLength = packets.reduce((total, packet) => total + packet.length, 0);
  const page = new Uint8Array(27 + lacing.length + bodyLength);
  const view = new DataView(page.buffer);
  page.set([0x4f, 0x67, 0x67, 0x53, 0, flags]); // "OggS", version 0
  view.setUint32(6, granule % 2 ** 32, true);
  view.setUint32(10, Math.floor(granule / 2 ** 32), true);
  view.setUint32(14, serial, true);
  view.setUint32(18, sequence, true);
  page[26] = lacing.length;
  page.set(lacing, 27);
  let at = 27 + lacing.length;
  packets.forEach((packet) => {
    page.set(packet, at);
    at += packet.length;
  });
  view.setUint32(22, oggCrc(page), true);
  return page;
};

const opusTags = (): Uint8Array => {
  const vendor = new TextEncoder().encode(VENDOR);
  const tags = new Uint8Array(8 + 4 + vendor.length + 4);
  tags.set(new TextEncoder().encode(TAGS));
  new DataView(tags.buffer).setUint32(8, vendor.length, true);
  tags.set(vendor, 12);
  return tags;
};

// About one second a page, so a player can seek precisely.
const PAGE_SAMPLES = 48000;

export type OggOpus = { bytes: Uint8Array<ArrayBuffer>; durationMs: number };

/** The recording as Ogg/Opus with its exact length, or undefined when it is not WebM/Opus. */
export const webmToOggOpus = (webm: Uint8Array, serial = 1): OggOpus | undefined => {
  const stream = readWebm(webm);
  if (!stream) return undefined;
  const { head, packets } = stream;
  const preSkip = head[10] + head[11] * 256;

  const pages = [oggPage([head], 0, 0, FIRST_PAGE, serial), oggPage([opusTags()], 0, 1, 0, serial)];
  let granule = 0;
  let pending: Uint8Array[] = [];
  let pendingSegments = 0;
  let pendingSamples = 0;
  const flush = (last: boolean) => {
    pages.push(oggPage(pending, granule, pages.length, last ? LAST_PAGE : 0, serial));
    pending = [];
    pendingSegments = 0;
    pendingSamples = 0;
  };
  packets.forEach((packet) => {
    const segments = segmentsOf(packet);
    if (
      pending.length > 0 &&
      (pendingSegments + segments > MAX_SEGMENTS || pendingSamples >= PAGE_SAMPLES)
    ) {
      flush(false);
    }
    const samples = opusSamples(packet);
    pending.push(packet);
    pendingSegments += segments;
    pendingSamples += samples;
    granule += samples;
  });
  flush(true);

  const bytes = new Uint8Array(pages.reduce((total, page) => total + page.length, 0));
  let at = 0;
  pages.forEach((page) => {
    bytes.set(page, at);
    at += page.length;
  });
  return { bytes, durationMs: Math.max(0, granule - preSkip) / SAMPLES_PER_MS };
};
