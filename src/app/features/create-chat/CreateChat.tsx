import React, { KeyboardEventHandler, useEffect, useId, useRef, useState } from 'react';
import { Avatar, Box, Icon, IconButton, Input, Spinner, Switch, Text, color, toRem } from 'folds';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../icons';
import { useMatrixClient } from '../../hooks/useMatrixClient';
import { useMediaAuthentication } from '../../hooks/useMediaAuthentication';
import { SettingTile } from '../../components/setting-tile';
import { UserAvatar, UserInitial } from '../../components/user-avatar';
import { mxcUrlToHttp } from '../../utils/matrix';
import { PersonSuggestion, peopleSuggestions } from '../../pages/client/phone/data/people';
import { useKnownPeople, useUserDirectory } from '../../pages/client/phone/hooks/usePeople';
import { StartChat } from './useStartChat';
import * as css from './CreateChat.css';

type PersonOptionProps = {
  id: string;
  person: PersonSuggestion;
  agent: boolean;
  active: boolean;
  creating: boolean;
  disabled: boolean;
  onHover: () => void;
  onOpen: () => void;
};

function PersonOption({
  id,
  person,
  agent,
  active,
  creating,
  disabled,
  onHover,
  onOpen,
}: PersonOptionProps) {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const authenticated = useMediaAuthentication();
  const address = person.source === 'address';
  const unknown = person.name === person.userId;
  const src = person.avatarMxc
    ? mxcUrlToHttp(mx, person.avatarMxc, authenticated, 96, 96, 'crop') ?? undefined
    : undefined;

  return (
    // The keyboard stays in the field, which moves the active option and opens it with Enter.
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/interactive-supports-focus
    <div
      id={id}
      role="option"
      aria-selected={active}
      aria-disabled={disabled}
      className={css.Row}
      onMouseMove={onHover}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onOpen}
    >
      <Avatar size="300" radii="Pill">
        {address && unknown ? (
          <span className={css.AddressIcon}>
            <Icon size="200" src={Icons.Mention} />
          </span>
        ) : (
          <UserAvatar
            userId={person.userId}
            src={src}
            renderFallback={() => <UserInitial name={person.name} />}
          />
        )}
      </Avatar>
      <Box direction="Column" style={{ minWidth: 0 }}>
        <Text as="span" size="T300" truncate>
          {address ? t('Desktop.shell.people.message_to', { user: person.userId }) : person.name}
        </Text>
        <Text as="span" className={css.Meta} truncate>
          {agent && `${t('Desktop.shell.people.agent_note')} · `}
          {address && unknown && !agent ? t('Desktop.shell.people.address_hint') : person.userId}
        </Text>
      </Box>
      {creating && (
        <Spinner variant="Primary" size="200" aria-label={t('Desktop.shell.people.starting')} />
      )}
    </div>
  );
}

type CreateChatProps = {
  defaultUserId?: string;
  startChat: StartChat;
};

/**
 * Finding someone to write to, with the phone's rules: people you know before typing, then
 * their matches and the server's directory, and a full Matrix ID or `matrix.to` link always.
 */
export function CreateChat({ defaultUserId, startChat }: CreateChatProps) {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState(defaultUserId ?? '');
  const [encryption, setEncryption] = useState(true);
  const [active, setActive] = useState(0);
  const { start, creating, failure, agentIds } = startChat;

  const known = useKnownPeople();
  const directory = useUserDirectory(query);
  const typed = query.trim() !== '';
  const people = peopleSuggestions({
    query,
    recent: known.recent,
    shared: known.shared,
    directory: directory.results,
    ownUserId: mx.getSafeUserId(),
    limit: typed ? undefined : 8,
  });
  const activeIndex = Math.min(active, people.length - 1);
  const optionId = (index: number) => `${listId}-${index}`;
  const activeId = activeIndex >= 0 ? optionId(activeIndex) : undefined;

  useEffect(() => {
    if (activeId) document.getElementById(activeId)?.scrollIntoView({ block: 'nearest' });
  }, [activeId]);

  const handleKeyDown: KeyboardEventHandler<HTMLInputElement> = (event) => {
    // While an input method composes, its keys are its own.
    if (event.nativeEvent.isComposing || people.length === 0) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActive((activeIndex + step + people.length) % people.length);
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      start(people[activeIndex].userId, encryption);
    }
  };

  return (
    <Box direction="Column" gap="500">
      <Input
        ref={inputRef}
        role="combobox"
        aria-label={t('Desktop.shell.people.field')}
        aria-expanded={people.length > 0}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={activeId}
        placeholder={t('Desktop.shell.people.field')}
        name="userIdInput"
        variant="SurfaceVariant"
        size="500"
        radii="400"
        autoFocus
        autoComplete="off"
        spellCheck={false}
        value={query}
        onChange={(event: React.ChangeEvent<HTMLInputElement>) => {
          setQuery(event.target.value);
          setActive(0);
        }}
        onKeyDown={handleKeyDown}
        before={<Icon size="200" src={Icons.Search} />}
        after={
          <>
            {typed && directory.loading && (
              <span role="status" aria-label={t('Desktop.shell.people.searching')}>
                <Spinner variant="Secondary" size="200" />
              </span>
            )}
            {query && (
              <IconButton
                size="300"
                radii="300"
                variant="SurfaceVariant"
                aria-label={t('Desktop.shell.people.clear')}
                title={t('Desktop.shell.people.clear')}
                onClick={() => {
                  setQuery('');
                  inputRef.current?.focus();
                }}
              >
                <Icon size="100" src={Icons.Cross} />
              </IconButton>
            )}
          </>
        }
      />
      <SettingTile
        title={t('Desktop.shell.people.encryption')}
        description={t('Desktop.shell.people.encryption_text')}
        after={
          <Switch
            variant="Primary"
            aria-label={t('Desktop.shell.people.encryption')}
            value={encryption}
            onChange={setEncryption}
            disabled={!!creating}
          />
        }
      />
      {failure && (
        <Text role="alert" size="T300" style={{ color: color.Critical.Main }}>
          {t(failure)}
        </Text>
      )}
      {typed && directory.failed && (
        <Text role="status" size="T300">
          {t('Desktop.shell.people.directory_failed')}
        </Text>
      )}
      <Box direction="Column" gap="200">
        {people.length > 0 && (
          <Text as="h2" size="L400">
            {t(typed ? 'Desktop.shell.people.results' : 'Desktop.shell.people.suggested')}
          </Text>
        )}
        <div
          id={listId}
          role="listbox"
          aria-label={t('Desktop.shell.people.results')}
          className={css.List}
        >
          {people.map((person, index) => (
            <PersonOption
              key={person.userId}
              id={optionId(index)}
              person={person}
              agent={agentIds.includes(person.userId)}
              active={index === activeIndex}
              creating={creating === person.userId}
              disabled={!!creating && creating !== person.userId}
              onHover={() => setActive(index)}
              onOpen={() => start(person.userId, encryption)}
            />
          ))}
        </div>
        {people.length === 0 && !(typed && directory.loading) && (
          <Box
            role="status"
            direction="Column"
            alignItems="Center"
            gap="100"
            style={{ padding: `${toRem(16)} 0` }}
          >
            <Text size="H6" align="Center">
              {t(typed ? 'Desktop.shell.people.none_title' : 'Desktop.shell.people.start_title')}
            </Text>
            <Text size="T300" priority="300" align="Center">
              {t(typed ? 'Desktop.shell.people.none_text' : 'Desktop.shell.people.start_text')}
            </Text>
          </Box>
        )}
      </Box>
    </Box>
  );
}
