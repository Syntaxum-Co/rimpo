import React, { useCallback, useEffect, useState } from 'react';
import { Icon } from 'folds';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../../../icons';
import { useMatrixClient } from '../../../../hooks/useMatrixClient';
import { useCapabilities } from '../../../../hooks/useCapabilities';
import { useMediaConfig } from '../../../../hooks/useMediaConfig';
import { bytesToSize } from '../../../../utils/common';
import { copyToClipboard, selectFile } from '../../../../utils/dom';
import { getSettingsPath } from '../../../pathUtils';
import {
  afterLayersClose,
  BottomSheet,
  ConfirmSheet,
  FormScreen,
  ListRow,
  Section,
  TextEditSheet,
  useRipple,
  ValueRow,
} from '../chrome';
import { usePhoneBack } from '../hooks/usePhoneBack';
import { settingsFailureKey } from '../data/settings';
import { GoodSummary, ProfilePicture, RowIcon, useOwnProfile } from './common';
import * as formCss from '../chrome/forms.css';
import * as css from './settings.css';

type Sheet = 'photo' | 'remove_photo' | 'name';

// Matrix display names are short labels; Synapse caps them at 256 characters.
const MAX_NAME = 256;
const COPIED_MS = 2000;

/**
 * Account: the profile photo and display name, edited in sheets, and the Matrix ID to copy.
 * The homeserver decides what may change (its capabilities) and enforces it.
 */
export function AccountSettings() {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const back = usePhoneBack(getSettingsPath());
  const profile = useOwnProfile();
  const capabilities = useCapabilities();
  const uploadLimit = useMediaConfig()['m.upload.size'];
  const canSetName = capabilities['m.set_displayname']?.enabled !== false;
  const canSetPhoto = capabilities['m.set_avatar_url']?.enabled !== false;
  const [sheet, setSheet] = useState<Sheet>();
  const [busy, setBusy] = useState(false);
  const [nameError, setNameError] = useState<string>();
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoPercent, setPhotoPercent] = useState<number>();
  const [photoError, setPhotoError] = useState<string>();
  const [copied, setCopied] = useState(false);
  const { ref, onPointerDown } = useRipple<HTMLButtonElement>();
  const closeSheet = useCallback(() => setSheet(undefined), []);

  useEffect(() => {
    if (!copied) return undefined;
    const timer = window.setTimeout(() => setCopied(false), COPIED_MS);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const saveName = async (value: string) => {
    const name = value.trim();
    if (!name) {
      setNameError(t('Phone.settings.name_required'));
      return;
    }
    if (name === profile.savedName) {
      setSheet(undefined);
      return;
    }
    setBusy(true);
    setNameError(undefined);
    try {
      await mx.setDisplayName(name);
      setSheet(undefined);
    } catch (error) {
      setNameError(t(settingsFailureKey(error)));
    } finally {
      setBusy(false);
    }
  };

  // The file chooser must open within the tap, so it is asked for before the sheet closes.
  const choosePhoto = async () => {
    const picked = selectFile('image/*');
    setSheet(undefined);
    const file = await picked;
    if (!file) return;
    setPhotoError(undefined);
    // The server's own limit is checked first so a large photo is not uploaded only to be refused.
    if (uploadLimit && file.size > uploadLimit) {
      setPhotoError(t('Phone.settings.error_too_large', { size: bytesToSize(uploadLimit) }));
      return;
    }
    setPhotoBusy(true);
    setPhotoPercent(undefined);
    try {
      const { content_uri: mxc } = await mx.uploadContent(file, {
        progressHandler: ({ loaded, total }) => {
          if (total > 0) setPhotoPercent(Math.round((loaded / total) * 100));
        },
      });
      await mx.setAvatarUrl(mxc);
    } catch (error) {
      setPhotoError(t(settingsFailureKey(error)));
    } finally {
      setPhotoBusy(false);
      setPhotoPercent(undefined);
    }
  };

  const removePhoto = async () => {
    setBusy(true);
    setPhotoError(undefined);
    try {
      await mx.setAvatarUrl('');
      setSheet(undefined);
    } catch (error) {
      setPhotoError(t(settingsFailureKey(error)));
      setSheet(undefined);
    } finally {
      setBusy(false);
    }
  };

  return (
    <FormScreen title={t('Phone.settings.account')} onBack={back} data-phone-settings>
      <div className={css.hero}>
        <ProfilePicture profile={profile} size={96} />
        {canSetPhoto && (
          <button
            ref={ref}
            type="button"
            className={css.textAction}
            aria-disabled={photoBusy || undefined}
            onPointerDown={onPointerDown}
            onClick={() => !photoBusy && setSheet('photo')}
          >
            {photoBusy ? t('Phone.settings.photo_uploading') : t('Phone.settings.change_photo')}
          </button>
        )}
        {photoBusy && (
          <progress
            className={css.photoProgress}
            max={100}
            value={photoPercent}
            aria-label={t('Phone.settings.photo_uploading')}
          />
        )}
        {photoError && (
          <span role="alert" className={formCss.critical}>
            {photoError}
          </span>
        )}
      </div>
      <Section title={t('Phone.settings.profile_section')}>
        <ValueRow
          leading={<RowIcon src={Icons.User} />}
          title={t('Phone.settings.display_name')}
          value={profile.displayName}
          onClick={
            canSetName
              ? () => {
                  setNameError(undefined);
                  setSheet('name');
                }
              : undefined
          }
        />
        <ListRow
          leading={<RowIcon src={Icons.Mention} />}
          title={t('Phone.settings.matrix_id')}
          subtitle={
            copied ? <GoodSummary>{t('Phone.settings.copied')}</GoodSummary> : profile.userId
          }
          trailing={
            <span className={css.chevron}>
              <Icon src={Icons.Copy} size="200" />
            </span>
          }
          onClick={() => {
            copyToClipboard(profile.userId);
            setCopied(true);
          }}
        />
      </Section>

      <BottomSheet open={sheet === 'photo'} onClose={closeSheet} title={t('Phone.settings.photo')}>
        <ListRow
          height={56}
          leading={<RowIcon src={Icons.Photo} />}
          title={t('Phone.settings.choose_photo')}
          onClick={choosePhoto}
        />
        {profile.avatarMxc && (
          <ListRow
            height={56}
            leading={<RowIcon src={Icons.Delete} critical />}
            title={<span className={css.critical}>{t('Phone.settings.remove_photo')}</span>}
            onClick={() => {
              setSheet(undefined);
              afterLayersClose(() => setSheet('remove_photo'));
            }}
          />
        )}
      </BottomSheet>

      <ConfirmSheet
        open={sheet === 'remove_photo'}
        onClose={closeSheet}
        title={t('Phone.settings.remove_photo_title')}
        text={t('Phone.settings.remove_photo_text')}
        action={t('Phone.settings.remove')}
        busyAction={t('Phone.settings.removing')}
        critical
        busy={busy}
        onConfirm={removePhoto}
      />

      <TextEditSheet
        open={sheet === 'name'}
        title={t('Phone.settings.display_name')}
        initial={profile.savedName ?? ''}
        helper={t('Phone.settings.display_name_hint')}
        error={nameError}
        maxLength={MAX_NAME}
        doneLabel={t('Phone.settings.save')}
        busyLabel={t('Phone.settings.saving')}
        busy={busy}
        onClose={closeSheet}
        onDone={saveName}
      />
    </FormScreen>
  );
}
