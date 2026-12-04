import React, { FormEvent, useState } from 'react';
import { Room } from 'matrix-js-sdk';
import { useTranslation } from 'react-i18next';
import { useMatrixClient } from '../../../../hooks/useMatrixClient';
import { useDirectUsers } from '../../../../hooks/useDirectUsers';
import { useAlive } from '../../../../hooks/useAlive';
import { Membership } from '../../../../../types/matrix/room';
import { getMxIdLocalPart, isUserId } from '../../../../utils/matrix';
import { nameInitials } from '../../../../utils/common';
import { UserAvatar } from '../../../../components/user-avatar';
import { BottomSheet, ListRow, TextField } from '../chrome';
import { PhoneAvatar } from '../chrome/PhoneAvatar';
import { sheetActionButton } from '../chrome/chrome.css';
import { failureKey, inviteSuggestions } from '../data/native';
import * as formCss from '../chrome/forms.css';

type InviteSheetProps = { room: Room; open: boolean; onClose: () => void };

/**
 * Invite people to a room, as Cinny's invite prompt: a Matrix ID, with the account's
 * direct-chat partners suggested as it is typed. The sheet stays open for the next person.
 */
export function InviteSheet({ room, open, onClose }: InviteSheetProps) {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const alive = useAlive();
  const people = useDirectUsers();
  const [value, setValue] = useState('');
  const [shownFor, setShownFor] = useState(open);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [invited, setInvited] = useState<string>();
  // Each opening starts empty.
  if (open !== shownFor) {
    setShownFor(open);
    setValue('');
    setError(undefined);
    setInvited(undefined);
  }

  const suggestions = inviteSuggestions(
    people,
    value,
    (userId) => room.getMember(userId)?.membership === Membership.Join
  );

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    const userId = value.trim();
    if (!isUserId(userId)) {
      setError(t('Phone.create.user_id_invalid'));
      return;
    }
    setBusy(true);
    setError(undefined);
    setInvited(undefined);
    mx.invite(room.roomId, userId).then(
      () => {
        if (!alive()) return;
        setBusy(false);
        setValue('');
        setInvited(userId);
      },
      (failure) => {
        if (!alive()) return;
        setBusy(false);
        setError(t(failureKey(failure)));
      }
    );
  };

  return (
    <BottomSheet
      open={open}
      onClose={() => !busy && onClose()}
      title={t('Phone.invite.title', { name: room.name })}
    >
      <form className={formCss.sheetForm} onSubmit={submit} noValidate>
        <TextField
          label={t('Phone.create.user_id')}
          value={value}
          placeholder={t('Phone.create.user_id_placeholder')}
          error={error}
          onChange={(next) => {
            setValue(next);
            setError(undefined);
            setInvited(undefined);
          }}
          verbatim
          autoFocus
        />
        {invited && (
          <p role="status" className={formCss.sheetText}>
            {t('Phone.invite.sent', { user: invited })}
          </p>
        )}
        {suggestions.length > 0 && (
          <div role="group" aria-label={t('Phone.invite.suggestions')}>
            {suggestions.map((userId) => {
              const name = mx.getUser(userId)?.displayName || getMxIdLocalPart(userId) || userId;
              return (
                <ListRow
                  key={userId}
                  height={56}
                  leading={
                    <PhoneAvatar size={32} shape="circle">
                      <UserAvatar userId={userId} renderFallback={() => nameInitials(name)} />
                    </PhoneAvatar>
                  }
                  title={name}
                  subtitle={userId}
                  onClick={() => setValue(userId)}
                />
              );
            })}
          </div>
        )}
        <div className={formCss.sheetActions}>
          <button type="button" className={sheetActionButton} onClick={() => !busy && onClose()}>
            {t('Phone.common.done')}
          </button>
          <button type="submit" className={sheetActionButton} aria-disabled={busy || undefined}>
            {busy ? t('Phone.invite.inviting') : t('Phone.invite.invite')}
          </button>
        </div>
      </form>
    </BottomSheet>
  );
}
