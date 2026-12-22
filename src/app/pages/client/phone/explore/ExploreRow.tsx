import React from 'react';
import { Icon } from 'folds';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../../../icons';
import { useMatrixClient } from '../../../../hooks/useMatrixClient';
import { useMediaAuthentication } from '../../../../hooks/useMediaAuthentication';
import { mxcUrlToHttp } from '../../../../utils/matrix';
import { RoomAvatar } from '../../../../components/room-avatar';
import { ListRow } from '../chrome';
import { PhoneAvatar, TintedInitials } from '../chrome/PhoneAvatar';
import { DirectoryRow } from '../data/explore';
import * as css from './explore.css';

type ExploreRowProps = {
  row: DirectoryRow;
  onOpen: (row: DirectoryRow) => void;
};

/** A public room or space: its face, how many people are in it and its topic. */
export function ExploreRow({ row, onOpen }: ExploreRowProps) {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const authenticated = useMediaAuthentication();
  const name = row.name ?? t('Pages.explore.unnamed');
  const src = row.avatarMxc
    ? mxcUrlToHttp(mx, row.avatarMxc, authenticated, 96, 96, 'crop') ?? undefined
    : undefined;
  return (
    <ListRow
      leading={
        <PhoneAvatar size={48} shape="square">
          <RoomAvatar
            roomId={row.roomId}
            src={src}
            renderFallback={() => <TintedInitials id={row.roomId} name={name} />}
          />
        </PhoneAvatar>
      }
      title={<span className={css.name}>{name}</span>}
      subtitle={[
        row.space ? t('Phone.spaces.space') : undefined,
        t('Phone.room.members', { count: row.members }),
        row.topic,
      ]
        .filter(Boolean)
        .join(' · ')}
      trailing={
        row.joined ? (
          <span className={css.joined}>
            <Icon src={Icons.Check} size="100" />
            {t('Pages.explore.joined')}
          </span>
        ) : undefined
      }
      onClick={() => onOpen(row)}
    />
  );
}
