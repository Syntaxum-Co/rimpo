import React, { useState } from 'react';
import type { Room } from 'matrix-js-sdk';
import { Icon } from 'folds';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../../icons';
import { useAlive } from '../../../hooks/useAlive';
import { useMatrixClient } from '../../../hooks/useMatrixClient';
import { haptic } from '../../../plugins/android/ui';
import * as pickerCss from '../../room/forward/ForwardPicker.css';
import { Mark } from '../../tasks/TaskForm';
import { dayLabel, ownerName } from '../../tasks/taskWords';
import { useCreateTask } from '../../tasks/useCreateTask';
import { PROVIDER_NAMES, ProviderId } from '../providers';
import type { Draft, Transcript } from './readingAtoms';
import * as css from './Reading.css';

type ProposalsStepProps = {
  room: Room;
  transcript: Transcript;
  drafts: Draft[];
  provider: ProviderId;
  model: string;
  unsourced: number;
  onChange: (change: (drafts: Draft[]) => Draft[]) => void;
  onEdit: (index: number) => void;
  onDone: () => void;
};

/** Proposed tasks. Nothing is in the room until the person creates the ones they ticked. */
export function ProposalsStep({
  room,
  transcript,
  drafts,
  provider,
  model,
  unsourced,
  onChange,
  onEdit,
  onDone,
}: ProposalsStepProps) {
  const { t, i18n } = useTranslation();
  const mx = useMatrixClient();
  const alive = useAlive();
  const createTask = useCreateTask();
  const [creating, setCreating] = useState(false);
  const [failed, setFailed] = useState(0);
  const chosen = drafts.filter((draft) => draft.chosen && draft.owner);

  const toggle = (index: number) => {
    if (creating) return;
    haptic('tick');
    if (!drafts[index].owner) {
      onEdit(index);
      return;
    }
    onChange((all) =>
      all.map((draft, at) => (at === index ? { ...draft, chosen: !draft.chosen } : draft))
    );
  };

  const create = async () => {
    if (creating || chosen.length === 0) return;
    setCreating(true);
    setFailed(0);
    let left = 0;
    const createOne = async (draft: Draft) => {
      const { title, owner, due } = draft;
      if (!owner) return;
      try {
        await createTask(room, { title, owner, due, source: transcript.source }, transcript.thread);
        // What was created is off the list at once, so that it can't be created again.
        onChange((all) => all.filter((other) => other !== draft));
      } catch {
        left += 1;
      }
    };
    // One after the other, so that they are in the room in this order.
    await chosen.reduce((done, draft) => done.then(() => createOne(draft)), Promise.resolve());
    if (left === 0) haptic('confirm');
    if (!alive()) return;
    setCreating(false);
    setFailed(left);
    if (left === 0) onDone();
  };

  if (drafts.length === 0) {
    return (
      <p className={`${css.Words} ${css.FullPassage}`} role="status">
        {t('Reading.no_tasks')}
      </p>
    );
  }
  return (
    <>
      <ul className={css.Drafts} data-reading-tasks>
        {drafts.map((draft, index) => {
          const { title, owner, ownerSaid, due, passages } = draft;
          const name = owner === mx.getUserId() ? t('Tasks.you') : owner && ownerName(room, owner);
          const date = due && dayLabel(t, i18n.language, due, Date.now());
          return (
            // Two proposals can say the same; their place is what tells them apart.
            // eslint-disable-next-line react/no-array-index-key
            <li key={index} className={css.Draft}>
              <button
                type="button"
                role="checkbox"
                aria-checked={draft.chosen}
                className={css.DraftChoice}
                onClick={() => toggle(index)}
              >
                <span className={css.DraftMark}>
                  <Mark on={draft.chosen} />
                </span>
                <span className={css.DraftText}>
                  <span className={css.DraftTitle} dir="auto">
                    {title}
                  </span>
                  {name ? (
                    <span className={css.DraftFacts}>
                      {[name, date].filter(Boolean).join(' · ')}
                    </span>
                  ) : (
                    <span className={css.DraftMissing}>
                      {[
                        ownerSaid
                          ? t('Reading.owner_unclear', { name: ownerSaid })
                          : t('Reading.no_owner'),
                        date,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  )}
                  <span className={css.Passage} dir="auto">
                    {passages.join(' … ')}
                  </span>
                </span>
              </button>
              <button
                type="button"
                className={css.Edit}
                aria-label={t('Reading.edit', { title })}
                onClick={() => !creating && onEdit(index)}
              >
                <Icon size="200" src={Icons.Pencil} />
              </button>
            </li>
          );
        })}
      </ul>
      <div className={css.Footer}>
        <p className={css.FooterNote}>
          {[
            t('Reading.posts', { room: room.name }),
            unsourced > 0 && t('Reading.unsourced_tasks', { count: unsourced }),
            t('Reading.made_by', { provider: PROVIDER_NAMES[provider], model }),
          ]
            .filter(Boolean)
            .join(' ')}
        </p>
        {failed > 0 && (
          <p className={pickerCss.Failed} role="alert">
            {t('Reading.not_created', { count: failed })}
          </p>
        )}
        <button
          type="button"
          className={pickerCss.Send}
          disabled={chosen.length === 0 || creating}
          onClick={create}
        >
          {creating ? t('Reading.creating') : t('Reading.create', { count: chosen.length })}
        </button>
      </div>
    </>
  );
}
