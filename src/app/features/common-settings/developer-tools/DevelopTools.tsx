import React, { useCallback, useState } from 'react';
import { Box, Text, Icon, Switch, Button, MenuItem, config, color } from 'folds';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../../icons';
import { SettingsPage } from '../../settings/SettingsPage';
import { SequenceCard } from '../../../components/sequence-card';
import { SequenceCardStyle } from '../styles.css';
import { SettingTile } from '../../../components/setting-tile';
import { useSetting } from '../../../state/hooks/settings';
import { settingsAtom } from '../../../state/settings';
import { copyToClipboard } from '../../../utils/dom';
import { useRoom } from '../../../hooks/useRoom';
import { useRoomState } from '../../../hooks/useRoomState';
import { StateEventEditor, StateEventInfo } from './StateEventEditor';
import { SendRoomEvent } from './SendRoomEvent';
import { useRoomAccountData } from '../../../hooks/useRoomAccountData';
import { CutoutCard } from '../../../components/cutout-card';
import {
  AccountDataEditor,
  AccountDataSubmitCallback,
} from '../../../components/AccountDataEditor';
import { useMatrixClient } from '../../../hooks/useMatrixClient';

type DeveloperToolsProps = {
  requestClose: () => void;
};
export function DeveloperTools({ requestClose }: DeveloperToolsProps) {
  const { t } = useTranslation();
  const [developerTools, setDeveloperTools] = useSetting(settingsAtom, 'developerTools');
  const mx = useMatrixClient();
  const room = useRoom();

  const roomState = useRoomState(room);
  const accountData = useRoomAccountData(room);

  const [expandState, setExpandState] = useState(false);
  const [expandStateType, setExpandStateType] = useState<string>();
  const [openStateEvent, setOpenStateEvent] = useState<StateEventInfo>();
  const [composeEvent, setComposeEvent] = useState<{ type?: string; stateKey?: string }>();

  const [expandAccountData, setExpandAccountData] = useState(false);
  const [accountDataType, setAccountDataType] = useState<string | null>();

  const handleClose = useCallback(() => {
    setOpenStateEvent(undefined);
    setComposeEvent(undefined);
    setAccountDataType(undefined);
  }, []);

  const submitAccountData: AccountDataSubmitCallback = useCallback(
    async (type, content) => {
      await mx.setRoomAccountData(room.roomId, type, content);
    },
    [mx, room.roomId]
  );

  if (accountDataType !== undefined) {
    return (
      <AccountDataEditor
        type={accountDataType ?? undefined}
        content={accountDataType ? accountData.get(accountDataType) : undefined}
        submitChange={submitAccountData}
        requestClose={handleClose}
      />
    );
  }

  if (composeEvent) {
    return <SendRoomEvent {...composeEvent} requestClose={handleClose} />;
  }

  if (openStateEvent) {
    return <StateEventEditor {...openStateEvent} requestClose={handleClose} />;
  }

  return (
    <SettingsPage title={t('Pages.settings.developer')} requestClose={requestClose}>
      <Box direction="Column" gap="100">
        <Text size="L400">{t('Pages.settings.options')}</Text>
        <SequenceCard
          className={SequenceCardStyle}
          variant="SurfaceVariant"
          direction="Column"
          gap="400"
        >
          <SettingTile
            title={t('Pages.settings.developer_enable')}
            after={<Switch variant="Primary" value={developerTools} onChange={setDeveloperTools} />}
          />
        </SequenceCard>
        {developerTools && (
          <SequenceCard
            className={SequenceCardStyle}
            variant="SurfaceVariant"
            direction="Column"
            gap="400"
          >
            <SettingTile
              title={t('Pages.manage.room_id')}
              description={room.roomId}
              after={
                <Button
                  onClick={() => copyToClipboard(room.roomId ?? '<NO_ROOM_ID_FOUND>')}
                  variant="Primary"
                  fill="Soft"
                  size="300"
                  radii="300"
                >
                  <Text size="B300">{t('Pages.settings.copy')}</Text>
                </Button>
              }
            />
          </SequenceCard>
        )}
      </Box>

      {developerTools && (
        <Box direction="Column" gap="100">
          <Text size="L400">{t('Pages.manage.data')}</Text>

          <SequenceCard
            className={SequenceCardStyle}
            variant="SurfaceVariant"
            direction="Column"
            gap="400"
          >
            <SettingTile
              title={t('Pages.manage.event_new')}
              description={t('Pages.manage.event_new_hint')}
              after={
                <Button
                  onClick={() => setComposeEvent({})}
                  variant="Primary"
                  fill="Soft"
                  size="300"
                  radii="300"
                >
                  <Text size="B300">{t('Pages.manage.compose')}</Text>
                </Button>
              }
            />
          </SequenceCard>
          <SequenceCard
            className={SequenceCardStyle}
            variant="SurfaceVariant"
            direction="Column"
            gap="400"
          >
            <SettingTile
              title={t('Pages.manage.state')}
              description={t('Pages.manage.state_hint')}
              after={
                <Button
                  onClick={() => setExpandState(!expandState)}
                  variant="Primary"
                  fill="Soft"
                  size="300"
                  radii="300"
                  before={
                    <Icon
                      src={expandState ? Icons.ChevronTop : Icons.ChevronBottom}
                      size="100"
                      filled
                    />
                  }
                >
                  <Text size="B300">
                    {expandState ? t('Pages.settings.hide') : t('Pages.settings.show')}
                  </Text>
                </Button>
              }
            />
            {expandState && (
              <Box direction="Column" gap="100">
                <Box justifyContent="SpaceBetween">
                  <Text size="L400">{t('Pages.manage.events')}</Text>
                  <Text size="L400">{t('Pages.manage.total', { count: roomState.size })}</Text>
                </Box>
                <CutoutCard>
                  <MenuItem
                    onClick={() => setComposeEvent({ stateKey: '' })}
                    variant="Surface"
                    fill="None"
                    size="300"
                    radii="0"
                    before={<Icon size="50" src={Icons.Plus} />}
                  >
                    <Box grow="Yes">
                      <Text size="T200" truncate>
                        {t('Pages.settings.account_data_new')}
                      </Text>
                    </Box>
                  </MenuItem>
                  {Array.from(roomState.keys())
                    .sort()
                    .map((eventType) => {
                      const expanded = eventType === expandStateType;
                      const stateKeyToEvents = roomState.get(eventType);
                      if (!stateKeyToEvents) return null;

                      return (
                        <Box id={eventType} key={eventType} direction="Column" gap="100">
                          <MenuItem
                            onClick={() => setExpandStateType(expanded ? undefined : eventType)}
                            variant="Surface"
                            fill="None"
                            size="300"
                            radii="0"
                            before={
                              <Icon
                                size="50"
                                src={expanded ? Icons.ChevronBottom : Icons.ChevronRight}
                              />
                            }
                            after={<Text size="L400">{stateKeyToEvents.size}</Text>}
                          >
                            <Box grow="Yes">
                              <Text size="T200" truncate>
                                {eventType}
                              </Text>
                            </Box>
                          </MenuItem>
                          {expanded && (
                            <div
                              style={{
                                marginLeft: config.space.S400,
                                borderLeft: `${config.borderWidth.B300} solid ${color.Surface.ContainerLine}`,
                              }}
                            >
                              <MenuItem
                                onClick={() => setComposeEvent({ type: eventType, stateKey: '' })}
                                variant="Surface"
                                fill="None"
                                size="300"
                                radii="0"
                                before={<Icon size="50" src={Icons.Plus} />}
                              >
                                <Box grow="Yes">
                                  <Text size="T200" truncate>
                                    {t('Pages.settings.account_data_new')}
                                  </Text>
                                </Box>
                              </MenuItem>
                              {Array.from(stateKeyToEvents.keys())
                                .sort()
                                .map((stateKey) => (
                                  <MenuItem
                                    onClick={() => {
                                      setOpenStateEvent({
                                        type: eventType,
                                        stateKey,
                                      });
                                    }}
                                    key={stateKey}
                                    variant="Surface"
                                    fill="None"
                                    size="300"
                                    radii="0"
                                    after={<Icon size="50" src={Icons.ChevronRight} />}
                                  >
                                    <Box grow="Yes">
                                      <Text size="T200" truncate>
                                        {stateKey ? `"${stateKey}"` : t('Pages.manage.default_key')}
                                      </Text>
                                    </Box>
                                  </MenuItem>
                                ))}
                            </div>
                          )}
                        </Box>
                      );
                    })}
                </CutoutCard>
              </Box>
            )}
          </SequenceCard>
          <SequenceCard
            className={SequenceCardStyle}
            variant="SurfaceVariant"
            direction="Column"
            gap="400"
          >
            <SettingTile
              title={t('Pages.settings.account_data')}
              description={t('Pages.manage.account_data_hint')}
              after={
                <Button
                  onClick={() => setExpandAccountData(!expandAccountData)}
                  variant="Primary"
                  fill="Soft"
                  size="300"
                  radii="300"
                  before={
                    <Icon
                      src={expandAccountData ? Icons.ChevronTop : Icons.ChevronBottom}
                      size="100"
                      filled
                    />
                  }
                >
                  <Text size="B300">
                    {expandAccountData ? t('Pages.settings.hide') : t('Pages.settings.show')}
                  </Text>
                </Button>
              }
            />
            {expandAccountData && (
              <Box direction="Column" gap="100">
                <Box justifyContent="SpaceBetween">
                  <Text size="L400">{t('Pages.manage.events')}</Text>
                  <Text size="L400">{t('Pages.manage.total', { count: accountData.size })}</Text>
                </Box>
                <CutoutCard>
                  <MenuItem
                    variant="Surface"
                    fill="None"
                    size="300"
                    radii="0"
                    before={<Icon size="50" src={Icons.Plus} />}
                    onClick={() => setAccountDataType(null)}
                  >
                    <Box grow="Yes">
                      <Text size="T200" truncate>
                        {t('Pages.settings.account_data_new')}
                      </Text>
                    </Box>
                  </MenuItem>
                  {Array.from(accountData.keys())
                    .sort()
                    .map((type) => (
                      <MenuItem
                        key={type}
                        variant="Surface"
                        fill="None"
                        size="300"
                        radii="0"
                        after={<Icon size="50" src={Icons.ChevronRight} />}
                        onClick={() => setAccountDataType(type)}
                      >
                        <Box grow="Yes">
                          <Text size="T200" truncate>
                            {type}
                          </Text>
                        </Box>
                      </MenuItem>
                    ))}
                </CutoutCard>
              </Box>
            )}
          </SequenceCard>
        </Box>
      )}
    </SettingsPage>
  );
}
