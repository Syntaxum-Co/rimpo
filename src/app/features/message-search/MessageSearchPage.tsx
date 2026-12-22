import React, { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Box, Icon, IconButton, Scroll, Text } from 'folds';
import { Icons } from '../../icons';
import { Page, PageContent, PageContentCenter, PageHeader } from '../../components/page';
import { BackRouteHandler } from '../../components/BackRouteHandler';
import { ScreenSize, useScreenSizeContext } from '../../hooks/useScreenSize';
import { ContainerColor } from '../../styles/ContainerColor.css';
import { MessageSearch } from './MessageSearch';

type MessageSearchPageProps = {
  /** What the "here only" filter is called: Home, or the space's name. */
  scopeName: string;
  rooms: string[];
};

/** Message search as a page, the same from Home and from a space. */
export function MessageSearchPage({ scopeName, rooms }: MessageSearchPageProps) {
  const { t } = useTranslation();
  const scrollRef = useRef<HTMLDivElement>(null);
  const screenSize = useScreenSizeContext();

  return (
    <Page>
      <PageHeader className={ContainerColor({ variant: 'Surface' })}>
        <Box grow="Yes" alignItems="Center" gap="200">
          {screenSize === ScreenSize.Mobile ? (
            <BackRouteHandler>
              {(onBack) => (
                <IconButton onClick={onBack} aria-label={t('Room.thread.back')}>
                  <Icon src={Icons.ArrowLeft} />
                </IconButton>
              )}
            </BackRouteHandler>
          ) : (
            <Icon size="300" src={Icons.Search} />
          )}
          <Text as="h1" size="H4" truncate>
            {t('Room.search.title')}
          </Text>
        </Box>
      </PageHeader>
      <Box style={{ position: 'relative' }} grow="Yes">
        <Scroll ref={scrollRef} hideTrack visibility="Hover">
          <PageContent>
            <PageContentCenter>
              <MessageSearch
                defaultRoomsFilterName={scopeName}
                allowGlobal
                rooms={rooms}
                scrollRef={scrollRef}
              />
            </PageContentCenter>
          </PageContent>
        </Scroll>
      </Box>
    </Page>
  );
}
