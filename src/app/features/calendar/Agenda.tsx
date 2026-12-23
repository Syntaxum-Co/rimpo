import React, { useState } from 'react';
import { Box, Button, Icon, Scroll, Text } from 'folds';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../icons';
import { Page, PageHeader } from '../../components/page';
import { ContainerColor } from '../../styles/ContainerColor.css';
import { AgendaList } from './AgendaList';
import { useCalendarsOffered } from './useCalendars';

/** Desktop: the person's next days. */
export function Agenda() {
  const { t } = useTranslation();
  const [managing, setManaging] = useState(false);
  const offered = useCalendarsOffered();
  return (
    <Page>
      <PageHeader className={ContainerColor({ variant: 'Surface' })}>
        <Box grow="Yes" alignItems="Center" gap="200">
          <Icon size="300" src={Icons.Calendar} />
          <Text as="h1" size="H4" truncate>
            {t('Calendar.title')}
          </Text>
        </Box>
        {offered && (
          <Button
            size="300"
            radii="300"
            variant="Secondary"
            fill="None"
            onClick={() => setManaging(true)}
          >
            <Text as="span" size="B300">
              {t('Calendar.manage')}
            </Text>
          </Button>
        )}
      </PageHeader>
      <Box grow="Yes">
        <Scroll hideTrack visibility="Hover">
          <AgendaList managing={managing} onManage={setManaging} />
        </Scroll>
      </Box>
    </Page>
  );
}
