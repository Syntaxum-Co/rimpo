import { afterEach, describe, expect, it, vi } from 'vitest';
import { downloadMedia } from './matrix';

vi.mock('../state/sessions', () => ({
  getFallbackSession: () => undefined,
  getFallbackSessionVersion: () => 0,
}));

const src = 'https://matrix.example.org/_matrix/client/v1/media/download/example.org/abc';

afterEach(() => vi.unstubAllGlobals());

describe('downloadMedia', () => {
  it('returns the file', async () => {
    vi.stubGlobal('fetch', async () => new Response('file'));
    expect(await (await downloadMedia(src)).text()).toBe('file');
  });

  it('fails when the server refuses, instead of returning its error as the file', async () => {
    vi.stubGlobal('fetch', async () =>
      Response.json({ errcode: 'M_MISSING_TOKEN' }, { status: 401 })
    );
    await expect(downloadMedia(src)).rejects.toThrow('401');
  });
});
