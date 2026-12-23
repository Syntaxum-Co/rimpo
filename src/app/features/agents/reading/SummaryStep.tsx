import React from 'react';
import type { Room } from 'matrix-js-sdk';
import { useTranslation } from 'react-i18next';
import { formatWhen } from '../../../components/date-time-choice';
import { useSetting } from '../../../state/hooks/settings';
import { settingsAtom } from '../../../state/settings';
import { ownerName } from '../../tasks/taskWords';
import { PROVIDER_NAMES } from '../providers';
import type { Summary } from './readingApi';
import * as css from './Reading.css';

type SummaryStepProps = {
  room: Room;
  summary: Summary;
  onOpenMessage: (eventId: string) => void;
  onAgain: () => void;
};

/** The points, each with the messages it came from. Its words are plain text, never links. */
export function SummaryStep({ room, summary, onOpenMessage, onAgain }: SummaryStepProps) {
  const { t, i18n } = useTranslation();
  const [hour24Clock] = useSetting(settingsAtom, 'hour24Clock');
  return (
    <>
      <ul className={css.Points} data-reading-summary>
        {summary.points.map(({ text, sources }) => (
          <li key={`${sources[0]?.event_id} ${text}`} className={css.Point}>
            <p className={css.PointText} dir="auto">
              {text}
            </p>
            <div className={css.Sources}>
              {sources.map(({ event_id: id, sender, ts }) => {
                const name = ownerName(room, sender);
                const time = formatWhen(ts, i18n.language, hour24Clock);
                return (
                  <button
                    key={id}
                    type="button"
                    className={css.Source}
                    aria-label={t('Reading.open_message', { name, time })}
                    onClick={() => onOpenMessage(id)}
                  >
                    {`${name}, ${time}`}
                  </button>
                );
              })}
            </div>
          </li>
        ))}
      </ul>
      <div className={css.Footer}>
        <p className={css.FooterNote}>
          {[
            t('Reading.made_by', {
              provider: PROVIDER_NAMES[summary.provider],
              model: summary.model,
            }),
            summary.unsourced > 0 && t('Reading.unsourced', { count: summary.unsourced }),
            t('Reading.only_you'),
          ]
            .filter(Boolean)
            .join(' ')}
        </p>
        <button type="button" className={css.Quiet} onClick={onAgain}>
          {t('Reading.again')}
        </button>
      </div>
    </>
  );
}
