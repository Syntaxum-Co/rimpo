import React, { ReactNode, useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Box,
  Button,
  Icon,
  Modal,
  Overlay,
  OverlayBackdrop,
  OverlayCenter,
  Spinner,
  Text,
  Tooltip,
  TooltipProvider,
  as,
} from 'folds';
import { EncryptedAttachmentInfo } from 'browser-encrypt-attachment';
import FocusTrap from 'focus-trap-react';
import { Icons } from '../../../icons';
import { IFileInfo } from '../../../../types/matrix/common';
import { AsyncState, AsyncStatus, useAsyncCallback } from '../../../hooks/useAsyncCallback';
import { useMatrixClient } from '../../../hooks/useMatrixClient';
import { bytesToSize } from '../../../utils/common';
import {
  READABLE_EXT_TO_MIME_TYPE,
  READABLE_TEXT_MIME_TYPES,
  getFileNameExt,
  mimeTypeToExt,
} from '../../../utils/mimeTypes';
import { stopPropagation } from '../../../utils/keyboard';
import {
  decryptFile,
  downloadEncryptedMedia,
  downloadMedia,
  mxcUrlToHttp,
} from '../../../utils/matrix';
import { saveFile } from '../../../utils/saveFile';
import { useMediaAuthentication } from '../../../hooks/useMediaAuthentication';
import { ModalWide } from '../../../styles/Modal.css';
import { isCsvFile } from '../../csv-viewer/csv';

const renderErrorButton = (retry: () => void, text: string, message: string) => (
  <TooltipProvider
    tooltip={
      <Tooltip variant="Critical">
        <Text>{message}</Text>
      </Tooltip>
    }
    position="Top"
    align="Center"
  >
    {(triggerRef) => (
      <Button
        ref={triggerRef}
        size="300"
        variant="Critical"
        fill="Soft"
        outlined
        radii="300"
        onClick={retry}
        before={<Icon size="100" src={Icons.Warning} filled />}
      >
        <Text size="B300" truncate>
          {text}
        </Text>
      </Button>
    )}
  </TooltipProvider>
);

type OpenFileButtonProps = {
  state: AsyncState<unknown>;
  load: () => void;
  /** Shows the file again once it has loaded. */
  open: () => void;
};
export function OpenFileButton({ state, load, open }: OpenFileButtonProps) {
  const { t } = useTranslation();
  if (state.status === AsyncStatus.Error) {
    return renderErrorButton(load, t('Room.media.open_file'), t('Room.media.file_failed'));
  }
  return (
    <Button
      variant="Primary"
      fill="Soft"
      radii="300"
      size="300"
      onClick={() => (state.status === AsyncStatus.Success ? open() : load())}
      disabled={state.status === AsyncStatus.Loading}
      before={
        state.status === AsyncStatus.Loading ? (
          <Spinner fill="Soft" size="100" variant="Primary" />
        ) : (
          <Icon size="100" src={Icons.Eye} />
        )
      }
    >
      <Text size="B300" truncate>
        {t('Room.media.open_file')}
      </Text>
    </Button>
  );
}

type RenderTextViewerProps = {
  name: string;
  text: string;
  langName: string;
  requestClose: () => void;
};
type ReadTextFileProps = {
  body: string;
  mimeType: string;
  url: string;
  encInfo?: EncryptedAttachmentInfo;
  renderViewer: (props: RenderTextViewerProps) => ReactNode;
};
export function ReadTextFile({ body, mimeType, url, encInfo, renderViewer }: ReadTextFileProps) {
  const mx = useMatrixClient();
  const useAuthentication = useMediaAuthentication();
  const [textViewer, setTextViewer] = useState(false);

  const [textState, loadText] = useAsyncCallback(
    useCallback(async () => {
      const mediaUrl = mxcUrlToHttp(mx, url, useAuthentication);
      if (!mediaUrl) throw new Error('Invalid media URL');
      const fileContent = encInfo
        ? await downloadEncryptedMedia(mediaUrl, (encBuf) => decryptFile(encBuf, mimeType, encInfo))
        : await downloadMedia(mediaUrl);

      const text = fileContent.text();
      setTextViewer(true);
      return text;
    }, [mx, useAuthentication, mimeType, encInfo, url])
  );

  return (
    <>
      {textState.status === AsyncStatus.Success && (
        <Overlay open={textViewer} backdrop={<OverlayBackdrop />}>
          <OverlayCenter>
            <FocusTrap
              focusTrapOptions={{
                initialFocus: false,
                onDeactivate: () => setTextViewer(false),
                clickOutsideDeactivates: true,
                escapeDeactivates: stopPropagation,
              }}
            >
              <Modal
                className={ModalWide}
                size="500"
                onContextMenu={(evt: any) => evt.stopPropagation()}
              >
                {renderViewer({
                  name: body,
                  text: textState.data,
                  langName: READABLE_TEXT_MIME_TYPES.includes(mimeType)
                    ? mimeTypeToExt(mimeType)
                    : mimeTypeToExt(READABLE_EXT_TO_MIME_TYPE[getFileNameExt(body)] ?? mimeType),
                  requestClose: () => setTextViewer(false),
                })}
              </Modal>
            </FocusTrap>
          </OverlayCenter>
        </Overlay>
      )}
      <OpenFileButton state={textState} load={loadText} open={() => setTextViewer(true)} />
    </>
  );
}

type RenderPdfViewerProps = {
  name: string;
  src: string;
  requestClose: () => void;
};
export type ReadPdfFileProps = {
  body: string;
  mimeType: string;
  url: string;
  encInfo?: EncryptedAttachmentInfo;
  renderViewer: (props: RenderPdfViewerProps) => ReactNode;
};
export function ReadPdfFile({ body, mimeType, url, encInfo, renderViewer }: ReadPdfFileProps) {
  const mx = useMatrixClient();
  const useAuthentication = useMediaAuthentication();
  const [pdfViewer, setPdfViewer] = useState(false);

  const [pdfState, loadPdf] = useAsyncCallback(
    useCallback(async () => {
      const mediaUrl = mxcUrlToHttp(mx, url, useAuthentication);
      if (!mediaUrl) throw new Error('Invalid media URL');
      const fileContent = encInfo
        ? await downloadEncryptedMedia(mediaUrl, (encBuf) => decryptFile(encBuf, mimeType, encInfo))
        : await downloadMedia(mediaUrl);
      setPdfViewer(true);
      return URL.createObjectURL(fileContent);
    }, [mx, url, useAuthentication, mimeType, encInfo])
  );

  return (
    <>
      {pdfState.status === AsyncStatus.Success && (
        <Overlay open={pdfViewer} backdrop={<OverlayBackdrop />}>
          <OverlayCenter>
            <FocusTrap
              focusTrapOptions={{
                initialFocus: false,
                onDeactivate: () => setPdfViewer(false),
                clickOutsideDeactivates: true,
                escapeDeactivates: stopPropagation,
              }}
            >
              <Modal
                className={ModalWide}
                size="500"
                onContextMenu={(evt: any) => evt.stopPropagation()}
              >
                {renderViewer({
                  name: body,
                  src: pdfState.data,
                  requestClose: () => setPdfViewer(false),
                })}
              </Modal>
            </FocusTrap>
          </OverlayCenter>
        </Overlay>
      )}
      <OpenFileButton state={pdfState} load={loadPdf} open={() => setPdfViewer(true)} />
    </>
  );
}

export type DownloadFileProps = {
  body: string;
  mimeType: string;
  url: string;
  info: IFileInfo;
  encInfo?: EncryptedAttachmentInfo;
};
export function DownloadFile({ body, mimeType, url, info, encInfo }: DownloadFileProps) {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const useAuthentication = useMediaAuthentication();

  const [downloadState, download] = useAsyncCallback(
    useCallback(async () => {
      const mediaUrl = mxcUrlToHttp(mx, url, useAuthentication);
      if (!mediaUrl) throw new Error('Invalid media URL');
      const fileContent = encInfo
        ? await downloadEncryptedMedia(mediaUrl, (encBuf) => decryptFile(encBuf, mimeType, encInfo))
        : await downloadMedia(mediaUrl);

      await saveFile(fileContent, body);
      return fileContent;
    }, [mx, url, useAuthentication, mimeType, encInfo, body])
  );

  const downloadLabel = info.size
    ? t('Room.media.download_size', { size: bytesToSize(info.size) })
    : t('Room.media.download');

  return downloadState.status === AsyncStatus.Error ? (
    renderErrorButton(download, t('Room.info.retry'), t('Room.media.file_failed'))
  ) : (
    <Button
      variant="Primary"
      fill="None"
      radii="300"
      size="300"
      onClick={() =>
        downloadState.status === AsyncStatus.Success
          ? saveFile(downloadState.data, body).catch(() => undefined)
          : download()
      }
      disabled={downloadState.status === AsyncStatus.Loading}
      before={
        downloadState.status === AsyncStatus.Loading ? (
          <Spinner fill="Soft" size="100" variant="Secondary" />
        ) : (
          <Icon size="100" src={Icons.Download} />
        )
      }
    >
      <Text size="B300" truncate>
        {downloadLabel}
      </Text>
    </Button>
  );
}

type FileContentProps = {
  body: string;
  mimeType: string;
  renderAsTextFile: () => ReactNode;
  renderAsPdfFile: () => ReactNode;
  renderAsCsvFile: () => ReactNode;
};
export const FileContent = as<'div', FileContentProps>(
  (
    { body, mimeType, renderAsTextFile, renderAsPdfFile, renderAsCsvFile, children, ...props },
    ref
  ) => {
    const csv = isCsvFile(body, mimeType);
    return (
      <Box gap="200" wrap="Wrap" {...props} ref={ref}>
        {csv && renderAsCsvFile()}
        {!csv &&
          (READABLE_TEXT_MIME_TYPES.includes(mimeType) ||
            READABLE_EXT_TO_MIME_TYPE[getFileNameExt(body)]) &&
          renderAsTextFile()}
        {!csv && mimeType === 'application/pdf' && renderAsPdfFile()}
        {children}
      </Box>
    );
  }
);
