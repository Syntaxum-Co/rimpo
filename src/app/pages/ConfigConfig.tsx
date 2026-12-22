import React, { useEffect } from 'react';
import { SplashLoading, SplashProblem } from '../components/splash-screen';

export function ConfigConfigLoading() {
  return <SplashLoading />;
}

type ConfigConfigErrorProps = {
  error: unknown;
  retry: () => void;
  ignore: () => void;
};
export function ConfigConfigError({ error, retry, ignore }: ConfigConfigErrorProps) {
  useEffect(() => {
    // eslint-disable-next-line no-console
    console.error('Could not load the client configuration.', error);
  }, [error]);
  return <SplashProblem problem="config" onRetry={retry} onContinue={ignore} />;
}
