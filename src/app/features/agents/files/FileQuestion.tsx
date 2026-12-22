import React from 'react';
import type { Room } from 'matrix-js-sdk';
import { Chip, Icon, Text } from 'folds';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../../icons';
import type { IReplyDraft } from '../../../state/room/roomInputDrafts';
import { TouchTarget } from '../../../styles/TouchTarget.css';
import type { RoomAgent } from '../agentEvents';
import { useCallableRoomAgents } from '../RoomAgentControl';
import { useRoomAgentDirectory } from '../RoomAgentDirectory';
import { PROVIDER_NAMES } from '../providers';
import { shownFileName, spreadsheetName } from './askAboutFile';
import * as css from './FileQuestion.css';

export type FileQuestion = {
  fileId: string;
  fileName: string;
  /** Agents of this room that can be asked about a file. */
  agents: RoomAgent[];
  /** The one the message mentions. Sending asks it about the file. */
  agent?: RoomAgent;
};

/** Whether what is being written can ask an agent about the file it replies to. */
export const useFileQuestion = (
  room: Room,
  reply: IReplyDraft | undefined,
  mentions: string[]
): FileQuestion | undefined => {
  const agents = useCallableRoomAgents(room, useRoomAgentDirectory()).filter(({ files }) => files);
  const fileName = spreadsheetName(
    reply && agents.length > 0 ? room.findEventById(reply.eventId)?.getContent() : undefined
  );
  if (!reply || !fileName) return undefined;
  return {
    fileId: reply.eventId,
    fileName,
    agents,
    agent: agents.find(({ matrixUserId }) => mentions.includes(matrixUserId)),
  };
};

/**
 * Under the file being replied to: the agents that can be asked about it, then, once one is
 * mentioned, what of the file goes where when the message is sent.
 */
export function FileQuestionLine({
  question: { fileName, agents, agent },
  onAsk,
}: {
  question: FileQuestion;
  onAsk: (agent: RoomAgent) => void;
}) {
  const { t } = useTranslation();
  if (agent) {
    const provider = agent.provider ?? 'openrouter';
    return (
      <Text className={css.line} size="T200" priority="400" role="status" data-file-question>
        {t(provider === 'openrouter' ? 'Agents.files.shares_openrouter' : 'Agents.files.shares', {
          provider: PROVIDER_NAMES[provider],
          file: shownFileName(fileName),
        })}
      </Text>
    );
  }
  return (
    <div className={`${css.line} ${css.agents}`}>
      {agents.map((candidate) => (
        <Chip
          key={candidate.matrixUserId}
          className={`${css.agent} ${TouchTarget}`}
          type="button"
          variant="Primary"
          fill="Soft"
          radii="Pill"
          before={<Icon size="50" src={Icons.Bot} />}
          // The field keeps focus, so a phone's keyboard stays as it is.
          onMouseDown={(evt) => evt.preventDefault()}
          onClick={() => onAsk(candidate)}
        >
          <Text size="B300" truncate>
            {t('Agents.files.ask', { name: candidate.name })}
          </Text>
        </Chip>
      ))}
    </div>
  );
}
