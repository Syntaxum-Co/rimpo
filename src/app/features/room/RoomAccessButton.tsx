import React, { useMemo, useState } from 'react';
import { Icon, PopOut, RectCords, Text } from 'folds';
import FocusTrap from 'focus-trap-react';
import { HistoryVisibility, JoinRule, Room, RoomMember } from 'matrix-js-sdk';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../icons';
import { StateEvent } from '../../../types/matrix/room';
import { useStateEvent } from '../../hooks/useStateEvent';
import { stopPropagation } from '../../utils/keyboard';
import { getMemberServers, getRoomReaders, RoomReaders } from './roomAccess';
import { RiseIn } from '../../styles/Motion.css';
import * as css from './RoomAccessButton.css';

const READER_ICONS: Record<RoomReaders, typeof Icons[keyof typeof Icons]> = {
  anyone: Icons.Globe,
  anyone_joins: Icons.Globe,
  space_joins: Icons.Space,
  servers: Icons.Server,
  people: Icons.Lock,
};
const SHOWN_SERVERS = 4;

/** The room's facts, in plain words: who gets in, what they see, and where messages are kept. */
const useAccessFacts = (room: Room, members: RoomMember[], personName?: string) => {
  const { t } = useTranslation();
  const encrypted = !!useStateEvent(room, StateEvent.RoomEncryption);
  const joinRule: string =
    useStateEvent(room, StateEvent.RoomJoinRules)?.getContent().join_rule ?? JoinRule.Invite;
  const history: string =
    useStateEvent(room, StateEvent.RoomHistoryVisibility)?.getContent().history_visibility ??
    HistoryVisibility.Shared;
  const servers = useMemo(
    () =>
      getMemberServers(
        members.filter(({ membership }) => membership === 'join').map(({ userId }) => userId)
      ),
    [members]
  );
  const readers = getRoomReaders({ encrypted, joinRule, history });

  const readersText: Record<RoomReaders, string> = {
    anyone: t('Room.access.anyone'),
    anyone_joins: t('Room.access.anyone_joins'),
    space_joins: t('Room.access.space_joins'),
    servers: personName
      ? t('Room.access.servers_direct', { name: personName })
      : t('Room.access.servers'),
    people: personName
      ? t('Room.access.people_direct', { name: personName })
      : t('Room.access.people'),
  };

  let joining = t('Room.access.join_invite');
  if (joinRule === JoinRule.Public) joining = t('Room.access.join_public');
  if (readers === 'space_joins') joining = t('Room.access.join_space');
  if (joinRule === JoinRule.Knock) joining = t('Room.access.join_ask');

  let earlier = t('Room.access.history_shared');
  if (encrypted) earlier = t('Room.access.history_encrypted');
  else if (history === HistoryVisibility.WorldReadable) earlier = t('Room.access.history_world');
  else if (history === HistoryVisibility.Invited) earlier = t('Room.access.history_invited');
  else if (history === HistoryVisibility.Joined) earlier = t('Room.access.history_joined');

  const shown = servers.slice(0, SHOWN_SERVERS).join(', ');
  const more = servers.length - SHOWN_SERVERS;
  const stored =
    more > 0 ? t('Room.access.stored_more', { servers: shown, count: more }) : shown || undefined;

  return {
    icon: READER_ICONS[readers],
    summary: readersText[readers],
    rows: [
      { label: t('Room.access.join'), text: joining },
      { label: t('Room.access.history'), text: earlier },
      {
        label: t('Room.access.encryption'),
        text: encrypted ? t('Room.access.encrypted') : t('Room.access.not_encrypted'),
      },
      ...(stored ? [{ label: t('Room.access.stored'), text: stored }] : []),
    ],
  };
};

/** One line in the header that says who can read the room; it opens the facts behind it. */
export function RoomAccessButton({
  room,
  members,
  personName,
}: {
  room: Room;
  members: RoomMember[];
  /** Direct chats: the other person, named instead of "people here". */
  personName?: string;
}) {
  const [anchor, setAnchor] = useState<RectCords>();
  const { icon, summary, rows } = useAccessFacts(room, members, personName);

  return (
    <>
      <button
        type="button"
        className={css.AccessButton}
        aria-expanded={!!anchor}
        onClick={(evt) => setAnchor(evt.currentTarget.getBoundingClientRect())}
      >
        <Icon size="50" src={icon} />
        <Text as="span" size="Inherit" truncate>
          {summary}
        </Text>
      </button>
      <PopOut
        anchor={anchor}
        position="Bottom"
        align="Start"
        offset={6}
        content={
          <FocusTrap
            focusTrapOptions={{
              initialFocus: false,
              fallbackFocus: () => document.body,
              onDeactivate: () => setAnchor(undefined),
              clickOutsideDeactivates: true,
              escapeDeactivates: stopPropagation,
            }}
          >
            <div className={`${css.AccessPanel} ${RiseIn}`} role="dialog" aria-label={summary}>
              <strong className={css.AccessTitle}>{summary}</strong>
              <dl className={css.AccessFacts}>
                {rows.map(({ label, text }) => (
                  <React.Fragment key={label}>
                    <dt className={css.AccessLabel}>{label}</dt>
                    <dd className={css.AccessText}>{text}</dd>
                  </React.Fragment>
                ))}
              </dl>
            </div>
          </FocusTrap>
        }
      />
    </>
  );
}
