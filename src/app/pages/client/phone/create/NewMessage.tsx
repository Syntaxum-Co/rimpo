import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Icon, Spinner } from 'folds';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../../../icons';
import { useMatrixClient } from '../../../../hooks/useMatrixClient';
import { useMediaAuthentication } from '../../../../hooks/useMediaAuthentication';
import { useAccountData } from '../../../../hooks/useAccountData';
import { useAlive } from '../../../../hooks/useAlive';
import { AccountDataEvent } from '../../../../../types/matrix/accountData';
import { Membership } from '../../../../../types/matrix/room';
import { mxcUrlToHttp } from '../../../../utils/matrix';
import { nameInitials } from '../../../../utils/common';
import { UserAvatar } from '../../../../components/user-avatar';
import { createDirectChat } from '../../../../features/create-chat';
import { getDirectCreateSearchParams } from '../../../pathSearchParam';
import { getDirectRoomPath } from '../../../pathUtils';
import { EmptyState, ListRow, Notice, SwitchRow, TopAppBar } from '../chrome';
import { PhoneAvatar } from '../chrome/PhoneAvatar';
import { usePhoneBack } from '../hooks/usePhoneBack';
import { useKnownPeople, useUserDirectory } from '../hooks/usePeople';
import { useAgentDirectory } from '../agents/useAgentDirectory';
import { failureKey } from '../data/native';
import {
  directChatEncrypted,
  findDirectRoom,
  PersonSuggestion,
  peopleSuggestions,
} from '../data/people';
import * as css from './create.css';

type PersonRowProps = {
  person: PersonSuggestion;
  /** An agent account: its chat is never encrypted, which the row says. */
  agent: boolean;
  creating: boolean;
  onOpen: (person: PersonSuggestion) => void;
};

function PersonRow({ person, agent, creating, onOpen }: PersonRowProps) {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const authenticated = useMediaAuthentication();
  const address = person.source === 'address';
  // A typed address nobody here knows has no name or picture yet.
  const unknown = person.name === person.userId;
  const src = person.avatarMxc
    ? mxcUrlToHttp(mx, person.avatarMxc, authenticated, 96, 96, 'crop') ?? undefined
    : undefined;
  return (
    <ListRow
      leading={
        address && unknown ? (
          <span className={css.addressIcon}>
            <Icon src={Icons.Mention} size="400" />
          </span>
        ) : (
          <PhoneAvatar size={48} shape="circle">
            <UserAvatar
              userId={person.userId}
              src={src}
              renderFallback={() => nameInitials(person.name)}
            />
          </PhoneAvatar>
        )
      }
      title={address ? t('Phone.people.message_to', { user: person.userId }) : person.name}
      subtitle={
        <>
          {agent && <span className={css.agentNote}>{t('Phone.people.agent_note')} · </span>}
          {address && unknown && !agent ? t('Phone.people.address_hint') : person.userId}
        </>
      }
      trailing={
        creating ? (
          <Spinner variant="Secondary" size="200" aria-label={t('Phone.create.starting')} />
        ) : undefined
      }
      onClick={() => onOpen(person)}
    />
  );
}

/**
 * New message: one search field, focused on arrival. Before typing it suggests recent
 * direct-message partners, then people from rooms you share; typing filters them at once and
 * asks the user directory, and a full Matrix ID or `matrix.to` link can always be messaged.
 * A tap opens the chat you already have, or starts one: end-to-end encrypted as the switch
 * under the field says (on by default, as Cinny's "Create Chat"), except with an agent, whose
 * chat is never encrypted because the Gateway does not read encrypted rooms. The chat replaces
 * this screen, so back from it returns to the tab below. A profile's "Message" opens it with
 * the ID filled in, or goes straight to the existing chat.
 */
export function NewMessage() {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const alive = useAlive();
  const navigate = useNavigate();
  const back = usePhoneBack();
  const [searchParams] = useSearchParams();
  const { userId: givenUserId } = getDirectCreateSearchParams(searchParams);
  const directEvent = useAccountData(AccountDataEvent.Direct);
  const [query, setQuery] = useState(givenUserId ?? '');
  const [encryption, setEncryption] = useState(true);
  const [creating, setCreating] = useState<string>();
  // Config agents at once, plus the Gateway's when it answers: agent DMs are not encrypted.
  const agentIds = useAgentDirectory().matrixUserIds;
  const [error, setError] = useState<string>();
  const inputRef = useRef<HTMLInputElement>(null);
  const known = useKnownPeople();
  const directory = useUserDirectory(query);
  const suggestions = peopleSuggestions({
    query,
    recent: known.recent,
    shared: known.shared,
    directory: directory.results,
    ownUserId: mx.getSafeUserId(),
  });

  const existingRoom = useCallback(
    (userId: string) =>
      findDirectRoom(
        directEvent?.getContent(),
        userId,
        (id) => mx.getRoom(id)?.getMyMembership() === Membership.Join,
        (id) => mx.getRoom(id)?.getLastActiveTimestamp() ?? 0
      ),
    [mx, directEvent]
  );

  const openChat = useCallback(
    (roomId: string) => navigate(getDirectRoomPath(roomId), { replace: true }),
    [navigate]
  );

  // A chat with the given person already exists: open it instead.
  useEffect(() => {
    if (!givenUserId) return;
    const roomId = existingRoom(givenUserId);
    if (roomId) openChat(roomId);
  }, [givenUserId, existingRoom, openChat]);

  const open = ({ userId }: PersonSuggestion) => {
    if (creating) return;
    const roomId = existingRoom(userId);
    if (roomId) {
      openChat(roomId);
      return;
    }
    setCreating(userId);
    setError(undefined);
    createDirectChat(mx, userId, directChatEncrypted(userId, agentIds, encryption)).then(
      (newRoomId) => {
        if (alive()) openChat(newRoomId);
      },
      (failure) => {
        if (!alive()) return;
        setCreating(undefined);
        setError(t(failureKey(failure)));
      }
    );
  };

  const typed = query.trim() !== '';
  const searching = typed && directory.loading;
  const field = (
    <form role="search" className={css.searchForm} onSubmit={(event) => event.preventDefault()}>
      <input
        ref={inputRef}
        type="search"
        className={css.searchInput}
        aria-label={t('Phone.people.field')}
        placeholder={t('Phone.people.field')}
        enterKeyHint="search"
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="none"
        spellCheck={false}
        // The keyboard comes up with the screen: finding someone is all it is for.
        // eslint-disable-next-line jsx-a11y/no-autofocus
        autoFocus
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      {searching && (
        <span className={css.searchSpinner} role="status" aria-label={t('Phone.people.searching')}>
          <Spinner variant="Secondary" size="100" />
        </span>
      )}
      {query && (
        <button
          type="button"
          className={css.searchClear}
          aria-label={t('Phone.search.clear')}
          onClick={() => {
            setQuery('');
            inputRef.current?.focus();
          }}
        >
          <Icon src={Icons.Cross} size="300" />
        </button>
      )}
    </form>
  );

  return (
    <div className={css.screen}>
      <TopAppBar title={t('Phone.new.message')} onBack={back} field={field} />
      <div className={css.peopleOptions}>
        <SwitchRow
          leading={<Icon src={Icons.Lock} size="200" />}
          title={t('Phone.create.encryption')}
          checked={encryption}
          disabled={!!creating}
          onChange={setEncryption}
        />
      </div>
      <div className={css.peopleList}>
        {error && <Notice>{error}</Notice>}
        {typed && directory.failed && (
          <Notice role="status">{t('Phone.people.directory_error')}</Notice>
        )}
        {suggestions.length > 0 && (
          <section aria-label={t(typed ? 'Phone.people.results' : 'Phone.people.suggested')}>
            {!typed && <h2 className={css.peopleLabel}>{t('Phone.people.suggested')}</h2>}
            {suggestions.map((person) => (
              <PersonRow
                key={person.userId}
                person={person}
                agent={agentIds.includes(person.userId)}
                creating={creating === person.userId}
                onOpen={open}
              />
            ))}
          </section>
        )}
        {suggestions.length === 0 && !typed && (
          <EmptyState
            icon={Icons.User}
            title={t('Phone.people.start_title')}
            text={t('Phone.people.start_text')}
          />
        )}
        {suggestions.length === 0 && typed && !searching && (
          <EmptyState
            icon={Icons.Search}
            title={t('Phone.people.none_title')}
            text={t('Phone.people.none_text')}
          />
        )}
      </div>
    </div>
  );
}
