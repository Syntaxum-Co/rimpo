import React, { FormEvent, useState } from 'react';
import { Room } from 'matrix-js-sdk';
import { useTranslation } from 'react-i18next';
import { useMatrixClient } from '../../../../hooks/useMatrixClient';
import { useMediaAuthentication } from '../../../../hooks/useMediaAuthentication';
import { useAlive } from '../../../../hooks/useAlive';
import { Membership } from '../../../../../types/matrix/room';
import { mxcUrlToHttp } from '../../../../utils/matrix';
import { nameInitials } from '../../../../utils/common';
import { UserAvatar } from '../../../../components/user-avatar';
import { BottomSheet, ListRow, TextField } from '../chrome';
import { PhoneAvatar } from '../chrome/PhoneAvatar';
import { sheetActionButton } from '../chrome/chrome.css';
import { failureKey } from '../data/native';
import { parseUserAddress, peopleSuggestions, PersonSuggestion } from '../data/people';
import { useKnownPeople, useUserDirectory } from '../hooks/usePeople';
import { InviteFacts } from '../../../../components/invite-user-prompt/InviteFacts';
import * as formCss from '../chrome/forms.css';
import * as css from './room.css';

type InviteSheetProps = { room: Room; open: boolean; onClose: () => void };

// Suggestions shown under the field; the directory finds anyone else by typing.
const INVITE_SUGGESTIONS = 6;

/**
 * Invite people to a room. Typing a name searches the people you share rooms with and the
 * server's user directory, as the new-message screen does; a full Matrix ID or `matrix.to` link
 * always works. A tap invites at once, and the sheet stays open for the next person. People
 * already in the room, or already invited, are not offered.
 */
export function InviteSheet({ room, open, onClose }: InviteSheetProps) {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const useAuthentication = useMediaAuthentication();
  const alive = useAlive();
  const known = useKnownPeople();
  const [value, setValue] = useState('');
  const [shownFor, setShownFor] = useState(open);
  const [busy, setBusy] = useState<string>();
  const [error, setError] = useState<string>();
  const [invited, setInvited] = useState<string[]>([]);
  const [lastName, setLastName] = useState<string>();
  // Each opening starts empty.
  if (open !== shownFor) {
    setShownFor(open);
    setValue('');
    setError(undefined);
    setInvited([]);
  }
  const directory = useUserDirectory(open ? value : '');

  const inRoom = (userId: string) => {
    const membership = room.getMember(userId)?.membership;
    return membership === Membership.Join || membership === Membership.Invite;
  };
  const suggestions = peopleSuggestions({
    query: value,
    recent: known.recent,
    shared: known.shared,
    directory: directory.results,
    ownUserId: mx.getSafeUserId(),
    limit: 40,
  })
    .filter((person) => !inRoom(person.userId) || invited.includes(person.userId))
    .slice(0, INVITE_SUGGESTIONS);

  const invite = (userId: string, name: string) => {
    if (busy || invited.includes(userId)) return;
    setBusy(userId);
    setError(undefined);
    mx.invite(room.roomId, userId).then(
      () => {
        if (!alive()) return;
        setBusy(undefined);
        setValue('');
        setInvited((list) => [...list, userId]);
        // Read out the name, not the ID, for the status line.
        setLastName(name);
      },
      (failure) => {
        if (!alive()) return;
        setBusy(undefined);
        setError(t(failureKey(failure)));
      }
    );
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const address = parseUserAddress(value);
    if (address) {
      invite(address, address);
      return;
    }
    // Enter on a name invites the first match.
    const first = suggestions.find((p) => !invited.includes(p.userId));
    if (first) invite(first.userId, first.name);
    else setError(t('Phone.invite.not_found'));
  };

  const avatar = (person: PersonSuggestion) =>
    person.avatarMxc
      ? mxcUrlToHttp(mx, person.avatarMxc, useAuthentication, 64, 64, 'crop') ?? undefined
      : undefined;

  return (
    <BottomSheet
      open={open}
      onClose={() => !busy && onClose()}
      title={t('Phone.invite.title', { name: room.name })}
    >
      <form className={formCss.sheetForm} onSubmit={submit} noValidate>
        <TextField
          label={t('Phone.invite.search')}
          value={value}
          placeholder={t('Phone.invite.search_placeholder')}
          error={error}
          onChange={(next) => {
            setValue(next);
            setError(undefined);
          }}
          verbatim
          autoFocus
        />
        {lastName && invited.length > 0 && (
          <p role="status" className={formCss.sheetText}>
            {t('Phone.invite.sent', { user: lastName })}
          </p>
        )}
        <div className={css.inviteFacts}>
          <InviteFacts room={room} />
        </div>
        {suggestions.length > 0 && (
          <div role="group" aria-label={t('Phone.invite.suggestions')}>
            {suggestions.map((person) => {
              const done = invited.includes(person.userId);
              let status = person.userId;
              if (busy === person.userId) status = t('Phone.invite.inviting');
              if (done) status = t('Phone.invite.done_row');
              return (
                <ListRow
                  key={person.userId}
                  height={56}
                  leading={
                    <PhoneAvatar size={32} shape="circle">
                      <UserAvatar
                        userId={person.userId}
                        src={avatar(person)}
                        alt={person.name}
                        renderFallback={() => nameInitials(person.name)}
                      />
                    </PhoneAvatar>
                  }
                  title={person.name}
                  subtitle={status}
                  onClick={() => invite(person.userId, person.name)}
                />
              );
            })}
          </div>
        )}
        {value.trim() !== '' && directory.loading && suggestions.length === 0 && (
          <p className={formCss.sheetText}>{t('Phone.invite.searching')}</p>
        )}
        <div className={formCss.sheetActions}>
          <button type="button" className={sheetActionButton} onClick={() => !busy && onClose()}>
            {t('Phone.common.done')}
          </button>
          <button type="submit" className={sheetActionButton} aria-disabled={!!busy || undefined}>
            {busy ? t('Phone.invite.inviting') : t('Phone.invite.invite')}
          </button>
        </div>
      </form>
    </BottomSheet>
  );
}
