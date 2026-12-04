import React, { FormEvent, useEffect, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { JoinAddress, parseJoinAddress } from '../../../../components/join-address-prompt';
import { BottomSheet } from '../chrome';
import * as css from './conversations.css';

type JoinRoomSheetProps = {
  open: boolean;
  onClose: () => void;
  /** Called with a valid address; the caller closes the sheet and opens the room. */
  onJoin: (address: JoinAddress) => void;
  /** Translated title and field label, for joining a space instead of a room. */
  title?: string;
  label?: string;
};

/** "Join a room" by address or matrix.to link; the room screen then offers to join it. */
export function JoinRoomSheet({ open, onClose, onJoin, title, label }: JoinRoomSheetProps) {
  const { t } = useTranslation();
  const fieldId = useId();
  const errorId = useId();
  const [value, setValue] = useState('');
  const [invalid, setInvalid] = useState(false);

  useEffect(() => {
    if (!open) return;
    setValue('');
    setInvalid(false);
  }, [open]);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const address = parseJoinAddress(value);
    if (!address) {
      setInvalid(true);
      return;
    }
    onJoin(address);
  };

  return (
    <BottomSheet open={open} onClose={onClose} title={title ?? t('Phone.new.join')}>
      <form className={css.form} onSubmit={handleSubmit} noValidate>
        <div className={css.field}>
          <label htmlFor={fieldId} className={css.field}>
            <span className={css.fieldLabel}>{label ?? t('Phone.join.label')}</span>
            <input
              id={fieldId}
              className={css.fieldInput}
              value={value}
              onChange={(event) => {
                setValue(event.target.value);
                setInvalid(false);
              }}
              placeholder={t('Phone.join.placeholder')}
              autoComplete="off"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="go"
              aria-invalid={invalid}
              aria-describedby={invalid ? errorId : undefined}
            />
          </label>
          {invalid && (
            <span id={errorId} className={css.error}>
              {t('Phone.join.invalid')}
            </span>
          )}
        </div>
        <button type="submit" className={css.fullButton}>
          {t('Phone.join.submit')}
        </button>
      </form>
    </BottomSheet>
  );
}
