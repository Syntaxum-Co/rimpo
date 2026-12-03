import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAtomValue } from 'jotai';
import { MatrixClient, MatrixEvent, Room, RoomEvent } from 'matrix-js-sdk';
import { useMatrixClient } from '../../../hooks/useMatrixClient';
import { useUserProfile } from '../../../hooks/useUserProfile';
import { useAccountData } from '../../../hooks/useAccountData';
import { allRoomsAtom } from '../../../state/room-list/roomList';
import { AGENT_REPORT_EVENT } from '../../../features/agents/agentEvents';

/** Account data shared by all of the user's devices. */
export const ONBOARDING_EVENT = 'io.rimpo.onboarding';

type OnboardingContent = {
  dismissed?: boolean;
  /** Remembered once seen, since the evidence can scroll out of the loaded timelines. */
  invited?: boolean;
  agentReplied?: boolean;
};

export type OnboardingState = {
  profile: boolean;
  space: boolean;
  invite: boolean;
  agent: boolean;
  completed: number;
  displayName?: string;
  dismissed: boolean;
  dismiss: () => void;
};

const isInviteByMe = (event: MatrixEvent, me: string): boolean => {
  if (event.getType() !== 'm.room.member' || event.getStateKey() === me) return false;
  if (event.getSender() === me && event.getContent().membership === 'invite') return true;
  // Once the invitee joins, the invite is only left in the previous content.
  const unsigned = event.getUnsigned() as {
    prev_sender?: string;
    prev_content?: { membership?: string };
  };
  return unsigned.prev_sender === me && unsigned.prev_content?.membership === 'invite';
};

/** A completed report the Agent Gateway's agent sent in answer to someone. */
const isAgentReply = (event: MatrixEvent, me: string): boolean =>
  event.getType() === AGENT_REPORT_EVENT &&
  event.getSender() !== me &&
  event.getContent().status === 'completed';

const roomHasInviteByMe = (room: Room, me: string): boolean =>
  room.currentState.getStateEvents('m.room.member').some((event) => isInviteByMe(event, me));

const roomHasAgentReply = (room: Room, me: string): boolean =>
  room
    .getLiveTimeline()
    .getEvents()
    .some((event) => isAgentReply(event, me));

const scan = (mx: MatrixClient, roomIds: string[]) => {
  const me = mx.getSafeUserId();
  let invited = false;
  let agentReplied = false;
  roomIds.forEach((roomId) => {
    const room = mx.getRoom(roomId);
    if (!room) return;
    invited = invited || roomHasInviteByMe(room, me);
    agentReplied = agentReplied || roomHasAgentReply(room, me);
  });
  return { invited, agentReplied };
};

/**
 * The welcome checklist, derived from the account itself: profile, spaces,
 * invites sent and agent replies received.
 */
/**
 * The user's own profile, read from the server. Profile changes only reach the
 * sync through room member events, which a brand new account does not have.
 */
const useOwnProfile = (refreshKey: unknown): { complete: boolean; displayName?: string } => {
  const mx = useMatrixClient();
  const me = mx.getSafeUserId();
  const profile = useUserProfile(me);
  const [fetched, setFetched] = useState<{ avatar?: string; name?: string }>();

  useEffect(() => {
    let alive = true;
    const load = () => {
      mx.getProfileInfo(me)
        .then((info) => {
          if (alive) setFetched({ avatar: info.avatar_url, name: info.displayname });
        })
        .catch(() => undefined);
    };
    load();
    window.addEventListener('focus', load);
    return () => {
      alive = false;
      window.removeEventListener('focus', load);
    };
  }, [mx, me, refreshKey, profile.avatarUrl, profile.displayName]);

  // The server copy is refetched whenever the synced profile changes, so prefer it.
  const avatar = fetched?.avatar ?? profile.avatarUrl;
  const name = fetched?.name ?? profile.displayName;
  return { complete: !!avatar && !!name?.trim(), displayName: name };
};

export const useOnboarding = (refreshKey?: unknown): OnboardingState => {
  const mx = useMatrixClient();
  const me = mx.getSafeUserId();
  const ownProfile = useOwnProfile(refreshKey);
  const profileDone = ownProfile.complete;
  const roomIds = useAtomValue(allRoomsAtom);
  const storedEvent = useAccountData(ONBOARDING_EVENT);
  const stored = useMemo(
    () => (storedEvent?.getContent() ?? {}) as OnboardingContent,
    [storedEvent]
  );
  const [seen, setSeen] = useState(() => scan(mx, roomIds));

  useEffect(() => {
    setSeen((prev) => {
      const next = scan(mx, roomIds);
      return {
        invited: prev.invited || next.invited,
        agentReplied: prev.agentReplied || next.agentReplied,
      };
    });
  }, [mx, roomIds]);

  useEffect(() => {
    const handleEvent = (event: MatrixEvent) => {
      if (isInviteByMe(event, me)) setSeen((prev) => ({ ...prev, invited: true }));
      if (isAgentReply(event, me)) setSeen((prev) => ({ ...prev, agentReplied: true }));
    };
    mx.on(RoomEvent.Timeline, handleEvent);
    return () => {
      mx.removeListener(RoomEvent.Timeline, handleEvent);
    };
  }, [mx, me]);

  const invite = !!stored.invited || seen.invited;
  const agent = !!stored.agentReplied || seen.agentReplied;

  // Keep what was seen, so other devices and later sessions agree.
  useEffect(() => {
    if ((seen.invited && !stored.invited) || (seen.agentReplied && !stored.agentReplied)) {
      mx.setAccountData(
        ONBOARDING_EVENT as never,
        {
          ...stored,
          invited: invite,
          agentReplied: agent,
        } as never
      ).catch(() => undefined);
    }
  }, [mx, seen, stored, invite, agent]);

  const space = useMemo(
    () => roomIds.some((roomId) => mx.getRoom(roomId)?.isSpaceRoom()),
    [mx, roomIds]
  );

  const dismiss = useCallback(() => {
    mx.setAccountData(
      ONBOARDING_EVENT as never,
      {
        ...stored,
        invited: invite,
        agentReplied: agent,
        dismissed: true,
      } as never
    ).catch(() => undefined);
  }, [mx, stored, invite, agent]);

  const completed = [profileDone, space, invite, agent].filter(Boolean).length;
  return {
    profile: profileDone,
    space,
    invite,
    agent,
    completed,
    displayName: ownProfile.displayName,
    dismissed: !!stored.dismissed,
    dismiss,
  };
};
