import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Box, Button, Text } from 'folds';
import { Icons } from '../../icons';
import { EmptyPage } from '../../components/empty-page';
import { Page } from '../../components/page';
import { getHomePath } from '../../pages/pathUtils';

/** An address that is neither a page nor a room, inside the app: the menu stays in place. */
export function UnknownAddress() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  return (
    <Page>
      <Box grow="Yes" direction="Column" justifyContent="Center">
        <EmptyPage
          icon={Icons.Search}
          title={t('Pages.start.not_found')}
          text={t('Pages.start.not_found_text')}
        >
          <Button
            variant="Primary"
            size="400"
            radii="300"
            onClick={() => navigate(getHomePath(), { replace: true })}
          >
            <Text as="span" size="B400">
              {t('Pages.start.go_home')}
            </Text>
          </Button>
        </EmptyPage>
      </Box>
    </Page>
  );
}
