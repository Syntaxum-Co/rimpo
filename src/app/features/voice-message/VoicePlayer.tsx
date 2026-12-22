import React, { KeyboardEvent, PointerEvent, useCallback, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon, Spinner } from 'folds';
import classNames from 'classnames';
import { Icons } from '../../icons';
import { useMatrixClient } from '../../hooks/useMatrixClient';
import { useMediaAuthentication } from '../../hooks/useMediaAuthentication';
import {
  decryptFile,
  downloadEncryptedMedia,
  downloadMedia,
  mxcUrlToHttp,
} from '../../utils/matrix';
import { getBlobSafeMimeType, mimeTypeToExt } from '../../utils/mimeTypes';
import { saveFile } from '../../utils/saveFile';
import { IAudioContent } from '../../../types/matrix/common';
import { useVoicePlayback, VoicePlayback } from './playback';
import { voiceDetails } from './voiceContent';
import { barsFromWaveform, formatDuration, formatLength } from './waveform';
import * as css from './voice.css';

export function PlayButton({ playback }: { playback: VoicePlayback }) {
  const { t } = useTranslation();
  const { status, playing, toggle } = playback;
  return (
    <button
      type="button"
      className={css.PlayButton}
      aria-label={playing ? t('Voice.pause_playback') : t('Voice.play')}
      aria-busy={status === 'loading'}
      onClick={toggle}
    >
      {status === 'loading' ? (
        <Spinner variant="Primary" size="100" />
      ) : (
        <Icon src={playing ? Icons.Pause : Icons.Play} size="100" filled />
      )}
    </button>
  );
}

const NO_WAVEFORM = 0.12;

type ScrubberProps = { playback: VoicePlayback; waveform?: number[]; bars: number };

/** The waveform as a slider: drag or tap it, or use the arrow keys. */
export function Scrubber({ playback, waveform, bars }: ScrubberProps) {
  const { t } = useTranslation();
  const { positionMs, durationMs = 0, seek, toggle } = playback;
  const ref = useRef<HTMLDivElement>(null);
  const heights = useMemo(
    () => (waveform ? barsFromWaveform(waveform, bars) : new Array<number>(bars).fill(NO_WAVEFORM)),
    [waveform, bars]
  );
  const played = durationMs > 0 ? (positionMs / durationMs) * bars : 0;

  const seekTo = (event: PointerEvent) => {
    const box = ref.current?.getBoundingClientRect();
    if (box && box.width > 0) seek(((event.clientX - box.left) / box.width) * durationMs);
  };
  const handleKeyDown = (event: KeyboardEvent) => {
    const step = Math.min(5000, Math.max(1000, durationMs / 20));
    const moves: Record<string, () => void> = {
      ArrowRight: () => seek(positionMs + step),
      ArrowUp: () => seek(positionMs + step),
      ArrowLeft: () => seek(positionMs - step),
      ArrowDown: () => seek(positionMs - step),
      PageUp: () => seek(positionMs + durationMs / 4),
      PageDown: () => seek(positionMs - durationMs / 4),
      Home: () => seek(0),
      End: () => seek(durationMs),
      ' ': toggle,
      Enter: toggle,
    };
    const move = moves[event.key];
    if (!move || event.metaKey || event.ctrlKey || event.altKey) return;
    event.preventDefault();
    event.stopPropagation();
    move();
  };

  return (
    <div
      ref={ref}
      role="slider"
      tabIndex={0}
      className={css.Scrubber}
      aria-label={t('Voice.position')}
      aria-valuemin={0}
      aria-valuemax={Math.round(durationMs / 1000)}
      aria-valuenow={Math.round(positionMs / 1000)}
      aria-valuetext={t('Voice.position_of', {
        position: formatDuration(positionMs),
        length: formatLength(durationMs),
      })}
      onKeyDown={handleKeyDown}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        seekTo(event);
      }}
      onPointerMove={(event) => {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) seekTo(event);
      }}
    >
      {heights.map((height, index) => (
        <span
          // eslint-disable-next-line react/no-array-index-key
          key={index}
          className={css.Bar}
          data-played={index < played ? '' : undefined}
          style={{ height: `${Math.max(NO_WAVEFORM, height) * 100}%` }}
        />
      ))}
    </div>
  );
}

/** The length, or the position once it has started. */
export function PlayTime({ playback }: { playback: VoicePlayback }) {
  const { positionMs, durationMs, playing } = playback;
  const started = playing || positionMs > 0;
  let time = '–:––';
  if (started) time = formatDuration(positionMs);
  else if (durationMs !== undefined) time = formatLength(durationMs);
  return <span className={css.Time}>{time}</span>;
}

const MESSAGE_BARS = 40;

type VoiceMessageProps = { content: IAudioContent };

/** A voice message in the timeline, from any client. */
export function VoiceMessage({ content }: VoiceMessageProps) {
  const { t, i18n } = useTranslation();
  const mx = useMatrixClient();
  const useAuthentication = useMediaAuthentication();
  const { file: encInfo, info } = content;
  const mxc = encInfo?.url ?? content.url;
  const safeType = getBlobSafeMimeType(info?.mimetype ?? 'audio/ogg');
  const mimeType = safeType.startsWith('audio') ? safeType : 'audio/ogg';
  const { durationMs, waveform } = useMemo(() => voiceDetails(content), [content]);

  // By value: the content is a new object on every render of an edited or re-sent event.
  const encKey = encInfo && JSON.stringify(encInfo);
  const load = useCallback(async () => {
    const url = typeof mxc === 'string' && mxcUrlToHttp(mx, mxc, useAuthentication);
    if (!url) throw new Error('Invalid media URL');
    if (encKey) {
      return downloadEncryptedMedia(url, (data) => decryptFile(data, mimeType, JSON.parse(encKey)));
    }
    return new Blob([await downloadMedia(url)], { type: mimeType });
  }, [mx, mxc, useAuthentication, encKey, mimeType]);

  const playback = useVoicePlayback(load, durationMs);
  const { status, speed, changeSpeed } = playback;
  const length = durationMs ? formatLength(durationMs) : '';

  const download = () =>
    load()
      .then((blob) => saveFile(blob, `voice-message.${mimeTypeToExt(mimeType)}`))
      .catch(() => undefined);

  return (
    <div
      role="group"
      className={css.Message}
      aria-label={length ? t('Voice.message_length', { length }) : t('Voice.message')}
      data-voice-message
    >
      <PlayButton playback={playback} />
      {status === 'error' ? (
        <>
          <span className={css.MessageError} role="alert">
            {t('Voice.play_failed')}
          </span>
          <button type="button" className={classNames(css.Speed, css.SpeedWide)} onClick={download}>
            {t('Voice.download')}
          </button>
        </>
      ) : (
        <>
          <Scrubber playback={playback} waveform={waveform} bars={MESSAGE_BARS} />
          <PlayTime playback={playback} />
          <button
            type="button"
            className={css.Speed}
            aria-label={t('Voice.speed', { speed: speed.toLocaleString(i18n.language) })}
            onClick={changeSpeed}
          >
            {`${speed.toLocaleString(i18n.language)}×`}
          </button>
        </>
      )}
    </div>
  );
}
