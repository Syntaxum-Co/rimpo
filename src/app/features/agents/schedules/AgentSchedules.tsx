import React, { useState } from 'react';
import { Box, Button, Icon, IconButton, Text } from 'folds';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../../icons';
import { toSupportedLanguage } from '../../../languages';
import type { AgentManagerConfig } from '../../../hooks/useClientConfig';
import { useMatrixClient } from '../../../hooks/useMatrixClient';
import { useSetting } from '../../../state/hooks/settings';
import { settingsAtom } from '../../../state/settings';
import { formatWhen } from '../../../components/date-time-choice';
import { SequenceCard } from '../../../components/sequence-card';
import { SettingTile } from '../../../components/setting-tile';
import {
  BottomSheet,
  ConfirmSheet,
  ListRow,
  Section,
  ValueRow,
} from '../../../pages/client/phone/chrome';
import { sheetActionButton } from '../../../pages/client/phone/chrome/chrome.css';
import * as formCss from '../../../pages/client/phone/chrome/forms.css';
import { useRoomLabel } from '../../../pages/client/phone/hooks/useRoomLabel';
import { sheetIcon } from '../../../pages/client/phone/conversations/conversations.css';
import { SequenceCardStyle } from '../../settings/styles.css';
import type { ManagedAgent } from '../agentManagerApi';
import { ConfirmDialog } from '../ConfirmDialog';
import { DetailsDialog } from '../DetailsDialog';
import * as noteCss from '../webhooks/Webhooks.css';
import {
  asSent,
  DOES,
  isComplete,
  NewSchedule,
  Schedule,
  scheduleFailure,
  scheduleProblem,
  scheduleState,
} from './scheduleData';
import { formatDays, formatDuration, formatTime, formatZone, ownTimeZone } from './scheduleTimes';
import { ScheduleFields } from './ScheduleFields';
import { useSchedules } from './useSchedules';
import * as css from './Schedules.css';

type SchedulesProps = {
  gateway: AgentManagerConfig;
  /** The saved agent: schedules belong to what the Gateway knows, not to a draft. */
  agent: ManagedAgent;
  phone?: boolean;
};

/** When this agent works without being asked: create a schedule, resume it, delete it. */
export function AgentSchedules({ gateway, agent, phone }: SchedulesProps) {
  const { t, i18n } = useTranslation();
  const mx = useMatrixClient();
  const label = useRoomLabel();
  const [hour24Clock] = useSetting(settingsAtom, 'hour24Clock');
  const { state, schedules, reload, create, resume, remove } = useSchedules(gateway, agent.id);
  const [open, setOpen] = useState<'create' | 'delete'>();
  // On the phone, the question before deleting opens over the sheet; on desktop it replaces it.
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [selected, setSelected] = useState<Schedule>();
  const [draft, setDraft] = useState<NewSchedule>();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string>();

  if (state === 'off' || state === 'loading') return null;

  // As it is now, or as it was while its sheet slides away.
  const current = schedules.find(({ id }) => id === selected?.id) ?? selected;

  const startNew = () => {
    setFailure(undefined);
    setDraft({
      name: '',
      room_id: '',
      agent_id: agent.id,
      does: 'run',
      days: ['mon', 'tue', 'wed', 'thu', 'fri'],
      time: '09:00',
      time_zone: ownTimeZone(),
      language: toSupportedLanguage(i18n.language),
      instructions: '',
      question: '',
      people: [],
      answer_minutes: 60,
    });
    setOpen('create');
  };
  const askDelete = () => {
    setFailure(undefined);
    if (!phone) setDetailsOpen(false);
    setOpen('delete');
  };
  const showDetails = (schedule: Schedule) => {
    setFailure(undefined);
    setSelected(schedule);
    setDetailsOpen(true);
  };
  const close = () => {
    if (!busy) setOpen(undefined);
  };
  const edit = (next: NewSchedule) => {
    setDraft(next);
    setFailure(undefined);
  };
  const run = async (request: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setFailure(undefined);
    try {
      await request();
    } catch (error) {
      setFailure(scheduleFailure(error));
    }
    setBusy(false);
  };

  const submitNew = () => {
    if (!draft) return;
    if (!isComplete(draft)) {
      setFailure('Webhooks.failure.incomplete');
      return;
    }
    run(async () => {
      await create(asSent(draft));
      setOpen(undefined);
    });
  };
  const submitResume = () => current && run(() => resume(current.id));
  const submitDelete = () =>
    current &&
    run(async () => {
      await remove(current.id);
      setOpen(undefined);
      setDetailsOpen(false);
    });

  const failureText = failure && t(failure);
  const working = t('Pages.agentEncryption.working');
  const daysAndTime = (schedule: Schedule) =>
    `${formatDays(schedule.days, i18n.language, t('Schedules.every_day'))}, ${formatTime(
      schedule.time,
      i18n.language,
      hour24Clock
    )}`;
  const failed = (schedule: Schedule) =>
    !['Schedules.last_skipped', undefined].includes(scheduleState(schedule));
  // One line on the phone, so only when it runs. Its sheet says the rest.
  const summary = (schedule: Schedule) => {
    const status = scheduleState(schedule);
    const when = daysAndTime(schedule);
    if (status) {
      return <span className={failed(schedule) ? formCss.critical : undefined}>{t(status)}</span>;
    }
    return phone ? when : `${when} · ${label(schedule.room_id)}`;
  };

  const personName = (schedule: Schedule, userId: string) =>
    mx.getRoom(schedule.room_id)?.getMember(userId)?.name ?? userId;
  const problem = current && scheduleProblem(current);
  const status = current && scheduleState(current);
  const when = (time: string) => formatWhen(Date.parse(time), i18n.language, hour24Clock);
  const details = current && (
    <>
      <div>
        <p className={noteCss.text}>
          {label(current.room_id)} · {t(DOES[current.does].label)}
        </p>
        <p className={noteCss.text}>
          {daysAndTime(current)} · {formatZone(current.time_zone)}
        </p>
        {!current.paused_at && (
          <p className={noteCss.quiet}>
            {t(current.time_zone === ownTimeZone() ? 'Schedules.next' : 'Schedules.next_own_time', {
              time: when(current.next_at),
            })}
          </p>
        )}
        {current.last_run_at && (
          <p className={noteCss.quiet}>
            {t('Schedules.last', { time: when(current.last_run_at) })}
          </p>
        )}
      </div>
      {status && problem && (
        <p className={failed(current) ? noteCss.problem : noteCss.text}>
          {t(status)}. {t(problem)}
        </p>
      )}
      <div>
        <span className={noteCss.quiet}>
          {t(current.does === 'standup' ? 'Schedules.question' : 'Webhooks.instructions')}
        </span>
        <p className={noteCss.text}>
          {current.does === 'standup' ? current.question : current.instructions}
        </p>
      </div>
      {current.does === 'standup' && (
        <div>
          <span className={noteCss.quiet}>{t('Schedules.people')}</span>
          <p className={noteCss.text}>
            {current.people.map((userId) => personName(current, userId)).join(', ') ||
              t('Schedules.everyone')}
            {' · '}
            {formatDuration(current.answer_minutes, i18n.language)}
          </p>
        </div>
      )}
      {failureText && !open && (
        <p role="alert" className={noteCss.problem}>
          {failureText}
        </p>
      )}
    </>
  );

  if (phone) {
    return (
      <Section title={t('Schedules.title')}>
        <p className={formCss.sectionNote}>{t('Schedules.text')}</p>
        {state === 'failed' ? (
          <ValueRow
            title={t('Phone.common.try_again')}
            value=""
            error={t('Schedules.load_failed')}
            onClick={reload}
          />
        ) : (
          <>
            {schedules.map((schedule) => (
              <ValueRow
                key={schedule.id}
                title={schedule.name}
                value={summary(schedule)}
                onClick={() => showDetails(schedule)}
              />
            ))}
            <ListRow
              height={56}
              leading={
                <span className={sheetIcon}>
                  <Icon src={Icons.Plus} size="200" />
                </span>
              }
              title={t('Schedules.new')}
              onClick={startNew}
            />
          </>
        )}

        <BottomSheet open={open === 'create'} onClose={close} title={t('Schedules.new')}>
          {draft && (
            <div className={formCss.sheetForm}>
              <ScheduleFields phone agent={agent} draft={draft} onChange={edit} />
              <div className={css.footer}>
                {failureText && (
                  <p role="alert" className={`${formCss.sheetText} ${formCss.critical}`}>
                    {failureText}
                  </p>
                )}
                <div className={formCss.sheetActions}>
                  <button type="button" className={sheetActionButton} onClick={close}>
                    {t('Phone.common.cancel')}
                  </button>
                  <button
                    type="button"
                    className={sheetActionButton}
                    aria-disabled={busy || undefined}
                    onClick={submitNew}
                  >
                    {busy ? working : t('Webhooks.create')}
                  </button>
                </div>
              </div>
            </div>
          )}
        </BottomSheet>

        <BottomSheet
          open={detailsOpen}
          onClose={() => setDetailsOpen(false)}
          title={current?.name ?? ''}
        >
          <div className={noteCss.phoneStack}>{details}</div>
          {current?.paused_at && (
            <ListRow
              height={56}
              leading={
                <span className={sheetIcon}>
                  <Icon src={Icons.Play} size="200" />
                </span>
              }
              title={busy ? working : t('Schedules.resume')}
              onClick={submitResume}
            />
          )}
          <ListRow
            height={56}
            critical
            leading={
              <span className={sheetIcon}>
                <Icon src={Icons.Delete} size="200" />
              </span>
            }
            title={t('Schedules.delete')}
            onClick={askDelete}
          />
        </BottomSheet>

        <ConfirmSheet
          open={open === 'delete'}
          title={t('Schedules.delete_title', { name: current?.name })}
          text={t('Schedules.delete_text')}
          error={failureText}
          action={t('Schedules.delete')}
          busyAction={working}
          critical
          busy={busy}
          onConfirm={submitDelete}
          onClose={close}
        />
      </Section>
    );
  }

  return (
    <Box direction="Column" gap="100">
      <Text size="L400">{t('Schedules.title')}</Text>
      <SequenceCard
        className={SequenceCardStyle}
        variant="SurfaceVariant"
        direction="Column"
        gap="400"
      >
        <SettingTile
          description={t(state === 'failed' ? 'Schedules.load_failed' : 'Schedules.text')}
          after={
            <Button
              type="button"
              size="300"
              radii="300"
              variant="Secondary"
              fill="Soft"
              onClick={state === 'failed' ? reload : startNew}
            >
              <Text size="B300">
                {t(state === 'failed' ? 'Phone.common.try_again' : 'Schedules.new')}
              </Text>
            </Button>
          }
        />
        {schedules.map((schedule) => (
          <SettingTile
            key={schedule.id}
            title={schedule.name}
            description={failed(schedule) ? undefined : summary(schedule)}
            after={
              <IconButton
                type="button"
                size="300"
                radii="300"
                variant="SurfaceVariant"
                aria-label={schedule.name}
                aria-haspopup="dialog"
                onClick={() => showDetails(schedule)}
              >
                <Icon size="200" src={Icons.ChevronRight} />
              </IconButton>
            }
          >
            {/* Not as the description, which is too pale for red. */}
            {failed(schedule) && <Text size="T200">{summary(schedule)}</Text>}
          </SettingTile>
        ))}
      </SequenceCard>

      {open === 'create' && draft && (
        <ConfirmDialog
          title={t('Schedules.new')}
          text={t('Schedules.text')}
          error={failureText}
          action={t('Webhooks.create')}
          busyAction={working}
          busy={busy}
          onConfirm={submitNew}
          onClose={() => setOpen(undefined)}
        >
          <ScheduleFields agent={agent} draft={draft} onChange={edit} />
        </ConfirmDialog>
      )}
      {open === 'delete' && current && (
        <ConfirmDialog
          title={t('Schedules.delete_title', { name: current.name })}
          text={t('Schedules.delete_text')}
          error={failureText}
          action={t('Schedules.delete')}
          busyAction={working}
          critical
          busy={busy}
          onConfirm={submitDelete}
          onClose={() => setOpen(undefined)}
        />
      )}
      {detailsOpen && current && (
        <DetailsDialog
          title={current.name}
          onClose={() => setDetailsOpen(false)}
          actions={
            <>
              <Button type="button" radii="300" variant="Critical" fill="Soft" onClick={askDelete}>
                <Text size="B400">{t('Schedules.delete')}</Text>
              </Button>
              {current.paused_at && (
                <Button type="button" radii="300" aria-disabled={busy} onClick={submitResume}>
                  <Text size="B400">{busy ? working : t('Schedules.resume')}</Text>
                </Button>
              )}
            </>
          }
        >
          {details}
        </DetailsDialog>
      )}
    </Box>
  );
}
