import React from 'react';
import { Box, Button, Icon, Text, color } from 'folds';
import { EventStatus, MatrixEvent, Room } from 'matrix-js-sdk';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../../icons';
import { useMatrixClient } from '../../../hooks/useMatrixClient';
import { isPendingStatus } from '../../../hooks/useEventStatus';
import * as css from './styles.css';

type SendStatusProps = {
  room: Room;
  mEvent: MatrixEvent;
  status: EventStatus | null;
};

/**
 * Under a message the server has not accepted yet: a clock while it is being sent, as
 * WhatsApp and Telegram show, or "Not sent" with retry and delete when sending failed.
 * Nothing once the server has it.
 */
export function SendStatus({ room, mEvent, status }: SendStatusProps) {
  const { t } = useTranslation();
  const mx = useMatrixClient();

  if (isPendingStatus(status)) {
    return (
      <Box className={css.SendStatus} alignItems="Center" gap="100" data-send-status="sending">
        <Icon size="50" src={Icons.RecentClock} />
        <Text as="span" size="T200" priority="300">
          {t('Message.send_status.sending')}
        </Text>
      </Box>
    );
  }
  if (status !== EventStatus.NOT_SENT) return null;
  return (
    <Box
      className={css.SendStatus}
      alignItems="Center"
      gap="100"
      wrap="Wrap"
      role="alert"
      data-send-status="failed"
    >
      <Box alignItems="Center" gap="100" style={{ color: color.Critical.Main }}>
        <Icon size="50" src={Icons.Warning} />
        <Text as="span" size="T200">
          {t('Message.send_status.not_sent')}
        </Text>
      </Box>
      <Button
        size="300"
        radii="Pill"
        variant="Critical"
        fill="Soft"
        onClick={() => {
          mx.resendEvent(mEvent, room).catch(() => undefined); // a new failure shows again
        }}
      >
        <Text as="span" size="B300">
          {t('Message.send_status.retry')}
        </Text>
      </Button>
      <Button
        size="300"
        radii="Pill"
        variant="Secondary"
        fill="Soft"
        onClick={() => mx.cancelPendingEvent(mEvent)}
      >
        <Text as="span" size="B300">
          {t('Message.send_status.delete')}
        </Text>
      </Button>
    </Box>
  );
}
