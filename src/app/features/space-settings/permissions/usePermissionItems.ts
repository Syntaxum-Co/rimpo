import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { StateEvent } from '../../../../types/matrix/room';
import { PermissionGroup } from '../../common-settings/permissions';

export const usePermissionGroups = (): PermissionGroup[] => {
  const { t } = useTranslation();
  const groups: PermissionGroup[] = useMemo(() => {
    const messagesGroup: PermissionGroup = {
      name: t('Phone.settings.rooms'),
      items: [
        {
          location: {
            state: true,
            key: StateEvent.SpaceChild,
          },
          name: t('Pages.can.space_rooms'),
        },
        {
          location: {},
          name: t('Pages.can.other_events'),
        },
      ],
    };

    const moderationGroup: PermissionGroup = {
      name: t('Pages.person.moderation'),
      items: [
        {
          location: {
            action: true,
            key: 'invite',
          },
          name: t('Pages.can.invite'),
        },
        {
          location: {
            action: true,
            key: 'kick',
          },
          name: t('Pages.can.remove'),
        },
        {
          location: {
            action: true,
            key: 'ban',
          },
          name: t('Pages.can.ban'),
        },
      ],
    };

    const roomOverviewGroup: PermissionGroup = {
      name: t('Phone.settings.profile_section'),
      items: [
        {
          location: {
            state: true,
            key: StateEvent.RoomAvatar,
          },
          name: t('Pages.can.photo'),
        },
        {
          location: {
            state: true,
            key: StateEvent.RoomName,
          },
          name: t('Pages.can.name'),
        },
        {
          location: {
            state: true,
            key: StateEvent.RoomTopic,
          },
          name: t('Pages.can.topic'),
        },
      ],
    };

    const roomSettingsGroup: PermissionGroup = {
      name: t('Phone.settings.title'),
      items: [
        {
          location: {
            state: true,
            key: StateEvent.RoomJoinRules,
          },
          name: t('Pages.can.access'),
        },
        {
          location: {
            state: true,
            key: StateEvent.RoomCanonicalAlias,
          },
          name: t('Pages.can.address'),
        },
        {
          location: {
            state: true,
            key: StateEvent.RoomPowerLevels,
          },
          name: t('Pages.can.permissions'),
        },
        {
          location: {
            state: true,
            key: StateEvent.PowerLevelTags,
          },
          name: t('Pages.can.roles'),
        },
        {
          location: {
            state: true,
            key: StateEvent.RoomTombstone,
          },
          name: t('Pages.can.upgrade_space'),
        },
        {
          location: {
            state: true,
          },
          name: t('Pages.can.other_settings'),
        },
      ],
    };

    const otherSettingsGroup: PermissionGroup = {
      name: t('Pages.can.other'),
      items: [
        {
          location: {
            state: true,
            key: StateEvent.PoniesRoomEmotes,
          },
          name: t('Pages.can.emojis'),
        },
        {
          location: {
            state: true,
            key: StateEvent.RoomServerAcl,
          },
          name: t('Pages.can.acl'),
        },
      ],
    };

    return [
      messagesGroup,
      moderationGroup,
      roomOverviewGroup,
      roomSettingsGroup,
      otherSettingsGroup,
    ];
  }, [t]);

  return groups;
};
