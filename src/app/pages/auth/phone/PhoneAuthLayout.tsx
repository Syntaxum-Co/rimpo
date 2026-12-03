import React, { FormEventHandler, ReactNode, useEffect, useRef } from 'react';
import { Button, Text, color } from 'folds';
import { useTranslation } from 'react-i18next';
import rimpoIcon from '../../../../../public/rimpo-icon.svg';
import { ThemeKind, useSystemThemeKind } from '../../../hooks/useTheme';
import { setSystemBars } from '../../../plugins/android/ui';
import { resolveColor } from '../../../utils/resolveColor';
import * as css from './phoneAuth.css';

type PhoneAuthLayoutProps = {
  /** Server currently in use; empty when none was chosen yet. */
  server: string;
  serverList: string[];
  allowCustomServer: boolean;
  /** Show the server field (custom or several servers) instead of text. */
  canChangeServer: boolean;
  /** Show the field now; otherwise the server is shown as text. */
  editingServer: boolean;
  /** Why the last server entered was not accepted. */
  serverError?: string;
  onEditServer: () => void;
  onCancelEdit: () => void;
  onServerChange: (server: string) => void;
  /** Discovery status, login flows and errors, once a server is set. */
  children: ReactNode;
};

/**
 * Sign-in on phones: a full-screen petrol brand panel over a plain form area, no card and no
 * web footer. The Android status bar is transparent, so the panel is what colors it.
 */
export function PhoneAuthLayout({
  server,
  serverList,
  allowCustomServer,
  canChangeServer,
  editingServer,
  serverError,
  onEditServer,
  onCancelEdit,
  onServerChange,
  children,
}: PhoneAuthLayoutProps) {
  const { t } = useTranslation();
  const themeKind = useSystemThemeKind();
  const inputRef = useRef<HTMLInputElement>(null);

  // Outside PhoneShell: take the phone insets and tell the activity about the bars.
  useEffect(() => {
    document.body.classList.add('phone-ui');
    return () => document.body.classList.remove('phone-ui');
  }, []);
  useEffect(() => {
    // Deferred a frame so the theme classes are in place. The form area sits under the
    // navigation bar; the status bar is covered by the petrol panel.
    const frame = window.requestAnimationFrame(() => {
      const navColor = resolveColor(color.Surface.Container);
      if (navColor) setSystemBars({ navColor, navLightIcons: themeKind === ThemeKind.Dark });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [themeKind]);

  const showField = canChangeServer && (editingServer || !server);

  useEffect(() => {
    if (editingServer) inputRef.current?.focus();
  }, [editingServer]);

  const submit: FormEventHandler<HTMLFormElement> = (evt) => {
    evt.preventDefault();
    const value = inputRef.current?.value.trim();
    if (value) onServerChange(value);
  };

  return (
    <div className={css.screen}>
      <div className={css.panel} data-testid="phone-auth-panel">
        <img className={css.appIcon} src={rimpoIcon} alt="" />
        <h1 className={css.wordmark}>rimpo</h1>
        <p className={css.tagline}>{t('Phone.auth.tagline')}</p>
      </div>
      <div className={css.form}>
        {showField && allowCustomServer && (
          <form className={css.body} onSubmit={submit}>
            <label className={css.fieldWrap} htmlFor="company-server">
              <span className={css.fieldLabel}>{t('Phone.auth.server_label')}</span>
              <input
                ref={inputRef}
                id="company-server"
                className={css.fieldInput}
                type="text"
                inputMode="url"
                placeholder={t('Phone.auth.server_placeholder')}
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                defaultValue={server}
                aria-invalid={!!serverError}
                aria-describedby={serverError ? 'company-server-error' : undefined}
              />
            </label>
            {serverError && (
              <Text
                as="p"
                id="company-server-error"
                role="alert"
                size="T200"
                style={{ color: color.Critical.Main }}
              >
                {serverError}
              </Text>
            )}
            <Button type="submit" variant="Primary" size="500">
              <Text as="span" size="B500">
                {t('Phone.common.continue')}
              </Text>
            </Button>
            <Text as="p" size="T200" priority="300" align="Center">
              {t('Phone.auth.server_hint')}
            </Text>
            {server && (
              <button type="button" className={css.changeAction} onClick={onCancelEdit}>
                {t('Phone.common.cancel')}
              </button>
            )}
          </form>
        )}
        {showField && !allowCustomServer && (
          <div className={css.body} role="group" aria-label={t('Phone.auth.server_label')}>
            {serverList.map((item) => (
              <Button
                key={item}
                type="button"
                variant={item === server ? 'Primary' : 'Secondary'}
                fill={item === server ? 'Solid' : 'Soft'}
                size="500"
                aria-pressed={item === server}
                onClick={() => onServerChange(item)}
              >
                <Text as="span" size="B500" truncate>
                  {item}
                </Text>
              </Button>
            ))}
            {server && (
              <button type="button" className={css.changeAction} onClick={onCancelEdit}>
                {t('Phone.common.cancel')}
              </button>
            )}
          </div>
        )}
        {!showField && server && (
          <div className={css.serverRow}>
            <span>{t('Phone.auth.server_value', { server })}</span>
            {canChangeServer && (
              <button type="button" className={css.changeAction} onClick={onEditServer}>
                {t('Phone.auth.change')}
              </button>
            )}
          </div>
        )}
        {!(showField && editingServer) && children}
      </div>
    </div>
  );
}
