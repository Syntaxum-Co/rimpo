import React, { ReactNode, useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../../../icons';
import { useMatrixClient } from '../../../../hooks/useMatrixClient';
import { useMediaConfig } from '../../../../hooks/useMediaConfig';
import { bytesToSize } from '../../../../utils/common';
import { selectFile } from '../../../../utils/dom';
import { afterLayersClose, BottomSheet, ConfirmSheet, ListRow, useRipple } from '../chrome';
import { RowIcon } from './common';
import * as formCss from '../chrome/forms.css';
import * as css from './settings.css';

type PhotoEditorProps = {
  /** The picture as it is now. */
  children: ReactNode;
  canChange: boolean;
  hasPhoto: boolean;
  /** The sheet's title: whose photo this is. */
  title: string;
  removeTitle: string;
  removeText: string;
  /** Stores the uploaded photo's address, or removes the photo when there is none. */
  onSave: (mxc: string | undefined) => Promise<unknown>;
  /** The message for a failed upload or save. */
  failureText: (error: unknown) => string;
};

/**
 * A picture with "Change photo" under it: choose a new one, or remove it after a question.
 * Used for the account, rooms and spaces. The homeserver decides who may change it.
 */
export function PhotoEditor({
  children,
  canChange,
  hasPhoto,
  title,
  removeTitle,
  removeText,
  onSave,
  failureText,
}: PhotoEditorProps) {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const uploadLimit = useMediaConfig()['m.upload.size'];
  const [sheet, setSheet] = useState<'photo' | 'remove'>();
  const [uploading, setUploading] = useState(false);
  const [percent, setPercent] = useState<number>();
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState<string>();
  const { ref, onPointerDown } = useRipple<HTMLButtonElement>();
  const closeSheet = useCallback(() => setSheet(undefined), []);

  // The file chooser must open within the tap, so it is asked for before the sheet closes.
  const choose = async () => {
    const picked = selectFile('image/*');
    setSheet(undefined);
    const file = await picked;
    if (!file) return;
    setError(undefined);
    // The server's own limit is checked first so a large photo is not uploaded only to be refused.
    if (uploadLimit && file.size > uploadLimit) {
      setError(t('Phone.settings.error_too_large', { size: bytesToSize(uploadLimit) }));
      return;
    }
    setUploading(true);
    setPercent(undefined);
    try {
      const { content_uri: mxc } = await mx.uploadContent(file, {
        progressHandler: ({ loaded, total }) => {
          if (total > 0) setPercent(Math.round((loaded / total) * 100));
        },
      });
      await onSave(mxc);
    } catch (failure) {
      setError(failureText(failure));
    } finally {
      setUploading(false);
      setPercent(undefined);
    }
  };

  const remove = async () => {
    setRemoving(true);
    setError(undefined);
    try {
      await onSave(undefined);
    } catch (failure) {
      setError(failureText(failure));
    } finally {
      setSheet(undefined);
      setRemoving(false);
    }
  };

  return (
    <>
      {children}
      {canChange && (
        <button
          ref={ref}
          type="button"
          className={css.textAction}
          aria-disabled={uploading || undefined}
          onPointerDown={onPointerDown}
          onClick={() => !uploading && setSheet('photo')}
        >
          {uploading ? t('Phone.settings.photo_uploading') : t('Phone.settings.change_photo')}
        </button>
      )}
      {uploading && (
        <progress
          className={css.photoProgress}
          max={100}
          value={percent}
          aria-label={t('Phone.settings.photo_uploading')}
        />
      )}
      {error && (
        <span role="alert" className={formCss.critical}>
          {error}
        </span>
      )}

      <BottomSheet open={sheet === 'photo'} onClose={closeSheet} title={title}>
        <ListRow
          height={56}
          leading={<RowIcon src={Icons.Photo} />}
          title={t('Phone.settings.choose_photo')}
          onClick={choose}
        />
        {hasPhoto && (
          <ListRow
            height={56}
            leading={<RowIcon src={Icons.Delete} critical />}
            title={<span className={css.critical}>{t('Phone.settings.remove_photo')}</span>}
            onClick={() => {
              setSheet(undefined);
              afterLayersClose(() => setSheet('remove'));
            }}
          />
        )}
      </BottomSheet>

      <ConfirmSheet
        open={sheet === 'remove'}
        onClose={closeSheet}
        title={removeTitle}
        text={removeText}
        action={t('Phone.settings.remove')}
        busyAction={t('Phone.settings.removing')}
        critical
        busy={removing}
        onConfirm={remove}
      />
    </>
  );
}
