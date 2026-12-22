import React from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { Box, Button, Icon, Text, toRem } from 'folds';
import { Icons } from '../../../icons';
import { FadeIn } from '../../../styles/Motion.css';
import { Page } from '../../../components/page';
import { getDirectCreatePath } from '../../pathUtils';
import { useRoomListReady } from '../phone/hooks/useRoomListReady';
import { useDirectRooms } from './useDirectRooms';

/** The pane beside the Direct list while no conversation is open. */
export function DirectHome() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const ready = useRoomListReady();
  const empty = useDirectRooms().length === 0;

  return (
    <Page className={FadeIn}>
      {ready && (
        <Box
          grow="Yes"
          direction="Column"
          alignItems="Center"
          justifyContent="Center"
          gap="400"
          style={{ padding: toRem(24) }}
        >
          <Icon size="600" src={Icons.MessageCircle} />
          <Box direction="Column" alignItems="Center" gap="100" style={{ maxWidth: toRem(360) }}>
            <Text as="h1" size="H4" align="Center">
              {t(empty ? 'Desktop.direct.empty_title' : 'Desktop.shell.direct.pane_title')}
            </Text>
            <Text size="T300" priority="400" align="Center">
              {t(empty ? 'Desktop.direct.empty_text' : 'Desktop.shell.direct.pane_text')}
            </Text>
          </Box>
          {/* With no conversations, the sidebar has the button. */}
          {!empty && (
            <Button
              size="400"
              radii="300"
              variant="Primary"
              before={<Icon size="100" src={Icons.SquarePen} />}
              onClick={() => navigate(getDirectCreatePath())}
            >
              <Text as="span" size="B400">
                {t('Desktop.direct.create')}
              </Text>
            </Button>
          )}
        </Box>
      )}
    </Page>
  );
}
