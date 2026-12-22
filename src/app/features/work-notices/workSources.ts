import { MatrixEvent } from 'matrix-js-sdk';
import { isUserId } from '../../utils/matrix';
import {
  getPowersLevelFromMatrixEvent,
  IPowerLevels,
  readPowerLevel,
} from '../../hooks/usePowerLevels';

/**
 * The accounts whose work notices a room shows as cards (version 1), named by an administrator
 * in the room's state with an empty state key:
 *
 *   { "version": 1, "accounts": ["@hookshot:example.org"] }
 *
 * One event holds the list because Matrix refuses a state key that is someone else's address.
 */
export const WORK_SOURCES_EVENT = 'com.rimpo.work_sources';
export const MAX_WORK_SOURCES = 10;

/**
 * Whether naming accounts takes more than being in the room. Where any member may change the
 * room's state, the list proves nothing and is ignored.
 */
export const workSourcesProtected = (powerLevels: IPowerLevels): boolean =>
  readPowerLevel.state(powerLevels, WORK_SOURCES_EVENT) >
  readPowerLevel.user(powerLevels, undefined);

/** The accounts a room trusts for work notices; none when the event or its protection is bad. */
export const readWorkSources = (
  event: MatrixEvent | undefined,
  powerLevelsEvent: MatrixEvent | undefined
): string[] => {
  // Without power levels only the room's creator is above the others, and state takes level 0.
  if (!event || !powerLevelsEvent) return [];
  if (!workSourcesProtected(getPowersLevelFromMatrixEvent(powerLevelsEvent))) return [];
  const { version, accounts } = event.getContent();
  if (version !== 1 || !Array.isArray(accounts)) return [];
  const valid = accounts.filter(
    (account): account is string =>
      typeof account === 'string' && account.length <= 255 && isUserId(account)
  );
  return [...new Set(valid)].slice(0, MAX_WORK_SOURCES);
};
