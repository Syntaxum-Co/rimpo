import React, { useEffect, useId, useMemo, useState } from 'react';
import classNames from 'classnames';
import dayjs from 'dayjs';
import { Box, Icon, Input, Text, TextArea, toRem } from 'folds';
import type { Room } from 'matrix-js-sdk';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../../icons';
import { useMatrixClient } from '../../../hooks/useMatrixClient';
import { useMediaAuthentication } from '../../../hooks/useMediaAuthentication';
import { TimeOfDay } from '../../../components/date-time-choice';
import { UserAvatar } from '../../../components/user-avatar';
import {
  BottomSheet,
  MultilineField,
  PhoneAvatar,
  PickerSheet,
  TextField,
  ValueRow,
} from '../../../pages/client/phone/chrome';
import { sheetActionButton } from '../../../pages/client/phone/chrome/chrome.css';
import { sheetActions, sheetText } from '../../../pages/client/phone/chrome/forms.css';
import { searchForm, searchInput } from '../../../pages/client/phone/create/create.css';
import { useRoomLabel } from '../../../pages/client/phone/hooks/useRoomLabel';
import { nameInitials } from '../../../utils/common';
import { SettingsSelect } from '../../settings/SettingsSelect';
import { declaredAgents } from '../agentActions';
import type { ManagedAgent } from '../agentManagerApi';
import { PROVIDER_NAMES } from '../providers';
import { useRoomCandidates } from '../useRoomCandidates';
import * as noteCss from '../webhooks/Webhooks.css';
import {
  ANSWER_MINUTES,
  Day,
  DAYS,
  DOES,
  DOES_ORDER,
  NewSchedule,
  SCHEDULE_LIMITS,
  ScheduleDoes,
} from './scheduleData';
import {
  dayName,
  findZones,
  formatDuration,
  formatZone,
  readTime,
  timeZones,
  weekFrom,
  writeTime,
} from './scheduleTimes';
import * as css from './Schedules.css';

type Member = { userId: string; name: string; avatar?: string };

/** The people in a room who could answer: not the agent, nor others that say they are one. */
function useRoomPeople(roomId: string, account: string): Member[] {
  const mx = useMatrixClient();
  const authenticated = useMediaAuthentication();
  const room: Room | null = roomId ? mx.getRoom(roomId) : null;
  const [loaded, setLoaded] = useState(0);
  useEffect(() => {
    let alive = true;
    room
      ?.loadMembersIfNeeded()
      .catch(() => undefined)
      .then(() => alive && setLoaded((n) => n + 1));
    return () => {
      alive = false;
    };
  }, [room]);
  return useMemo(() => {
    if (!room) return [];
    const agents = new Set([
      account,
      ...declaredAgents(room).map(({ matrixUserId }) => matrixUserId),
    ]);
    return room
      .getJoinedMembers()
      .filter(({ userId }) => !agents.has(userId))
      .map((member) => ({
        userId: member.userId,
        name: member.name,
        avatar:
          member.getAvatarUrl(mx.baseUrl, 64, 64, 'crop', undefined, false, authenticated) ??
          undefined,
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
    // `loaded` re-reads the members once they are in.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mx, room, account, authenticated, loaded]);
}

type PeopleProps = {
  members: Member[];
  chosen: string[];
  onChange: (people: string[]) => void;
};

/** Everyone in the room, or the ones that are ticked. */
function People({ members, chosen, onChange }: PeopleProps) {
  const { t } = useTranslation();
  const full = chosen.length >= SCHEDULE_LIMITS.people;
  return (
    <div role="group" aria-label={t('Schedules.people')}>
      <button
        type="button"
        role="checkbox"
        aria-checked={chosen.length === 0}
        className={css.person}
        onClick={() => onChange([])}
      >
        <span className={css.personName}>{t('Schedules.everyone')}</span>
        <span className={css.check}>
          <Icon size="50" src={Icons.Check} />
        </span>
      </button>
      {members.map(({ userId, name, avatar }) => {
        const on = chosen.includes(userId);
        return (
          <button
            key={userId}
            type="button"
            role="checkbox"
            aria-checked={on}
            disabled={full && !on}
            className={css.person}
            onClick={() =>
              onChange(on ? chosen.filter((other) => other !== userId) : [...chosen, userId])
            }
          >
            <PhoneAvatar size={32} shape="circle">
              <UserAvatar
                userId={userId}
                src={avatar}
                alt={name}
                renderFallback={() => nameInitials(name)}
              />
            </PhoneAvatar>
            <span className={css.personName}>{name}</span>
            <span className={css.check}>
              <Icon size="50" src={Icons.Check} />
            </span>
          </button>
        );
      })}
    </div>
  );
}

function Days({ days, onChange }: { days: Day[]; onChange: (days: Day[]) => void }) {
  const { t, i18n } = useTranslation();
  return (
    <div className={css.days} role="group" aria-label={t('Schedules.days')}>
      {weekFrom(dayjs().startOf('week').day()).map((day) => (
        <button
          key={day}
          type="button"
          className={css.day}
          aria-pressed={days.includes(day)}
          aria-label={dayName(day, i18n.language, 'long')}
          onClick={() => onChange(DAYS.filter((other) => (other === day) !== days.includes(other)))}
        >
          {dayName(day, i18n.language, 'short')}
        </button>
      ))}
    </div>
  );
}

type ZoneSheetProps = {
  open: boolean;
  zones: string[];
  selected: string;
  onSelect: (zone: string) => void;
  onClose: () => void;
};

function ZoneSheet({ open, zones, selected, onSelect, onClose }: ZoneSheetProps) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const found = open ? findZones(zones, query) : [];
  return (
    <PickerSheet
      open={open}
      title={t('Schedules.time_zone')}
      options={found.map((zone) => ({ value: zone, label: formatZone(zone) }))}
      selected={selected}
      onSelect={(zone) => {
        setQuery('');
        onSelect(zone);
      }}
      onClose={() => {
        setQuery('');
        onClose();
      }}
      before={
        <form
          role="search"
          className={classNames(searchForm, css.search)}
          onSubmit={(event) => event.preventDefault()}
        >
          <Icon size="100" src={Icons.Search} />
          <input
            type="search"
            className={searchInput}
            aria-label={t('Schedules.zone_find')}
            placeholder={t('Schedules.zone_find')}
            enterKeyHint="search"
            autoComplete="off"
            spellCheck={false}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </form>
      }
    >
      {/* Keeps the height while searching, so the field doesn't move under the finger. */}
      <div style={{ minHeight: `calc(50vh - ${toRem(56 * found.length)})` }}>
        {found.length === 0 && <p className={sheetText}>{t('Schedules.zone_none')}</p>}
      </div>
    </PickerSheet>
  );
}

type FieldsProps = {
  agent: ManagedAgent;
  draft: NewSchedule;
  onChange: (draft: NewSchedule) => void;
  phone?: boolean;
};

/** What to decide about a new schedule. */
export function ScheduleFields({ agent, draft, onChange, phone }: FieldsProps) {
  const { t, i18n } = useTranslation();
  const mx = useMatrixClient();
  const label = useRoomLabel();
  const id = useId();
  const [picker, setPicker] = useState<'does' | 'room' | 'zone' | 'people' | 'minutes'>();
  const zones = useMemo(timeZones, []);
  // Where the agent is allowed to answer, without encryption.
  const rooms = useRoomCandidates(agent, agent).filter(
    (roomId) => agent.rooms[roomId] && !mx.getRoom(roomId)?.hasEncryptionStateEvent()
  );
  const members = useRoomPeople(draft.room_id, agent.matrix_user_id);
  const standup = draft.does === 'standup';
  const [hour, minute] = readTime(draft.time);

  const set = (change: Partial<NewSchedule>) => onChange({ ...draft, ...change });
  const pick = (change: Partial<NewSchedule>) => {
    set(change);
    setPicker(undefined);
  };
  const close = () => setPicker(undefined);
  // Other people are in another room.
  const roomChange = (roomId: string) => ({
    room_id: roomId,
    people: roomId === draft.room_id ? draft.people : [],
  });

  const text = {
    label: t(standup ? 'Schedules.question' : 'Webhooks.instructions'),
    value: standup ? draft.question : draft.instructions,
    onChange: (value: string) => set(standup ? { question: value } : { instructions: value }),
    helper: t(standup ? 'Schedules.question_helper' : 'Schedules.instructions_helper', {
      provider: PROVIDER_NAMES[agent.provider],
    }),
    placeholder: t(standup ? 'Schedules.question_example' : 'Schedules.instructions_example'),
    maxLength: standup ? SCHEDULE_LIMITS.question : SCHEDULE_LIMITS.instructions,
  };
  const nameExample = t(standup ? 'Schedules.standup_name' : 'Schedules.name_example');
  const roomOptions = rooms.map((roomId) => ({ value: roomId, label: label(roomId) }));
  const minuteOptions = ANSWER_MINUTES.map((minutes) => ({
    value: String(minutes),
    label: formatDuration(minutes, i18n.language),
  }));
  const time = (
    <TimeOfDay
      hour={hour}
      minute={minute}
      onChange={(nextHour, nextMinute) => set({ time: writeTime(nextHour, nextMinute) })}
    />
  );
  const people = (
    <People
      members={members}
      chosen={draft.people}
      onChange={(chosen) => set({ people: chosen })}
    />
  );

  if (phone) {
    const names = draft.people.map(
      (userId) => members.find((member) => member.userId === userId)?.name ?? userId
    );
    return (
      <>
        <ValueRow
          title={t('Webhooks.does.label')}
          value={t(DOES[draft.does].label)}
          onClick={() => setPicker('does')}
        />
        <TextField
          label={t('Webhooks.name')}
          value={draft.name}
          onChange={(name) => set({ name })}
          placeholder={nameExample}
          maxLength={SCHEDULE_LIMITS.name}
        />
        <MultilineField {...text} />
        {rooms.length > 0 ? (
          <ValueRow
            title={t('Webhooks.room')}
            value={draft.room_id ? label(draft.room_id) : t('Webhooks.room_choose')}
            onClick={() => setPicker('room')}
          />
        ) : (
          <p className={sheetText}>{t('Webhooks.no_rooms_start')}</p>
        )}
        {standup && draft.room_id && (
          <ValueRow
            title={t('Schedules.people')}
            value={names.join(', ') || t('Schedules.everyone')}
            onClick={() => setPicker('people')}
          />
        )}
        {standup && (
          <ValueRow
            title={t('Schedules.answer_time')}
            value={formatDuration(draft.answer_minutes, i18n.language)}
            onClick={() => setPicker('minutes')}
          />
        )}
        <div className={css.inset}>
          <span className={css.fieldLabel}>{t('Schedules.days')}</span>
          <Days days={draft.days} onChange={(days) => set({ days })} />
        </div>
        <div className={css.inset}>{time}</div>
        <ValueRow
          title={t('Schedules.time_zone')}
          value={formatZone(draft.time_zone)}
          onClick={() => setPicker('zone')}
        />

        <PickerSheet<ScheduleDoes>
          open={picker === 'does'}
          title={t('Webhooks.does.label')}
          options={DOES_ORDER.map((does) => ({
            value: does,
            label: t(DOES[does].label),
            description: t(DOES[does].text),
          }))}
          selected={draft.does}
          onSelect={(does) => pick({ does })}
          onClose={close}
        />
        <PickerSheet
          open={picker === 'room'}
          title={t('Webhooks.room')}
          options={roomOptions}
          selected={draft.room_id}
          onSelect={(roomId) => pick(roomChange(roomId))}
          onClose={close}
        />
        <PickerSheet
          open={picker === 'minutes'}
          title={t('Schedules.answer_time')}
          options={minuteOptions}
          selected={String(draft.answer_minutes)}
          onSelect={(minutes) => pick({ answer_minutes: Number(minutes) })}
          onClose={close}
        />
        <ZoneSheet
          open={picker === 'zone'}
          zones={zones}
          selected={draft.time_zone}
          onSelect={(zone) => pick({ time_zone: zone })}
          onClose={close}
        />
        <BottomSheet open={picker === 'people'} onClose={close} title={t('Schedules.people')}>
          {people}
          <div className={sheetActions}>
            <button type="button" className={sheetActionButton} onClick={close}>
              {t('Phone.common.done')}
            </button>
          </div>
        </BottomSheet>
      </>
    );
  }

  return (
    <>
      <Box className={noteCss.wideSelect} direction="Column" gap="100">
        <Text size="L400">{t('Webhooks.does.label')}</Text>
        <SettingsSelect<ScheduleDoes>
          label={t('Webhooks.does.label')}
          value={draft.does}
          options={DOES_ORDER.map((does) => ({ value: does, label: t(DOES[does].label) }))}
          onChange={(does) => set({ does })}
        />
        <span className={noteCss.quiet}>{t(DOES[draft.does].text)}</span>
      </Box>
      <Box direction="Column" gap="100">
        <Text as="label" htmlFor={`${id}-name`} size="L400">
          {t('Webhooks.name')}
        </Text>
        <Input
          id={`${id}-name`}
          variant="Background"
          outlined
          radii="300"
          value={draft.name}
          placeholder={nameExample}
          maxLength={SCHEDULE_LIMITS.name}
          onChange={(event) => set({ name: event.currentTarget.value })}
        />
      </Box>
      <Box direction="Column" gap="100">
        <Text as="label" htmlFor={`${id}-text`} size="L400">
          {text.label}
        </Text>
        <TextArea
          id={`${id}-text`}
          variant="Background"
          outlined
          rows={3}
          value={text.value}
          placeholder={text.placeholder}
          maxLength={text.maxLength}
          aria-describedby={`${id}-text-note`}
          onChange={(event) => text.onChange(event.currentTarget.value)}
        />
        <span id={`${id}-text-note`} className={noteCss.quiet}>
          {text.helper}
        </span>
      </Box>
      <Box className={noteCss.wideSelect} direction="Column" gap="100">
        <Text size="L400">{t('Webhooks.room')}</Text>
        {rooms.length > 0 ? (
          <SettingsSelect
            label={t('Webhooks.room')}
            value={draft.room_id || t('Webhooks.room_choose')}
            options={roomOptions}
            onChange={(roomId) => set(roomChange(roomId))}
          />
        ) : (
          <p className={noteCss.text}>{t('Webhooks.no_rooms_start')}</p>
        )}
      </Box>
      {standup && draft.room_id && (
        <Box direction="Column" gap="100">
          <Text size="L400">{t('Schedules.people')}</Text>
          <div className={css.people}>{people}</div>
        </Box>
      )}
      {standup && (
        <Box className={noteCss.wideSelect} direction="Column" gap="100">
          <Text size="L400">{t('Schedules.answer_time')}</Text>
          <SettingsSelect
            label={t('Schedules.answer_time')}
            value={String(draft.answer_minutes)}
            options={minuteOptions}
            onChange={(minutes) => set({ answer_minutes: Number(minutes) })}
          />
        </Box>
      )}
      <Box direction="Column" gap="100">
        <Text size="L400">{t('Schedules.days')}</Text>
        <Days days={draft.days} onChange={(days) => set({ days })} />
      </Box>
      {time}
      <Box direction="Column" gap="100">
        <Text as="label" htmlFor={`${id}-zone`} size="L400">
          {t('Schedules.time_zone')}
        </Text>
        <div className={css.zone}>
          <select
            id={`${id}-zone`}
            className={css.zoneSelect}
            value={draft.time_zone}
            onChange={(event) => set({ time_zone: event.currentTarget.value })}
          >
            {zones.map((zone) => (
              <option key={zone} value={zone}>
                {formatZone(zone)}
              </option>
            ))}
          </select>
          <Icon className={css.zoneMark} size="100" src={Icons.ChevronBottom} />
        </div>
      </Box>
    </>
  );
}
