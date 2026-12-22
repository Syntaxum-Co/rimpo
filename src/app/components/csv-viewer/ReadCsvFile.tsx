import React, { useCallback, useRef, useState } from 'react';
import FocusTrap from 'focus-trap-react';
import { Modal, Overlay, OverlayBackdrop, OverlayCenter } from 'folds';
import { EncryptedAttachmentInfo } from 'browser-encrypt-attachment';
import { AsyncStatus, useAsyncCallback } from '../../hooks/useAsyncCallback';
import { useMatrixClient } from '../../hooks/useMatrixClient';
import { useMediaAuthentication } from '../../hooks/useMediaAuthentication';
import { stopPropagation } from '../../utils/keyboard';
import { lazyNamed } from '../../utils/lazyNamed';
import {
  decryptFile,
  downloadEncryptedMedia,
  downloadMedia,
  mxcUrlToHttp,
} from '../../utils/matrix';
import { OpenFileButton } from '../message/content/FileContent';
import { MAX_CSV_BYTES } from './csv';
import { CsvModal } from './CsvViewer.css';

const CsvViewer = lazyNamed(() => import('./CsvViewer'), 'CsvViewer');

type ReadCsvFileProps = {
  body: string;
  mimeType: string;
  url: string;
  /** What the sender says; the viewer checks the file itself again. */
  size?: number;
  encInfo?: EncryptedAttachmentInfo;
};
/** Opens a CSV file as a table. The file is decrypted and read on this device. */
export function ReadCsvFile({ body, mimeType, url, size, encInfo }: ReadCsvFileProps) {
  const mx = useMatrixClient();
  const useAuthentication = useMediaAuthentication();
  const [open, setOpen] = useState(false);
  const modalRef = useRef<HTMLDivElement>(null);
  const closeInnerRef = useRef<() => void>();
  const tooLarge = typeof size === 'number' && size > MAX_CSV_BYTES;

  const download = useCallback(async () => {
    const mediaUrl = mxcUrlToHttp(mx, url, useAuthentication);
    if (!mediaUrl) throw new Error('Invalid media URL');
    return encInfo
      ? downloadEncryptedMedia(mediaUrl, (encBuf) => decryptFile(encBuf, mimeType, encInfo))
      : downloadMedia(mediaUrl);
  }, [mx, url, useAuthentication, mimeType, encInfo]);

  const [fileState, loadFile] = useAsyncCallback(
    useCallback(async () => {
      const [file] = await Promise.all([tooLarge ? undefined : download(), CsvViewer.preload()]);
      setOpen(true);
      return file;
    }, [tooLarge, download])
  );
  const file = fileState.status === AsyncStatus.Success ? fileState.data : undefined;
  const close = useCallback(() => setOpen(false), []);

  return (
    <>
      {fileState.status === AsyncStatus.Success && (
        <Overlay open={open} backdrop={<OverlayBackdrop />}>
          <OverlayCenter>
            <FocusTrap
              focusTrapOptions={{
                initialFocus: false,
                fallbackFocus: () => modalRef.current ?? document.body,
                onDeactivate: close,
                clickOutsideDeactivates: true,
                escapeDeactivates: (evt) => {
                  if (!closeInnerRef.current) return stopPropagation(evt);
                  evt.stopPropagation();
                  closeInnerRef.current();
                  return false;
                },
              }}
            >
              <Modal
                ref={modalRef}
                tabIndex={-1}
                className={CsvModal}
                size="500"
                role="dialog"
                aria-modal
                aria-label={body}
                onContextMenu={(evt: React.MouseEvent) => evt.stopPropagation()}
                // React hands these to the message too, which would take a long press.
                onPointerDown={(evt: React.PointerEvent) => evt.stopPropagation()}
              >
                <CsvViewer
                  name={body}
                  file={file}
                  load={file ? () => file : download}
                  requestClose={close}
                  closeInnerRef={closeInnerRef}
                />
              </Modal>
            </FocusTrap>
          </OverlayCenter>
        </Overlay>
      )}
      <OpenFileButton state={fileState} load={loadFile} open={() => setOpen(true)} />
    </>
  );
}
