import React from 'react';
import { useTranslation } from 'react-i18next';
import { Box, Text, Scroll } from 'folds';
import { Page, PageContent, PageContentCenter, PageHeroSection } from '../../../components/page';
import { CreateSpaceForm } from '../../../features/create-space';
import { useRoomNavigate } from '../../../hooks/useRoomNavigate';
import { TopWash } from '../../../styles/Wash.css';

export function Create() {
  const { t } = useTranslation();
  const { navigateSpace } = useRoomNavigate();

  return (
    <Page className={TopWash}>
      <Box grow="Yes">
        <Scroll hideTrack visibility="Hover">
          <PageContent>
            <PageContentCenter>
              <PageHeroSection>
                <Box direction="Column" gap="700">
                  <Box direction="Column" gap="100">
                    <Text as="h1" size="H2">
                      {t('Phone.create.create_space')}
                    </Text>
                    <Text size="T300" priority="300">
                      {t('Pages.create.space_hint')}
                    </Text>
                  </Box>
                  <CreateSpaceForm onCreate={navigateSpace} />
                </Box>
              </PageHeroSection>
            </PageContentCenter>
          </PageContent>
        </Scroll>
      </Box>
    </Page>
  );
}
