import React, { useState } from 'react';
import { Icon } from 'folds';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../icons';
import { Modal500 } from '../../components/Modal500';
import { getSettingsSectionPath } from '../../pages/pathUtils';
import { Settings, SettingsPages } from '../settings';
import { useNotesKeyRisk } from './useNotesKeyRisk';
import * as css from './notes.css';

// Only that it was read. Signing out clears it, since the next sign-in is another device.
const SEEN_KEY = 'rimpo.notesKeyNoticeSeen';

/**
 * Said once per device, above the notes: without a key backup they may not open anywhere else.
 * It goes away by itself when the backup starts.
 */
export function NotesKeyNotice({ phone }: { phone: boolean }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const risk = useNotesKeyRisk();
  const [seen, setSeen] = useState(() => localStorage.getItem(SEEN_KEY) === 'true');
  const [settings, setSettings] = useState(false);

  const dismiss = () => {
    localStorage.setItem(SEEN_KEY, 'true');
    setSeen(true);
  };

  return (
    <>
      {risk && !seen && (
        <section className={css.KeyNotice} aria-label={t('Notes.keys_title')}>
          <span className={css.KeyNoticeIcon}>
            <Icon size="200" src={Icons.ShieldAlert} />
          </span>
          <div className={css.KeyNoticeBody}>
            <p className={css.KeyNoticeText}>
              <strong>{t('Notes.keys_title')}</strong>
            </p>
            <p className={css.KeyNoticeText}>{t('Notes.keys_text')}</p>
            <div className={css.KeyNoticeActions}>
              <button
                type="button"
                className={css.KeyNoticeButton}
                onClick={() =>
                  phone ? navigate(getSettingsSectionPath('devices')) : setSettings(true)
                }
              >
                {t('Notes.keys_action')}
              </button>
              <button type="button" className={css.KeyNoticeButton} onClick={dismiss}>
                {t('Notes.keys_dismiss')}
              </button>
            </div>
          </div>
        </section>
      )}
      {settings && (
        <Modal500 requestClose={() => setSettings(false)}>
          <Settings
            initialPage={SettingsPages.DevicesPage}
            requestClose={() => setSettings(false)}
          />
        </Modal500>
      )}
    </>
  );
}
