import React, { ReactNode } from 'react';
import { Box, Icon, IconButton, Scroll, Text, Tooltip, TooltipProvider } from 'folds';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../icons';
import { Page, PageContent, PageHeader } from '../../components/page';
import * as css from './styles.css';

type SettingsPageProps = {
  title: string;
  requestClose: () => void;
  children: ReactNode;
};

/** One settings section on desktop: its title, a way out, and its groups. */
export function SettingsPage({ title, requestClose, children }: SettingsPageProps) {
  const { t } = useTranslation();
  return (
    <Page>
      <PageHeader outlined={false}>
        <Box grow="Yes" gap="200">
          <Box grow="Yes" alignItems="Center" gap="200">
            <Text as="h1" size="H3" truncate>
              {title}
            </Text>
          </Box>
          <Box shrink="No">
            <TooltipProvider
              position="Bottom"
              align="End"
              tooltip={
                <Tooltip>
                  <Text>{t('Pages.settings.close')}</Text>
                </Tooltip>
              }
            >
              {(triggerRef) => (
                <IconButton
                  ref={triggerRef}
                  onClick={requestClose}
                  variant="Surface"
                  aria-label={t('Pages.settings.close')}
                >
                  <Icon src={Icons.Cross} />
                </IconButton>
              )}
            </TooltipProvider>
          </Box>
        </Box>
      </PageHeader>
      <Box grow="Yes">
        <Scroll hideTrack visibility="Hover">
          <PageContent>
            <Box className={css.Content} direction="Column" gap="700">
              {children}
            </Box>
          </PageContent>
        </Scroll>
      </Box>
    </Page>
  );
}
