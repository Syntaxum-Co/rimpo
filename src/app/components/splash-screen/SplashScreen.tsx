import React, { ReactNode } from 'react';
import { Button, Spinner, Text } from 'folds';
import { useTranslation } from 'react-i18next';
import rimpoIcon from '../../../../public/rimpo-icon.svg';
import * as css from './SplashScreen.css';

type SplashScreenProps = {
  children: ReactNode;
};
export function SplashScreen({ children }: SplashScreenProps) {
  return (
    <div className={css.SplashScreen}>
      <div className={css.Content}>
        <img className={css.AppTile} src={rimpoIcon} alt="rimpo" />
        {children}
      </div>
    </div>
  );
}

// These screens can render before the translations have loaded, outside any Suspense boundary.
const useEarlyTranslation = () => {
  const { t, ready } = useTranslation(undefined, { useSuspense: false });
  return (key: string): string => (ready ? t(key) : '');
};

const LOADING_KEYS = {
  opening: 'Pages.start.opening',
  connecting: 'Pages.start.connecting',
};

/** The app is on its way: the mark, a spinner and what is happening. */
export function SplashLoading({ stage = 'opening' }: { stage?: keyof typeof LOADING_KEYS }) {
  const t = useEarlyTranslation();
  return (
    <SplashScreen>
      <div className={css.Status} role="status">
        <Spinner variant="Primary" size="200" />
        <span>{t(LOADING_KEYS[stage])}</span>
      </div>
    </SplashScreen>
  );
}

const PROBLEMS = {
  open: { title: 'Pages.start.open_failed', text: 'Pages.start.open_failed_text' },
  server: { title: 'Pages.start.server_failed', text: 'Pages.start.server_failed_text' },
  config: { title: 'Pages.start.config_failed', text: 'Pages.start.config_failed_text' },
  storage: { title: 'Pages.start.storage_failed', text: 'Pages.start.storage_failed_text' },
};

type SplashProblemProps = {
  problem: keyof typeof PROBLEMS;
  onRetry?: () => void;
  /** Goes on without what failed. */
  onContinue?: () => void;
};

/** The app could not start: what happened in plain words, and what to do about it. */
export function SplashProblem({ problem, onRetry, onContinue }: SplashProblemProps) {
  const t = useEarlyTranslation();
  const { title, text } = PROBLEMS[problem];
  return (
    <SplashScreen>
      <div role="alert">
        <h1 className={css.Title}>{t(title)}</h1>
        <p className={css.Description}>{t(text)}</p>
      </div>
      {(onRetry || onContinue) && (
        <div className={css.Actions}>
          {onRetry && (
            <Button className={css.Action} variant="Primary" radii="400" onClick={onRetry}>
              <Text as="span" size="B400">
                {t('Pages.start.retry')}
              </Text>
            </Button>
          )}
          {onContinue && (
            <Button
              className={css.Action}
              variant="Primary"
              fill="None"
              radii="400"
              onClick={onContinue}
            >
              <Text as="span" size="B400">
                {t('Pages.start.continue')}
              </Text>
            </Button>
          )}
        </div>
      )}
    </SplashScreen>
  );
}
