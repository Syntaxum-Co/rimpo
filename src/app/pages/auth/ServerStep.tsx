import React, { FormEventHandler, useEffect, useId, useRef, useState } from 'react';
import classNames from 'classnames';
import { useTranslation } from 'react-i18next';
import * as css from './styles.css';
import {
  ResolvedServer,
  ServerResolveError,
  isValidServer,
  normalizeServer,
  resolveServer,
} from './serverResolve';

/** How long the found check is shown before the card moves on. */
const FOUND_DELAY = 750;

type Status =
  | { kind: 'idle' }
  | { kind: 'invalid'; message: string }
  | { kind: 'loading' }
  | { kind: 'failed'; message: string }
  | { kind: 'found'; server: ResolvedServer };

type ServerStepProps = {
  initialServer?: string;
  serverList: string[];
  allowCustomServer: boolean;
  allowRegistration: boolean;
  /** Called once a server answered; `onFound` runs right away, `onDone` after the check. */
  onFound: () => void;
  onDone: (serverName: string) => void;
  /** Phones put the title above the form and use their own wording; desktop leaves these out. */
  showHeading?: boolean;
  label?: string;
  placeholder?: string;
  /** Shown under the field while there is no status to show. */
  hint?: string;
  /** Focus the field on mount. Phones only do so when editing a server, not on first launch. */
  autoFocus?: boolean;
};

export function ServerStep({
  initialServer,
  serverList,
  allowCustomServer,
  allowRegistration,
  onFound,
  onDone,
  showHeading = true,
  label,
  placeholder,
  hint,
  autoFocus = true,
}: ServerStepProps) {
  const { t } = useTranslation();
  const inputRef = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState(initialServer ?? '');
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  const id = useId();
  const inputId = `${id}-server`;
  const messageId = `${id}-message`;
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    // Editing an existing server: select it so it can be typed over.
    if (autoFocus) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
    return () => {
      mountedRef.current = false;
    };
    // Only on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const submit = async (raw: string) => {
    if (status.kind === 'loading' || status.kind === 'found') return;
    const serverName = normalizeServer(raw);
    if (!serverName) {
      setStatus({ kind: 'invalid', message: t('Auth.server.error_empty') });
      inputRef.current?.focus();
      return;
    }
    if (!isValidServer(serverName)) {
      setStatus({ kind: 'invalid', message: t('Auth.server.error_invalid') });
      inputRef.current?.focus();
      return;
    }
    if (!allowCustomServer && !serverList.includes(serverName)) {
      setStatus({ kind: 'invalid', message: t('Auth.server.error_not_allowed') });
      return;
    }
    setValue(serverName);
    setStatus({ kind: 'loading' });
    try {
      const server = await resolveServer(serverName, allowRegistration);
      if (!mountedRef.current) return;
      setStatus({ kind: 'found', server });
      onFound();
      window.setTimeout(() => {
        if (mountedRef.current) onDone(serverName);
      }, FOUND_DELAY);
    } catch (err) {
      if (!mountedRef.current) return;
      const kind = err instanceof ServerResolveError ? err.kind : 'no_response';
      setStatus({
        kind: 'failed',
        message:
          kind === 'not_found'
            ? t('Auth.server.error_not_found')
            : t('Auth.server.error_no_response'),
      });
    }
  };

  const handleSubmit: FormEventHandler<HTMLFormElement> = (evt) => {
    evt.preventDefault();
    submit(value);
  };

  const busy = status.kind === 'loading' || status.kind === 'found';
  const hasError = status.kind === 'invalid' || status.kind === 'failed';
  const showSuggestions = serverList.length > 1 || !allowCustomServer;

  let message: React.ReactNode = null;
  if (status.kind === 'loading') {
    message = (
      <>
        <span className={css.AuthSpinner} style={{ width: 12, height: 12 }} aria-hidden />
        {t('Auth.server.searching')}
      </>
    );
  } else if (status.kind === 'found') {
    message = t('Auth.server.found', {
      server: status.server.serverName.replace(/^http:\/\//, ''),
    });
  } else if (hasError) {
    message = status.message;
  } else if (hint) {
    message = hint;
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      style={{ display: 'flex', flexDirection: 'column', gap: 20 }}
    >
      {showHeading && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <h1 className={css.StepTitle}>{t('Auth.server.title')}</h1>
          <p className={css.StepSubtitle}>{t('Auth.server.subtitle')}</p>
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {allowCustomServer && (
          <>
            <label className={css.FieldLabel} htmlFor={inputId}>
              {label ?? t('Auth.server.label')}
            </label>
            <div className={css.FieldWrap}>
              <input
                ref={inputRef}
                id={inputId}
                className={css.TextField}
                type="text"
                inputMode="url"
                autoComplete="url"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                placeholder={placeholder ?? t('Auth.server.placeholder')}
                value={value}
                readOnly={busy}
                aria-invalid={hasError}
                aria-describedby={messageId}
                data-found={status.kind === 'found'}
                onChange={(evt) => {
                  setValue(evt.target.value);
                  if (status.kind !== 'idle') setStatus({ kind: 'idle' });
                }}
              />
              {status.kind === 'found' && (
                <svg className={css.FieldCheck} viewBox="0 0 18 18" fill="none" aria-hidden>
                  <path
                    className={css.FieldCheckPath}
                    d="M3.5 9.5l3.5 3.5 7.5-8"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              )}
            </div>
          </>
        )}
        {showSuggestions && serverList.length > 0 && (
          <div
            className={css.Suggestions}
            role="group"
            aria-label={
              allowCustomServer ? t('Auth.server.suggestions') : label ?? t('Auth.server.label')
            }
          >
            {serverList.map((item) => (
              <button
                key={item}
                type="button"
                className={css.Suggestion}
                aria-pressed={normalizeServer(value) === item}
                disabled={busy}
                onClick={() => {
                  setValue(item);
                  submit(item);
                }}
              >
                {item}
              </button>
            ))}
          </div>
        )}
        <div
          id={messageId}
          className={classNames(
            css.FieldMessage,
            hasError && css.FieldMessageError,
            status.kind === 'found' && css.FieldMessageSuccess
          )}
          aria-live="polite"
          role={hasError ? 'alert' : undefined}
        >
          {message}
        </div>
      </div>

      {allowCustomServer && (
        <button type="submit" className={css.PrimaryButton} disabled={busy} aria-busy={busy}>
          {busy ? (
            <>
              <span className={css.AuthSpinner} aria-hidden />
              <span className={css.VisuallyHidden}>{t('Auth.server.searching')}</span>
            </>
          ) : (
            t('Auth.continue')
          )}
        </button>
      )}
    </form>
  );
}
