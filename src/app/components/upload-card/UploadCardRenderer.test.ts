import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MatrixClient } from 'matrix-js-sdk';
import { expect, it, vi } from 'vitest';
import { MatrixClientProvider } from '../../hooks/useMatrixClient';
import { MediaConfigProvider } from '../../hooks/useMediaConfig';
import { UploadCardRenderer } from './UploadCardRenderer';

vi.mock('./UploadCard', () => ({
  UploadCard: () => null,
  UploadCardError: () => null,
  UploadCardProgress: () => null,
}));

it('does not upload while rendering, which React may repeat', () => {
  const uploadContent = vi.fn().mockReturnValue(new Promise<never>(vi.fn()));
  const mx = { uploadContent } as unknown as MatrixClient;
  const file = new File(['x'], 'x.bin');
  const card = createElement(UploadCardRenderer, {
    fileItem: {
      file,
      originalFile: file,
      encInfo: undefined,
      metadata: { markedAsSpoiler: false },
    },
    setMetadata: vi.fn(),
    onRemove: vi.fn(),
  });
  renderToStaticMarkup(
    createElement(
      MatrixClientProvider,
      { value: mx },
      createElement(MediaConfigProvider, { value: {} }, card)
    )
  );
  expect(uploadContent).not.toHaveBeenCalled();
});
