import React, { CSSProperties, ReactNode, useEffect, useRef } from 'react';
import classNames from 'classnames';
import { Icon, Spinner } from 'folds';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../icons';
import { useMatrixClient } from '../../hooks/useMatrixClient';
import { RoomIcon } from '../../components/room-avatar';
import { getMxIdServer } from '../../utils/matrix';
import { LeftOutReason, Place } from './plan';
import { FailureReason, StepState } from './run';
import { Offboarding } from './useOffboarding';
import { usePlaceText } from './usePlaceText';
import * as css from './offboarding.css';

const LEFT_OUT: Record<LeftOutReason, string> = {
  no_permission: 'Offboarding.left.no_permission',
  outranked: 'Offboarding.left.outranked',
  not_member: 'Offboarding.left.not_member',
  unchecked: 'Offboarding.left.unchecked',
  direct: 'Offboarding.left.direct',
};

const FAILED: Record<FailureReason, string> = {
  forbidden: 'Offboarding.failed.forbidden',
  busy: 'Offboarding.failed.busy',
  network: 'Offboarding.failed.network',
  no_answer: 'Offboarding.failed.no_answer',
  other: 'Offboarding.failed.other',
};

const MAX_INDENT = 3;
const indent = (depth: number) => ({ '--indent': Math.min(depth, MAX_INDENT) } as CSSProperties);

function PlaceGlyph({ place }: { place: Place }) {
  const room = useMatrixClient().getRoom(place.id);
  return (
    <span className={css.glyph}>
      <RoomIcon size="200" joinRule={room?.getJoinRule()} roomType={room?.getType()} />
    </span>
  );
}

function StepMark({ state }: { state: StepState['state'] }) {
  return (
    <span
      className={classNames(
        css.mark,
        state === 'done' && css.succeeded,
        state === 'failed' && css.failed
      )}
      aria-hidden
    >
      {state === 'working' && <Spinner size="100" variant="Secondary" />}
      {state === 'done' && <Icon size="100" src={Icons.Check} />}
      {state === 'failed' && <Icon size="100" src={Icons.Warning} />}
    </span>
  );
}

function Choice({ o, name }: { o: Offboarding; name: string }) {
  const { t } = useTranslation();
  const { detail } = usePlaceText(o);
  const all = o.chosen.length === o.targets.length;
  return (
    <section className={css.section}>
      <div className={css.sectionHead}>
        <h3 className={css.heading}>{t('Offboarding.where', { name })}</h3>
        <button type="button" className={css.textButton} onClick={() => o.selectAll(!all)}>
          {all ? t('Offboarding.clear') : t('Offboarding.select_all')}
        </button>
      </div>
      <ul className={css.list}>
        {o.targets.map((place) => {
          const note = detail(place);
          return (
            <li key={place.id}>
              <button
                type="button"
                role="checkbox"
                aria-checked={o.selected.has(place.id)}
                className={css.row}
                style={indent(place.depth)}
                onClick={() => o.toggle(place.id)}
              >
                <span className={css.box}>
                  <Icon size="50" src={Icons.Check} filled />
                </span>
                <PlaceGlyph place={place} />
                <span className={css.rowText}>
                  <span className={css.rowName}>{place.name}</span>
                  {note && <span className={css.note}>{note}</span>}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <span className={css.count} aria-live="polite">
        {t('Offboarding.selected', { count: o.chosen.length, total: o.targets.length })}
      </span>
    </section>
  );
}

/** Places the person may stay in, by reason. */
function LeftOutPlaces({ o, name }: { o: Offboarding; name: string }) {
  const { t } = useTranslation();
  const { names } = usePlaceText(o);
  if (o.left.length === 0) return null;
  const reasons = (Object.keys(LEFT_OUT) as LeftOutReason[])
    .map((why) => ({ why, places: o.left.filter((entry) => entry.why === why) }))
    .filter(({ places }) => places.length > 0);
  return (
    <section className={css.section} data-left-out>
      <div className={css.sectionHead}>
        <h3 className={css.heading}>{t('Offboarding.left.title')}</h3>
        {o.phase === 'review' && reasons.some(({ why }) => why === 'unchecked') && (
          <button type="button" className={css.textButton} onClick={o.checkAgain}>
            {t('Offboarding.check_again')}
          </button>
        )}
      </div>
      {reasons.map(({ why, places }) => (
        <div key={why}>
          <div>{names(places.map(({ place }) => place))}</div>
          <p className={css.note}>{t(LEFT_OUT[why], { name })}</p>
        </div>
      ))}
    </section>
  );
}

/** What the removal does not undo, and whether the person can come back. */
function Expectations({ o, userId, name }: { o: Offboarding; userId: string; name: string }) {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const { names } = usePlaceText(o);
  const after = o.phase === 'result';
  const removed = after ? o.done : o.chosen;
  if (removed.length === 0) return null;

  const place = (ids: string[]) => names(o.places.filter(({ id }) => ids.includes(id)));
  const { sure, maybe } = o.back;
  const banned = new Set(o.steps.filter(({ action }) => action === 'ban').map(({ id }) => id));
  const open = removed.filter(({ id }) => !banned.has(id));
  const server = getMxIdServer(userId);
  const chosen = new Set(o.chosen.map(({ id }) => id));
  const spaceFirst = o.chosen.some(
    ({ door }) =>
      door.rule === 'members' &&
      door.of.some((id) => chosen.has(id) && o.places.find((p) => p.id === id)?.space)
  );

  return (
    <section className={css.section} data-expectations>
      <h3 className={css.heading}>{t('Offboarding.after.title')}</h3>
      <ul className={css.facts}>
        {open.length < removed.length && (
          <li>
            {open.length === 0
              ? t('Offboarding.after.blocked')
              : t('Offboarding.after.blocked_except', { places: names(open) })}
          </li>
        )}
        {sure.length > 0 && <li>{t('Offboarding.after.can_rejoin', { places: place(sure) })}</li>}
        {maybe.length > 0 && <li>{t('Offboarding.after.may_rejoin', { places: place(maybe) })}</li>}
        {open.length === removed.length && sure.length + maybe.length === 0 && (
          <li>{t('Offboarding.after.invite_only')}</li>
        )}
        <li>{t('Offboarding.after.read', { name })}</li>
        <li>
          {server && server !== mx.getDomain()
            ? t('Offboarding.after.their_server', { server })
            : t('Offboarding.after.servers')}
        </li>
        <li>{t('Offboarding.after.direct')}</li>
        {!after && spaceFirst && <li>{t('Offboarding.after.order')}</li>}
      </ul>
    </section>
  );
}

/** Each chosen place with its state; in the result, the ones still open come first. */
function Steps({ o }: { o: Offboarding }) {
  const { t } = useTranslation();
  const rows = o.steps
    .map((step) => ({
      ...step,
      place: o.chosen.find(({ id }) => id === step.id) as Place,
      state: o.states.get(step.id) ?? ({ state: 'waiting' } as const),
    }))
    .sort((a, b) =>
      o.phase === 'result' ? Number(a.state.state === 'done') - Number(b.state.state === 'done') : 0
    );
  const label = (state: StepState, banned: boolean): string => {
    if (state.state === 'failed') return t(FAILED[state.reason]);
    if (state.state === 'done') {
      return banned ? t('Offboarding.state.blocked') : t('Offboarding.state.removed');
    }
    if (state.state === 'working') return t('Offboarding.state.working');
    return o.phase === 'result' ? t('Offboarding.state.not_done') : t('Offboarding.state.waiting');
  };
  return (
    <ul className={css.list}>
      {rows.map(({ id, action, place, state }) => (
        <li key={id} className={css.row} data-step={state.state}>
          <StepMark state={state.state} />
          <PlaceGlyph place={place} />
          <span className={css.rowText}>
            <span className={css.rowName}>{place.name}</span>
            <span className={classNames(css.note, state.state === 'failed' && css.failed)}>
              {label(state, action === 'ban')}
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}

function Status({ o, name }: { o: Offboarding; name: string }) {
  const { t } = useTranslation();
  const { counted } = usePlaceText(o);
  const ref = useRef<HTMLParagraphElement>(null);
  // The button that was pressed is gone; reading goes on from here.
  useEffect(() => ref.current?.focus({ preventScroll: true }), [o.phase]);

  const total = o.steps.length;
  const done = o.done.length;
  const failed = o.steps.some(({ id }) => o.states.get(id)?.state === 'failed');
  let text: string;
  if (o.phase === 'result') {
    if (done === total) text = t('Offboarding.result.all', { name, places: counted(o.done) });
    else if (failed) text = t('Offboarding.result.some', { name, done, total });
    else text = t('Offboarding.result.stopped', { name, done, total });
  } else if (o.stopping) text = t('Offboarding.running.stopping');
  else if (o.waitingMs !== undefined) {
    text = t('Offboarding.running.waiting', { seconds: Math.ceil(o.waitingMs / 1000) });
  } else text = t('Offboarding.running.progress', { name, done, total });

  return (
    <>
      <p ref={ref} className={css.status} role="status" tabIndex={-1}>
        {text}
      </p>
      {o.phase === 'running' && (
        <div
          className={css.track}
          role="progressbar"
          aria-label={t('Offboarding.title', { name })}
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={done}
        >
          <div className={css.bar} style={{ transform: `scaleX(${done / total})` }} />
        </div>
      )}
    </>
  );
}

type OffboardBodyProps = {
  o: Offboarding;
  userId: string;
  name: string;
  spaceName: string;
  layout: 'desktop' | 'phone';
  /** The block switch and the reason field, in the platform's own controls. */
  controls: ReactNode;
};

/** The removal's contents, the same on desktop and phone; each adds its frame and actions. */
export function OffboardBody({ o, userId, name, spaceName, layout, controls }: OffboardBodyProps) {
  const { t } = useTranslation();
  let content: ReactNode;
  if (o.phase === 'loading') {
    content = (
      <div className={css.loading} role="status">
        <Spinner size="200" variant="Secondary" />
        {t('Offboarding.loading', { name })}
      </div>
    );
  } else if (o.phase === 'review') {
    content = (
      <>
        {o.targets.length > 0 ? (
          <Choice o={o} name={name} />
        ) : (
          <section className={css.section}>
            {t('Offboarding.none', { name, space: spaceName })}
          </section>
        )}
        <LeftOutPlaces o={o} name={name} />
        {o.targets.length > 0 && <section className={css.section}>{controls}</section>}
        <Expectations o={o} userId={userId} name={name} />
      </>
    );
  } else {
    content = (
      <>
        <section className={css.section}>
          <Status o={o} name={name} />
          <Steps o={o} />
        </section>
        {o.phase === 'result' && (
          <>
            <LeftOutPlaces o={o} name={name} />
            <Expectations o={o} userId={userId} name={name} />
          </>
        )}
      </>
    );
  }
  return (
    <div className={css.body[layout]} data-offboarding={o.phase}>
      {content}
    </div>
  );
}
