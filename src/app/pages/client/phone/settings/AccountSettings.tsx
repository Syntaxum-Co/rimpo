import React, { useCallback, useEffect, useState } from 'react';
import { Icon } from 'folds';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../../../icons';
import { useMatrixClient } from '../../../../hooks/useMatrixClient';
import { useCapabilities } from '../../../../hooks/useCapabilities';
import { copyToClipboard } from '../../../../utils/dom';
import { setStatus } from '../../../../features/status/statusContent';
import { StatusEditor } from '../../../../features/status/StatusEditor';
import { useOwnStatus } from '../../../../features/status/useOwnStatus';
import { getSettingsPath } from '../../../pathUtils';
import { FormScreen, ListRow, Section, TextEditSheet, ValueRow } from '../chrome';
import { usePhoneBack } from '../hooks/usePhoneBack';
import { settingsFailureKey } from '../data/settings';
import { GoodSummary, ProfilePicture, RowIcon, useOwnProfile } from './common';
import { PhotoEditor } from './PhotoEditor';
import * as css from './settings.css';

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
  const canSetName = capabilities['m.set_displayname']?.enabled !== false;
  const canSetPhoto = capabilities['m.set_avatar_url']?.enabled !== false;
  const [sheet, setSheet] = useState<'name' | 'status'>();
  const [busy, setBusy] = useState(false);
  const [nameError, setNameError] = useState<string>();
  const [copied, setCopied] = useState(false);
  const [status] = useOwnStatus();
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

  return (
    <FormScreen title={t('Phone.settings.account')} onBack={back} data-phone-settings>
      <div className={css.hero}>
        <PhotoEditor
          canChange={canSetPhoto}
          hasPhoto={!!profile.avatarMxc}
          title={t('Phone.settings.photo')}
          removeTitle={t('Phone.settings.remove_photo_title')}
          removeText={t('Phone.settings.remove_photo_text')}
          failureText={(error) => t(settingsFailureKey(error))}
          onSave={(mxc) => mx.setAvatarUrl(mxc ?? '')}
        >
          <ProfilePicture profile={profile} size={96} />
        </PhotoEditor>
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
        <ValueRow
          leading={<RowIcon src={Icons.Smile} />}
          title={t('Status.title')}
          value={setStatus(status, Date.now()) ?? t('Status.set')}
          onClick={() => setSheet('status')}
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

      <StatusEditor open={sheet === 'status'} onClose={closeSheet} />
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
