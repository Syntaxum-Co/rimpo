import React, { useCallback, useEffect, useState } from 'react';
import FocusTrap from 'focus-trap-react';
import {
  Dialog,
  Overlay,
  OverlayCenter,
  OverlayBackdrop,
  Header,
  config,
  Box,
  Text,
  IconButton,
  Icon,
  color,
  Button,
  Spinner,
} from 'folds';
import { MatrixError } from 'matrix-js-sdk';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../icons';
import { useMatrixClient } from '../../hooks/useMatrixClient';
import { AsyncStatus, useAsyncCallback } from '../../hooks/useAsyncCallback';
import { stopPropagation } from '../../utils/keyboard';
import { roomsKeptAfterLeaving } from '../../utils/roomFacts';

type LeaveSpacePromptProps = {
  roomId: string;
  onDone: () => void;
  onCancel: () => void;
};
export function LeaveSpacePrompt({ roomId, onDone, onCancel }: LeaveSpacePromptProps) {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  // Read once: the rooms are the same while the prompt is open, and gone from it once left.
  const [{ name, kept }] = useState(() => ({
    name: mx.getRoom(roomId)?.name ?? '',
    kept: roomsKeptAfterLeaving(mx, roomId),
  }));

  const [leaveState, leaveRoom] = useAsyncCallback<void, MatrixError, []>(
    useCallback(async () => {
      await mx.leave(roomId);
    }, [mx, roomId])
  );

  const handleLeave = () => {
    // A failure is shown from the state below.
    leaveRoom().catch(() => undefined);
  };

  useEffect(() => {
    if (leaveState.status === AsyncStatus.Success) {
      onDone();
    }
  }, [leaveState, onDone]);

  return (
    <Overlay open backdrop={<OverlayBackdrop />}>
      <OverlayCenter>
        <FocusTrap
          focusTrapOptions={{
            initialFocus: false,
            onDeactivate: onCancel,
            clickOutsideDeactivates: true,
            escapeDeactivates: stopPropagation,
          }}
        >
          <Dialog variant="Surface">
            <Header
              style={{
                padding: `0 ${config.space.S200} 0 ${config.space.S400}`,
                borderBottomWidth: config.borderWidth.B300,
              }}
              variant="Surface"
              size="500"
            >
              <Box grow="Yes">
                <Text size="H4">{t('RoomFacts.leave_space.title')}</Text>
              </Box>
              <IconButton
                size="300"
                onClick={onCancel}
                radii="300"
                aria-label={t('RoomFacts.leave_space.close')}
              >
                <Icon src={Icons.Cross} />
              </IconButton>
            </Header>
            <Box style={{ padding: config.space.S400 }} direction="Column" gap="400">
              <Box direction="Column" gap="200">
                <Text priority="400">{t('RoomFacts.leave_space.question', { name })}</Text>
                {kept > 0 && (
                  <Text size="T300" priority="300">
                    {t('RoomFacts.leave_space.rooms', { count: kept })}
                  </Text>
                )}
                {leaveState.status === AsyncStatus.Error && (
                  <Text style={{ color: color.Critical.Main }} size="T300">
                    {t('RoomFacts.leave_space.failed')}
                  </Text>
                )}
              </Box>
              <Button
                type="submit"
                variant="Critical"
                onClick={handleLeave}
                before={
                  leaveState.status === AsyncStatus.Loading ? (
                    <Spinner fill="Solid" variant="Critical" size="200" />
                  ) : undefined
                }
                aria-disabled={
                  leaveState.status === AsyncStatus.Loading ||
                  leaveState.status === AsyncStatus.Success
                }
              >
                <Text size="B400">
                  {leaveState.status === AsyncStatus.Loading
                    ? t('RoomFacts.leave_space.leaving')
                    : t('RoomFacts.leave_space.action')}
                </Text>
              </Button>
            </Box>
          </Dialog>
        </FocusTrap>
      </OverlayCenter>
    </Overlay>
  );
}
