import React, { ReactNode } from 'react';
import { IconSrc } from 'folds';
import { MatrixEvent } from 'matrix-js-sdk';
import { useTranslation } from 'react-i18next';
import { Icons } from '../icons';
import { IMemberContent, Membership } from '../../types/matrix/room';
import { getMxIdLocalPart } from '../utils/matrix';
import { isMembershipChanged } from '../utils/room';
import { fillSlots, slot } from '../utils/fillSlots';

export type ParsedResult = {
  icon: IconSrc;
  body: ReactNode;
};

export type MemberEventParser = (mEvent: MatrixEvent) => ParsedResult;

type MemberKey =
  | 'accepted_knock'
  | 'invited'
  | 'knocked'
  | 'joined'
  | 'declined_invite'
  | 'withdrew_invite'
  | 'withdrew_knock'
  | 'declined_knock'
  | 'unbanned'
  | 'left'
  | 'removed'
  | 'banned'
  | 'renamed'
  | 'removed_name'
  | 'changed_avatar'
  | 'removed_avatar';

/** Literal keys, so the translation check can see every one. */
const MEMBER_KEYS: Record<MemberKey, string> = {
  accepted_knock: 'Timeline.member.accepted_knock',
  invited: 'Timeline.member.invited',
  knocked: 'Timeline.member.knocked',
  joined: 'Timeline.member.joined',
  declined_invite: 'Timeline.member.declined_invite',
  withdrew_invite: 'Timeline.member.withdrew_invite',
  withdrew_knock: 'Timeline.member.withdrew_knock',
  declined_knock: 'Timeline.member.declined_knock',
  unbanned: 'Timeline.member.unbanned',
  left: 'Timeline.member.left',
  removed: 'Timeline.member.removed',
  banned: 'Timeline.member.banned',
  renamed: 'Timeline.member.renamed',
  removed_name: 'Timeline.member.removed_name',
  changed_avatar: 'Timeline.member.changed_avatar',
  removed_avatar: 'Timeline.member.removed_avatar',
};

export const useMemberEventParser = (): MemberEventParser => {
  const { t } = useTranslation();

  /** A sentence with each person in bold, and the reason after it when there is one. */
  const sentence = (
    key: MemberKey,
    people: Record<string, string | undefined>,
    reason?: string
  ): ReactNode => {
    const names = Object.keys(people);
    const text = t(MEMBER_KEYS[key], Object.fromEntries(names.map((name) => [name, slot(name)])));
    const body = fillSlots(
      text,
      Object.fromEntries(names.map((name) => [name, <b>{people[name]}</b>]))
    );
    if (!reason) return body;
    return (
      <>
        {body}
        {' · '}
        {t('Timeline.member.reason', { reason })}
      </>
    );
  };

  const parseMemberEvent: MemberEventParser = (mEvent) => {
    const content = mEvent.getContent<IMemberContent>();
    const prevContent = mEvent.getPrevContent() as IMemberContent;
    const senderId = mEvent.getSender();
    const userId = mEvent.getStateKey();
    const reason = typeof content.reason === 'string' ? content.reason : undefined;

    if (!senderId || !userId)
      return {
        icon: Icons.User,
        body: t('Timeline.member.broken'),
      };

    const actor = getMxIdLocalPart(senderId);
    const target =
      typeof content.displayname === 'string'
        ? content.displayname || getMxIdLocalPart(userId)
        : getMxIdLocalPart(userId);
    const self = senderId === userId;

    if (isMembershipChanged(mEvent)) {
      if (content.membership === Membership.Invite) {
        return {
          icon: Icons.ArrowGoRightPlus,
          body:
            prevContent.membership === Membership.Knock
              ? sentence('accepted_knock', { actor, target }, reason)
              : sentence('invited', { actor, target }, reason),
        };
      }

      if (content.membership === Membership.Knock) {
        return {
          icon: Icons.ArrowGoRightPlus,
          body: sentence('knocked', { user: target }, reason),
        };
      }

      if (content.membership === Membership.Join) {
        return {
          icon: Icons.ArrowGoRight,
          body: sentence('joined', { user: target }),
        };
      }

      if (content.membership === Membership.Leave) {
        if (prevContent.membership === Membership.Invite) {
          return {
            icon: Icons.ArrowGoRightCross,
            body: self
              ? sentence('declined_invite', { user: target }, reason)
              : sentence('withdrew_invite', { actor, target }, reason),
          };
        }

        if (prevContent.membership === Membership.Knock) {
          return {
            icon: Icons.ArrowGoRightCross,
            body: self
              ? sentence('withdrew_knock', { user: target }, reason)
              : sentence('declined_knock', { actor, target }, reason),
          };
        }

        if (prevContent.membership === Membership.Ban) {
          return {
            icon: Icons.ArrowGoLeft,
            body: sentence('unbanned', { actor, target }, reason),
          };
        }

        return {
          icon: Icons.ArrowGoLeft,
          body: self
            ? sentence('left', { user: target }, reason)
            : sentence('removed', { actor, target }, reason),
        };
      }

      if (content.membership === Membership.Ban) {
        return {
          icon: Icons.ArrowGoLeft,
          body: sentence('banned', { actor, target }, reason),
        };
      }
    }

    if (content.displayname !== prevContent.displayname) {
      const before =
        typeof prevContent.displayname === 'string'
          ? prevContent.displayname || getMxIdLocalPart(userId)
          : getMxIdLocalPart(userId);

      return {
        icon: Icons.Mention,
        body:
          typeof content.displayname === 'string'
            ? sentence('renamed', { before, after: target })
            : sentence('removed_name', { user: before }),
      };
    }
    if (content.avatar_url !== prevContent.avatar_url) {
      return {
        icon: Icons.User,
        body:
          content.avatar_url && typeof content.avatar_url === 'string'
            ? sentence('changed_avatar', { user: target })
            : sentence('removed_avatar', { user: target }),
      };
    }

    return {
      icon: Icons.User,
      body: t('Timeline.member.unchanged'),
    };
  };

  return parseMemberEvent;
};
