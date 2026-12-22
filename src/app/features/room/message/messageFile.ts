import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { IContent, MatrixClient, MatrixEvent, MsgType } from 'matrix-js-sdk';
import { EncryptedAttachmentInfo } from 'browser-encrypt-attachment';
import { useAlive } from '../../../hooks/useAlive';
import { useMatrixClient } from '../../../hooks/useMatrixClient';
import { useMediaAuthentication } from '../../../hooks/useMediaAuthentication';
import {
  decryptFile,
  downloadEncryptedMedia,
  downloadMedia,
  mxcUrlToHttp,
} from '../../../utils/matrix';
import { saveFile } from '../../../utils/saveFile';
import { FALLBACK_MIMETYPE } from '../../../utils/mimeTypes';

const FILE_TYPES: string[] = [MsgType.File, MsgType.Image, MsgType.Video, MsgType.Audio];

export type MessageFile = {
  name: string;
  mimeType: string;
  url: string;
  encInfo?: EncryptedAttachmentInfo;
};

/** The file a message carries, if it can be downloaded. */
export const getMessageFile = (content: IContent): MessageFile | undefined => {
  const url = content.file?.url ?? content.url;
  if (!FILE_TYPES.includes(content.msgtype ?? '') || typeof url !== 'string') return undefined;
  const name = [content.filename, content.body].find((text) => typeof text === 'string' && text);
  const mimeType = content.info?.mimetype;
  return {
    name: name ?? 'file',
    mimeType: typeof mimeType === 'string' ? mimeType : FALLBACK_MIMETYPE,
    url,
    encInfo: content.file,
  };
};

const saveMessageFile = async (
  mx: MatrixClient,
  { name, mimeType, url, encInfo }: MessageFile,
  useAuthentication: boolean
) => {
  const mediaUrl = mxcUrlToHttp(mx, url, useAuthentication);
  if (!mediaUrl) throw new Error('Invalid media URL');
  const blob = encInfo
    ? await downloadEncryptedMedia(mediaUrl, (buffer) => decryptFile(buffer, mimeType, encInfo))
    : await downloadMedia(mediaUrl);
  await saveFile(blob, name);
};

/** Saves a message's file to the device. `download` tells whether it worked. */
export const useDownloadMessage = (mEvent: MatrixEvent | undefined) => {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const alive = useAlive();
  const useAuthentication = useMediaAuthentication();
  const [error, setError] = useState<string>();

  const download = useCallback(async (): Promise<boolean> => {
    const file = mEvent && getMessageFile(mEvent.getContent());
    if (!file) return false;
    setError(undefined);
    try {
      await saveMessageFile(mx, file, useAuthentication);
      return true;
    } catch {
      if (alive()) setError(t('Room.media.file_failed'));
      return false;
    }
  }, [t, mx, alive, mEvent, useAuthentication]);

  return { download, error };
};
