import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Avatar, Box, Button, color, Icon, Input, Spinner, Text } from 'folds';
import { Icons } from '../../icons';
import { SequenceCard } from '../../components/sequence-card';
import { SettingTile } from '../../components/setting-tile';
import { UserAvatar } from '../../components/user-avatar';
import { useMatrixClient } from '../../hooks/useMatrixClient';
import { useMediaAuthentication } from '../../hooks/useMediaAuthentication';
import { useRoom } from '../../hooks/useRoom';
import { nameInitials } from '../../utils/common';
import { mxcUrlToHttp } from '../../utils/matrix';
import { SequenceCardStyle } from '../room-settings/styles.css';
import type { Person } from '../../pages/client/phone/data/people';
import { useWorkSourcesEditor } from './useWorkSourcesEditor';

/** Desktop room settings: the accounts whose work notices the room shows as cards. */
export function RoomWorkSources() {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const useAuthentication = useMediaAuthentication();
  const { shown, canEdit, accounts, suggestions, searchable, busy, error, trust, distrust } =
    useWorkSourcesEditor(useRoom());
  const [query, setQuery] = useState('');
  if (!shown) return null;
  const candidates = suggestions(searchable ? query : '');

  const row = ({ userId, name, avatarMxc }: Person, trusted: boolean) => (
    <SettingTile
      key={userId}
      before={
        <Avatar size="300" radii="Pill">
          <UserAvatar
            userId={userId}
            src={
              (avatarMxc && mxcUrlToHttp(mx, avatarMxc, useAuthentication, 96, 96, 'crop')) ||
              undefined
            }
            alt={name}
            renderFallback={() => <Text size="H6">{nameInitials(name)}</Text>}
          />
        </Avatar>
      }
      title={name}
      description={name === userId ? undefined : userId}
      after={
        canEdit && (
          <Button
            type="button"
            size="300"
            radii="300"
            variant={trusted ? 'Critical' : 'Secondary'}
            fill="Soft"
            disabled={!!busy}
            before={busy === userId ? <Spinner size="100" variant="Secondary" /> : undefined}
            aria-label={t(
              trusted ? 'WorkNotices.sources.remove_name' : 'WorkNotices.sources.trust_name',
              { name }
            )}
            onClick={() => (trusted ? distrust(userId) : trust(userId))}
          >
            <Text size="B300">
              {t(trusted ? 'WorkNotices.sources.remove' : 'WorkNotices.sources.trust')}
            </Text>
          </Button>
        )
      }
    />
  );

  return (
    <Box direction="Column" gap="100">
      <Text size="L400">{t('WorkNotices.title')}</Text>
      <SequenceCard
        className={SequenceCardStyle}
        variant="SurfaceVariant"
        direction="Column"
        gap="400"
      >
        <SettingTile
          title={t('WorkNotices.sources.title')}
          description={t('WorkNotices.sources.text')}
        />
        {accounts.map((account) => row(account, true))}
        {searchable && (
          <Input
            variant="Background"
            size="400"
            radii="300"
            outlined
            value={query}
            onChange={(evt) => setQuery(evt.currentTarget.value)}
            placeholder={t('WorkNotices.sources.find')}
            aria-label={t('WorkNotices.sources.find')}
            before={<Icon size="50" src={Icons.Search} />}
          />
        )}
        {candidates.map((candidate) => row(candidate, false))}
        {searchable && candidates.length === 0 && (
          <Text size="T200">{t('WorkNotices.sources.no_match')}</Text>
        )}
        {error && (
          <Text role="alert" size="T200" style={{ color: color.Critical.Main }}>
            {t(error)}
          </Text>
        )}
      </SequenceCard>
    </Box>
  );
}
