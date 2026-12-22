import { MatrixClient, Room, UploadResponse } from 'matrix-js-sdk';
import { encryptFile, uploadContent } from '../../utils/matrix';
import { mimeTypeToExt } from '../../utils/mimeTypes';
import { voiceEvents, voiceMessageContent, VoiceTarget } from './voiceContent';
import type { SendRecording } from './voiceController';

const upload = (
  mx: MatrixClient,
  file: File,
  encrypted: boolean,
  onProgress: (progress: number) => void,
  signal: AbortSignal
): Promise<string> =>
  new Promise((resolve, reject) => {
    let request: Promise<UploadResponse> | undefined;
    signal.addEventListener('abort', () => {
      if (request) mx.cancelUpload(request);
      reject(new DOMException('Upload cancelled', 'AbortError'));
    });
    uploadContent(mx, file, {
      hideFilename: encrypted,
      onPromise: (promise) => {
        request = promise;
      },
      onProgress: ({ loaded, total }) => onProgress(total > 0 ? loaded / total : 0),
      onSuccess: resolve,
      onError: reject,
    });
  });

/**
 * Uploads a recording, encrypted when the room is, and sends it where the composer points.
 * It is done once the message is in the timeline: from there its own sending state applies.
 */
export const voiceSender =
  (mx: MatrixClient, room: Room, target: VoiceTarget): SendRecording =>
  async ({ blob, durationMs, waveform }, onProgress, signal) => {
    const original = new File([blob], `voice-message.${mimeTypeToExt(blob.type)}`, {
      type: blob.type,
    });
    const encrypted = room.hasEncryptionStateEvent() ? await encryptFile(original) : undefined;
    signal.throwIfAborted();
    const mxc = await upload(mx, encrypted?.file ?? original, !!encrypted, onProgress, signal);
    signal.throwIfAborted();
    const content = voiceMessageContent({
      mxc,
      mimetype: blob.type,
      size: blob.size,
      durationMs,
      waveform,
      encInfo: encrypted?.encInfo,
    });
    voiceEvents(content, target).forEach((event) => {
      // A failure from here on shows on the message, with its own "Resend".
      mx.sendMessage(room.roomId, event as any).catch(() => undefined);
    });
  };
