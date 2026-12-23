import React from 'react';
import type { Room } from 'matrix-js-sdk';
import { useAtomValue, useSetAtom } from 'jotai';
import { Icon, IconSrc } from 'folds';
import { useTranslation } from 'react-i18next';
import { StateEvent } from '../../../../types/matrix/room';
import { Icons } from '../../../icons';
import { useClientConfig } from '../../../hooks/useClientConfig';
import { useStateEvent } from '../../../hooks/useStateEvent';
import { selectFile } from '../../../utils/dom';
import * as taskCss from '../../tasks/TaskForm.css';
import type { RoomAgent } from '../agentEvents';
import { missedInRoom } from './missed';
import { missedSinceAtom, readingAtom } from './readingAtoms';
import { transcriptFromFile, TRANSCRIPT_ACCEPT } from './transcript';
import * as css from './Reading.css';

function Choice({ icon, label, onClick }: { icon: IconSrc; label: string; onClick: () => void }) {
  return (
    <button type="button" className={taskCss.Row} onClick={onClick}>
      <span className={taskCss.RowIcon}>
        <Icon size="200" src={icon} />
      </span>
      <span className={taskCss.RowText}>
        <span className={taskCss.RowName}>{label}</span>
      </span>
    </button>
  );
}

type ReadingChoicesProps = {
  room: Room;
  /** Those that can be called here. */
  agents: RoomAgent[];
  /** Closes what these rows are in. */
  onChosen: () => void;
};

/** In an agent's sheet: what it does for one person, without posting in the room. */
export function ReadingChoices({ room, agents, onChosen }: ReadingChoicesProps) {
  const { t } = useTranslation();
  const open = useSetAtom(readingAtom);
  const since = useAtomValue(missedSinceAtom)[room.roomId];
  const { agentManager } = useClientConfig();
  const encrypted = !!useStateEvent(room, StateEvent.RoomEncryption);
  const readers = agents.filter(({ reads }) => reads);

  if (readers.length === 0) {
    return agentManager && encrypted ? <p className={css.Words}>{t('Reading.encrypted')}</p> : null;
  }
  const pick = async () => {
    // The system's file picker has to open inside the tap.
    const file = await selectFile(TRANSCRIPT_ACCEPT);
    if (!file) return;
    onChosen();
    open({ kind: 'transcript', room, agents: readers, transcript: transcriptFromFile(file) });
  };
  return (
    <div className={css.Choices}>
      {since && missedInRoom(room, since) > 0 && (
        <Choice
          icon={Icons.Message}
          label={t('Reading.missed')}
          onClick={() => {
            onChosen();
            open({ kind: 'missed', room, agents: readers, since });
          }}
        />
      )}
      <Choice icon={Icons.Tasks} label={t('Reading.transcript')} onClick={pick} />
    </div>
  );
}
