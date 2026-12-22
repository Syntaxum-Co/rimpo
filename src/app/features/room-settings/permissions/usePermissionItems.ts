import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { MessageEvent, StateEvent } from '../../../../types/matrix/room';
import { PermissionGroup } from '../../common-settings/permissions';

export const usePermissionGroups = (): PermissionGroup[] => {
  const { t } = useTranslation();
  const groups: PermissionGroup[] = useMemo(() => {
    const messagesGroup: PermissionGroup = {
      name: t('Phone.settings.messages_section'),
      items: [
        {
          location: {
            key: MessageEvent.RoomMessage,
          },
          name: t('Pages.can.send'),
        },
        {
          location: {
            key: MessageEvent.Sticker,
          },
          name: t('Pages.can.stickers'),
        },
        {
          location: {
            key: MessageEvent.Reaction,
          },
          name: t('Pages.can.react'),
        },
        {
          location: {
            notification: true,
            key: 'room',
          },
          name: t('Pages.can.ping'),
        },
        {
          location: {
            state: true,
            key: StateEvent.RoomPinnedEvents,
          },
          name: t('Pages.can.pin'),
        },
        {
          location: {},
          name: t('Pages.can.other_events'),
        },
      ],
    };

    const callSettingsGroup: PermissionGroup = {
      name: t('Pages.can.calls'),
      items: [
        {
          location: {
            state: true,
            key: StateEvent.GroupCallMemberPrefix,
          },
          name: t('Pages.can.call'),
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
        {
          location: {
            action: true,
            key: 'redact',
          },
          name: t('Pages.can.redact'),
        },
        {
          location: {
            key: MessageEvent.RoomRedaction,
          },
          name: t('Pages.can.redact_own'),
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
            key: StateEvent.RoomEncryption,
          },
          name: t('Pages.can.encrypt'),
        },
        {
          location: {
            state: true,
            key: StateEvent.RoomHistoryVisibility,
          },
          name: t('Pages.can.history'),
        },
        {
          location: {
            state: true,
            key: StateEvent.RoomTombstone,
          },
          name: t('Pages.can.upgrade_room'),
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
        {
          location: {
            state: true,
            key: 'im.vector.modular.widgets',
          },
          name: t('Pages.can.widgets'),
        },
      ],
    };

    return [
      messagesGroup,
      callSettingsGroup,
      moderationGroup,
      roomOverviewGroup,
      roomSettingsGroup,
      otherSettingsGroup,
    ];
  }, [t]);

  return groups;
};
