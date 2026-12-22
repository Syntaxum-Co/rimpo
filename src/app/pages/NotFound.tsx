import React from 'react';
import { Button, Text } from 'folds';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { SplashScreen } from '../components/splash-screen';
import * as css from '../components/splash-screen/SplashScreen.css';
import { getRootPath } from './pathUtils';

/** An address that is no page of the app: the same calm screen on desktop and phones. */
export function NotFound() {
  const { t, ready } = useTranslation(undefined, { useSuspense: false });
  const navigate = useNavigate();
  if (!ready) return null;
  return (
    <SplashScreen>
      <h1 className={css.Title}>{t('Pages.start.not_found')}</h1>
      <p className={css.Description}>{t('Pages.start.not_found_text')}</p>
      <div className={css.Actions}>
        <Button
          className={css.Action}
          variant="Primary"
          radii="400"
          onClick={() => navigate(getRootPath(), { replace: true })}
        >
          <Text as="span" size="B400">
            {t('Pages.start.go_home')}
          </Text>
        </Button>
      </div>
    </SplashScreen>
  );
}
