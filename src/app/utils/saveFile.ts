import FileSaver from 'file-saver';
import { isDesktopApp, saveWithDesktop } from '../plugins/desktopApp';
import { canSaveWithAndroid, saveWithAndroid } from '../plugins/android/files';

/** A name from a message, without paths, control characters or direction tricks. */
export const safeFileName = (name: string): string => {
  const clean = name
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '')
    .replace(/[\\/:*?"<>|]/g, '_')
    .trim()
    .replace(/^\.+/, '');
  if (clean.length <= 150) return clean || 'file';
  const dot = clean.lastIndexOf('.');
  const extension = dot > 0 && clean.length - dot <= 12 ? clean.slice(dot) : '';
  return clean.slice(0, 150 - extension.length) + extension;
};

/**
 * Saves a file on the device: a download in browsers, the system's own "Save as" screen in the
 * desktop and Android apps. False when the person cancelled; rejects when it could not be written.
 */
export const saveFile = async (blob: Blob, name: string): Promise<boolean> => {
  const fileName = safeFileName(name);
  if (canSaveWithAndroid()) return saveWithAndroid(blob, fileName);
  if (isDesktopApp()) return saveWithDesktop(blob, fileName);
  FileSaver.saveAs(blob, fileName);
  return true;
};
