import React from 'react';
import { Avatar, Box, config, Text } from 'folds';
import type { Room } from 'matrix-js-sdk';
import { useTranslation } from 'react-i18next';
import { UserAvatar } from '../../components/user-avatar';
import { useMatrixClient } from '../../hooks/useMatrixClient';
import { useMediaAuthentication } from '../../hooks/useMediaAuthentication';
import { ListRow, PhoneAvatar } from '../../pages/client/phone/chrome';
import { getMemberAvatarMxc, getMemberDisplayName } from '../../utils/room';
import { getMxIdLocalPart, mxcUrlToHttp } from '../../utils/matrix';
import type { Poll } from './pollContent';
import type { PollTally } from './pollTally';
import * as css from './Poll.css';

type PollVotersProps = { room: Room; poll: Poll; tally: PollTally; phone?: boolean };

/** Who picked each option. Only for polls whose results may be seen. */
export function PollVoters({ room, poll, tally, phone }: PollVotersProps) {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const authenticated = useMediaAuthentication();

  const renderVoter = (userId: string) => {
    const name = getMemberDisplayName(room, userId) ?? getMxIdLocalPart(userId) ?? userId;
    const mxc = getMemberAvatarMxc(room, userId);
    const src = mxc ? mxcUrlToHttp(mx, mxc, authenticated, 96, 96, 'crop') ?? undefined : undefined;
    const face = <UserAvatar userId={userId} src={src} alt={name} />;
    return phone ? (
      <ListRow
        height={56}
        leading={
          <PhoneAvatar size={36} shape="circle">
            {face}
          </PhoneAvatar>
        }
        title={name}
      />
    ) : (
      <Box
        alignItems="Center"
        gap="300"
        style={{ padding: `${config.space.S100} ${config.space.S400}` }}
      >
        <Avatar size="200" radii="Pill" aria-hidden>
          {face}
        </Avatar>
        <Text size="T300" truncate>
          {name}
        </Text>
      </Box>
    );
  };

  return (
    <div className={css.voters}>
      {poll.options.map(({ id, text }) => {
        const voters = tally.voters.get(id) ?? [];
        if (voters.length === 0) return null;
        return (
          <section key={id} aria-label={text}>
            <h3 className={css.votersOption}>
              <span>{text}</span>
              <span className={css.count}>{t('Polls.votes', { count: voters.length })}</span>
            </h3>
            <ul className={css.votersList}>
              {voters.map((userId) => (
                <li key={userId}>{renderVoter(userId)}</li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
