import React, { ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon, Text, Tooltip, TooltipProvider } from 'folds';
import type { IconSrc } from 'folds';
import classNames from 'classnames';
import { Icons } from '../../icons';
import { getMemberDisplayName } from '../../utils/room';
import { getMxIdLocalPart } from '../../utils/matrix';
import { FadeIn, IconNudge } from '../../styles/Motion.css';
import { useVoicePlayback } from './playback';
import type { VoiceMessageControls } from './useVoiceMessage';
import type { VoiceController } from './voiceController';
import { COUNTDOWN_MS, MAX_RECORDING_MS, Recording, VoiceProblem, VoiceState } from './voiceState';
import { PlayButton, PlayTime, Scrubber } from './VoicePlayer';
import { formatDuration, LEVEL_SLOT_MS } from './waveform';
import * as css from './voice.css';

type BarButtonProps = {
  label: string;
  icon: IconSrc;
  onClick: () => void;
  phone: boolean;
  main?: boolean;
};

function BarButton({ label, icon, onClick, phone, main }: BarButtonProps) {
  const className = classNames(css.BarButton, main && css.BarButtonMain, main && IconNudge);
  const glyph = <Icon src={icon} size={phone ? '400' : '200'} />;
  if (phone) {
    return (
      <button
        type="button"
        className={className}
        aria-label={label}
        onClick={onClick}
        data-voice-main={main ? '' : undefined}
      >
        {glyph}
      </button>
    );
  }
  return (
    <TooltipProvider
      position="Top"
      offset={4}
      tooltip={
        <Tooltip>
          <Text size="T200">{label}</Text>
        </Tooltip>
      }
    >
      {(ref) => (
        <button
          ref={ref}
          type="button"
          className={className}
          aria-label={label}
          onClick={onClick}
          data-voice-main={main ? '' : undefined}
        >
          {glyph}
        </button>
      )}
    </TooltipProvider>
  );
}

/** Re-renders while recording: the clock and the bars read the recorder directly. */
const useTicker = (everyMs: number) => {
  const [, tick] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => tick((n) => n + 1), everyMs);
    return () => window.clearInterval(timer);
  }, [everyMs]);
};

function Clock({ controller }: { controller: VoiceController }) {
  const { t } = useTranslation();
  useTicker(200);
  const elapsed = controller.elapsedMs();
  const left = MAX_RECORDING_MS - elapsed;
  return (
    <span className={css.Clock} role="timer">
      <span className={css.RecordingDot} aria-hidden />
      <span className={css.Time}>
        {left <= COUNTDOWN_MS
          ? t('Voice.time_left', { time: formatDuration(left) })
          : formatDuration(elapsed)}
      </span>
    </span>
  );
}

const LEVEL_WIDTH = 5;

/** The last seconds of the signal, newest at the end: one bar per measured level. */
function LiveLevels({ controller }: { controller: VoiceController }) {
  useTicker(LEVEL_SLOT_MS);
  const ref = useRef<HTMLDivElement>(null);
  const count = Math.ceil((ref.current?.clientWidth ?? 0) / LEVEL_WIDTH);
  const { levels } = controller;
  const first = Math.max(0, levels.length - count);
  return (
    <div ref={ref} className={css.Levels} aria-hidden data-voice-levels>
      {levels.slice(first).map((level, index) => (
        <span
          // Keyed by time, so the bars move along instead of changing height.
          // eslint-disable-next-line react/no-array-index-key
          key={first + index}
          className={css.LiveBar}
          style={{ height: `${10 + level * 90}%` }}
        />
      ))}
    </div>
  );
}

const REVIEW_BARS = { desktop: 100, phone: 32 };

/** Listen back before sending. */
function Review({ recording, phone }: { recording: Recording; phone: boolean }) {
  const load = useCallback(async () => recording.blob, [recording]);
  const playback = useVoicePlayback(load, recording.durationMs);
  return (
    <div className={css.Review}>
      <PlayButton playback={playback} />
      <Scrubber
        playback={playback}
        waveform={recording.waveform}
        bars={phone ? REVIEW_BARS.phone : REVIEW_BARS.desktop}
      />
      <PlayTime playback={playback} />
    </div>
  );
}

function Sending({ state }: { state: Extract<VoiceState, { phase: 'sending' }> }) {
  const { t } = useTranslation();
  const percent = Math.round(state.progress * 100);
  return (
    <div className={css.Sending}>
      <span className={css.SendingText}>{t('Voice.sending')}</span>
      <div
        className={css.Progress}
        role="progressbar"
        aria-label={t('Voice.sending')}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
      >
        <span className={css.ProgressFill} style={{ transform: `scaleX(${state.progress})` }} />
      </div>
    </div>
  );
}

const useProblemText = (): Record<VoiceProblem, string> => {
  const { t } = useTranslation();
  return {
    denied: t('Voice.problem.denied'),
    'no-microphone': t('Voice.problem.no_microphone'),
    busy: t('Voice.problem.busy'),
    unsupported: t('Voice.problem.unsupported'),
    broken: t('Voice.problem.broken'),
  };
};

/** Says each step to screen readers; the buttons and the clock do not. */
function Announcer({ state }: { state: VoiceState }) {
  const { t } = useTranslation();
  const [text, setText] = useState('');
  const before = useRef(state);
  useEffect(() => {
    const last = before.current;
    before.current = state;
    const { phase } = state;
    if (last.phase === phase) {
      const locked = 'held' in last && last.held && 'held' in state && !state.held;
      if (locked) setText(t('Voice.said.locked'));
      return;
    }
    if (phase === 'recording') setText(t('Voice.said.recording'));
    else if (phase === 'review') setText(t('Voice.said.paused'));
    else if (phase === 'sending') setText(t('Voice.sending'));
    else if (phase === 'idle' && last.phase === 'sending') setText(t('Voice.said.sent'));
    else if (phase === 'idle' && last.phase !== 'problem') setText(t('Voice.said.discarded'));
    else setText('');
  }, [state, t]);
  return (
    <span role="status" className={css.Announcer}>
      {text}
    </span>
  );
}

/** The browser or the system may be asking for the permission. */
function Waiting() {
  const { t } = useTranslation();
  return <span className={classNames(css.Waiting, FadeIn)}>{t('Voice.waiting')}</span>;
}

/** Held by a finger: the ways out are gestures, so the bar only names them. */
function HeldBar({ controller, opening }: { controller: VoiceController; opening: boolean }) {
  const { t } = useTranslation();
  return (
    <>
      <span className={css.LockHint} aria-hidden>
        <Icon src={Icons.Lock} size="100" />
        <Icon src={Icons.ChevronTop} size="50" />
      </span>
      <div className={css.Row}>
        {opening ? <Waiting /> : <Clock controller={controller} />}
        <span className={css.SlideHint}>
          <Icon src={Icons.ChevronLeft} size="100" />
          {t('Voice.slide_to_cancel')}
        </span>
      </div>
    </>
  );
}

function BarContent({ voice }: { voice: VoiceMessageControls }) {
  const { t } = useTranslation();
  const problems = useProblemText();
  const { state, controller, phone, start, send, discard } = voice;

  const cancel = (
    <BarButton label={t('Voice.discard')} icon={Icons.Delete} onClick={discard} phone={phone} />
  );
  const sendButton = (
    <BarButton label={t('Voice.send')} icon={Icons.Send} onClick={send} phone={phone} main />
  );

  if (state.phase === 'problem') {
    return (
      <div className={css.Row}>
        <Icon className={css.ProblemIcon} src={Icons.MicMute} size="200" />
        <p className={css.Problem} role="alert">
          {problems[state.problem]}
        </p>
        {state.problem !== 'unsupported' && (
          <button
            type="button"
            className={css.TextButton}
            onClick={() => start(false)}
            data-voice-main
          >
            {t('Voice.try_again')}
          </button>
        )}
        <BarButton label={t('Voice.close')} icon={Icons.Cross} onClick={discard} phone={phone} />
      </div>
    );
  }
  if (state.phase === 'opening') {
    return (
      <div className={css.Row}>
        {cancel}
        <Waiting />
      </div>
    );
  }
  if (state.phase === 'recording') {
    return (
      <div className={css.Row}>
        {cancel}
        <Clock controller={controller} />
        <LiveLevels controller={controller} />
        <BarButton
          label={t('Voice.pause')}
          icon={Icons.Pause}
          onClick={controller.pause}
          phone={phone}
        />
        {sendButton}
      </div>
    );
  }
  if (state.phase === 'review') {
    return (
      <div className={css.Row}>
        {cancel}
        <Review recording={state.recording} phone={phone} />
        {state.canResume && (
          <BarButton
            label={t('Voice.resume')}
            icon={Icons.Mic}
            onClick={controller.resume}
            phone={phone}
          />
        )}
        {sendButton}
      </div>
    );
  }
  if (state.phase === 'sending') {
    return (
      <div className={css.Row}>
        <BarButton
          label={t('Voice.stop_sending')}
          icon={Icons.Cross}
          onClick={controller.cancelSending}
          phone={phone}
        />
        <Sending state={state} />
      </div>
    );
  }
  if (state.phase === 'failed') {
    return (
      <div className={css.Row}>
        {cancel}
        <Review recording={state.recording} phone={phone} />
        <BarButton
          label={t('Voice.try_again')}
          icon={Icons.Refresh}
          onClick={send}
          phone={phone}
          main
        />
      </div>
    );
  }
  return null;
}

/** What the person should know above the controls: the reply, or why the recording stopped. */
function Caption({ voice }: { voice: VoiceMessageControls }): JSX.Element | null {
  const { t } = useTranslation();
  const { state, room, replyTo } = voice;
  let text: ReactNode;
  if (state.phase === 'failed') {
    text = t(state.tooLarge ? 'Voice.too_large' : 'Voice.send_failed');
    return (
      <p className={classNames(css.Caption, css.CaptionFailed)} role="alert">
        {text}
      </p>
    );
  }
  if (state.phase === 'problem') return null;
  if (state.phase === 'review' && state.cause) {
    text = t(state.cause === 'limit' ? 'Voice.stopped_limit' : 'Voice.stopped_interrupted');
  } else if (replyTo) {
    const name = getMemberDisplayName(room, replyTo) ?? getMxIdLocalPart(replyTo) ?? replyTo;
    text = t('Voice.replying_to', { name });
  }
  return text ? <p className={css.Caption}>{text}</p> : null;
}

/**
 * Covers the composer (its closest positioned parent) while a voice message is recorded,
 * reviewed or sent. The composer stays mounted underneath, out of reach.
 */
export function VoiceBar({ voice }: { voice: VoiceMessageControls }) {
  const { state, controller, phone, discard } = voice;
  const ref = useRef<HTMLDivElement>(null);
  const active = state.phase !== 'idle';
  const held = (state.phase === 'opening' || state.phase === 'recording') && state.held;
  const covering = active && !held;

  // The composer below takes neither focus nor keys. While a finger holds the button nothing
  // changes, or the phone's keyboard would close and move the button away.
  useEffect(() => {
    const bar = ref.current;
    if (!covering || !bar?.parentElement) return undefined;
    const covered = Array.from(bar.parentElement.children).filter(
      (element) =>
        element !== bar && !element.hasAttribute('inert') && !element.matches('[role=status]')
    );
    const host = bar.parentElement;
    covered.forEach((element) => element.setAttribute('inert', ''));
    return () => {
      const hadFocus =
        bar.contains(document.activeElement) || document.activeElement === document.body;
      covered.forEach((element) => element.removeAttribute('inert'));
      if (hadFocus)
        host.querySelector<HTMLElement>('[data-voice-mic]')?.focus({ preventScroll: true });
    };
  }, [covering]);

  // Each step puts focus on its main action, unless the person is on a control that stayed.
  useEffect(() => {
    const bar = ref.current;
    if (!covering || !bar) return;
    const focused = document.activeElement;
    if (focused !== bar && bar.contains(focused)) return;
    (bar.querySelector<HTMLElement>('[data-voice-main]') ?? bar).focus({ preventScroll: true });
  }, [covering, state.phase]);

  useEffect(() => {
    if (!covering) return undefined;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      const focused = document.activeElement;
      if (focused !== document.body && !ref.current?.contains(focused)) return;
      event.preventDefault();
      event.stopPropagation();
      if (controller.getState().phase === 'sending') controller.cancelSending();
      else discard();
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [covering, controller, discard]);

  return (
    <>
      <Announcer state={state} />
      {active && (
        <div
          ref={ref}
          tabIndex={-1}
          className={classNames(css.VoiceBar, phone ? css.BarPhone : css.BarDesktop, FadeIn)}
          data-voice-bar={state.phase}
          data-held={held ? '' : undefined}
        >
          <Caption voice={voice} />
          {held ? (
            <HeldBar controller={controller} opening={state.phase === 'opening'} />
          ) : (
            <BarContent voice={voice} />
          )}
        </div>
      )}
    </>
  );
}
