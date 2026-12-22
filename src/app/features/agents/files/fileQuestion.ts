import { IContent, MsgType } from 'matrix-js-sdk';
import type { RoomAgent } from '../agentEvents';

/*
 * Asking an agent about a CSV or XLSX file (version 1): a message that replies to the file,
 * mentions the agent, confirms its provider and names the file's event in
 * `com.rimpo.agent.file`. The agent fetches that file itself; one that was only posted, or
 * replied to without this field, is never read.
 */

export const AGENT_FILE_KEY = 'com.rimpo.agent.file';

const NAME = /\.(csv|xlsx)$/i;
const MIMETYPES = ['text/csv', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'];
const MAX_SHOWN_NAME = 28;

/** The name of the file a message holds, if it is one an agent can compute over. */
export const spreadsheetName = (content: IContent | undefined): string | undefined => {
  if (content?.msgtype !== MsgType.File) return undefined;
  const name = [content.filename, content.body].find((text) => typeof text === 'string' && text);
  if (!name) return undefined;
  return NAME.test(name) || MIMETYPES.includes(content.info?.mimetype) ? name : undefined;
};

/**
 * A file's name for a sentence: without characters nobody sees, which can make one name look
 * like another, and with its middle left out when it is long.
 */
export const shownFileName = (name: string): string => {
  const letters = Array.from(name.replace(/\p{C}/gu, ''));
  if (letters.length <= MAX_SHOWN_NAME) return letters.join('');
  return `${letters.slice(0, MAX_SHOWN_NAME - 13).join('')}…${letters.slice(-12).join('')}`;
};

/**
 * The composer's reply to a file, turned into a request to an agent. Only that agent is asked:
 * another one, such as the sender of the file, would answer too if it were mentioned.
 */
export const askAboutFile = (
  content: IContent,
  fileId: string,
  agent: RoomAgent,
  agents: RoomAgent[],
  language: string
): IContent => {
  const mentions = content['m.mentions'] ?? {};
  const others = (mentions.user_ids ?? []).filter(
    (userId: string) => !agents.some(({ matrixUserId }) => matrixUserId === userId)
  );
  return {
    ...content,
    body: `--${agent.provider ?? 'openrouter'} ${content.body}`,
    'm.mentions': { ...mentions, user_ids: [...others, agent.matrixUserId] },
    [AGENT_FILE_KEY]: { version: 1, event_id: fileId, language },
  };
};
