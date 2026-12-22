import classNames from 'classnames';
import React, { useCallback, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Box, Scroll, Text } from 'folds';
import { getDirectCreateSearchParams } from '../../pathSearchParam';
import { getDirectRoomPath } from '../../pathUtils';
import { FadeIn } from '../../../styles/Motion.css';
import { Page, PageContent, PageContentCenter, PageHeroSection } from '../../../components/page';
import { CreateChat } from '../../../features/create-chat/CreateChat';
import { useStartChat } from '../../../features/create-chat/useStartChat';
import { TopWash } from '../../../styles/Wash.css';

/** New message: a profile's "Message" opens it with the ID filled in, or the chat you have. */
export function DirectCreate() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { userId } = getDirectCreateSearchParams(searchParams);
  const openRoom = useCallback(
    (roomId: string) => navigate(getDirectRoomPath(roomId), { replace: true }),
    [navigate]
  );
  const startChat = useStartChat(openRoom);
  const existing = userId && startChat.existingRoom(userId);

  useEffect(() => {
    if (existing) openRoom(existing);
  }, [existing, openRoom]);

  return (
    <Page className={classNames(FadeIn, TopWash)}>
      <Box grow="Yes">
        <Scroll hideTrack visibility="Hover">
          <PageContent>
            <PageContentCenter>
              <PageHeroSection>
                <Box direction="Column" gap="600">
                  <Box direction="Column" gap="100">
                    <Text as="h1" size="H2">
                      {t('Desktop.shell.people.title')}
                    </Text>
                    <Text size="T300" priority="400">
                      {t('Desktop.shell.people.text')}
                    </Text>
                  </Box>
                  <CreateChat key={userId} defaultUserId={userId} startChat={startChat} />
                </Box>
              </PageHeroSection>
            </PageContentCenter>
          </PageContent>
        </Scroll>
      </Box>
    </Page>
  );
}
