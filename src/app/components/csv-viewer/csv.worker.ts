import { readCsv } from './csv';

// The page starts one worker for each file it opens, and ends it with the viewer.
globalThis.onmessage = async (event: MessageEvent<Blob>) => {
  try {
    globalThis.postMessage(readCsv(new Uint8Array(await event.data.arrayBuffer())));
  } catch {
    globalThis.postMessage(undefined);
  }
};
