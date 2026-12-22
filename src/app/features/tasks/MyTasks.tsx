import React from 'react';
import { Box, Icon, Scroll, Text } from 'folds';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../icons';
import { Page, PageHeader } from '../../components/page';
import { ContainerColor } from '../../styles/ContainerColor.css';
import { MyTaskList } from './MyTaskList';

/** Desktop: the person's open tasks. */
export function MyTasks() {
  const { t } = useTranslation();
  return (
    <Page>
      <PageHeader className={ContainerColor({ variant: 'Surface' })}>
        <Box grow="Yes" alignItems="Center" gap="200">
          <Icon size="300" src={Icons.Tasks} />
          <Text as="h1" size="H4" truncate>
            {t('Tasks.mine')}
          </Text>
        </Box>
      </PageHeader>
      <Box grow="Yes">
        <Scroll hideTrack visibility="Hover">
          <MyTaskList />
        </Scroll>
      </Box>
    </Page>
  );
}
