import React, { Component, ComponentType, lazy, ReactNode, Suspense } from 'react';
import { Box, Button, Text } from 'folds';
import { useTranslation } from 'react-i18next';

type Loader<M> = () => Promise<M>;

function ReloadPrompt() {
  const { t } = useTranslation();
  return (
    <Box grow="Yes" direction="Column" alignItems="Center" justifyContent="Center" gap="300">
      <Text size="T300" align="Center">
        {t('Organisms.LazyScreen.failed')}
      </Text>
      <Button size="300" onClick={() => window.location.reload()}>
        <Text size="B300">{t('Organisms.LazyScreen.reload')}</Text>
      </Button>
    </Box>
  );
}

/**
 * Catches a chunk that failed to load (typically after a deploy replaced the old files) and
 * offers a reload, instead of the router's error page.
 */
class ChunkErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { failed: false };
  }

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  render() {
    const { failed } = this.state;
    const { children } = this.props;
    return failed ? <ReloadPrompt /> : children;
  }
}

/**
 * A component whose code loads on first render, from a module's named export. It brings its own
 * Suspense boundary that renders nothing while the chunk loads, and a reload prompt if the chunk
 * cannot load. `preload()` starts the download ahead of time so a later render does not wait.
 */
export const lazyNamed = <M, K extends keyof M>(load: Loader<M>, name: K) => {
  type Props = M[K] extends ComponentType<infer P> ? P : never;
  let pending: Promise<M> | undefined;
  const preload = (): Promise<M> => {
    pending ??= load().catch((error) => {
      // A failed preload may be tried again by a later preload. React keeps the first result of
      // the lazy component itself, so a failed render stays failed until the page reloads.
      pending = undefined;
      throw error;
    });
    return pending;
  };
  const Lazy = lazy(async () => ({
    default: (await preload())[name] as unknown as ComponentType<object>,
  }));
  function LazyNamed(props: Props) {
    return (
      <ChunkErrorBoundary>
        <Suspense fallback={null}>
          <Lazy {...(props as object)} />
        </Suspense>
      </ChunkErrorBoundary>
    );
  }
  return Object.assign(LazyNamed, { preload });
};
