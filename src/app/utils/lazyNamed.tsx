import React, { ComponentType, lazy, Suspense } from 'react';

type Loader<M> = () => Promise<M>;

/**
 * A component whose code loads on first render, from a module's named export. It brings its own
 * Suspense boundary that renders nothing while the chunk loads. `preload()` starts the download
 * ahead of time so a later render does not wait.
 */
export const lazyNamed = <M, K extends keyof M>(load: Loader<M>, name: K) => {
  type Props = M[K] extends ComponentType<infer P> ? P : never;
  let pending: Promise<M> | undefined;
  const preload = (): Promise<M> => {
    pending ??= load().catch((error) => {
      // Let a later render retry, for example after a network failure on the web.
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
      <Suspense fallback={null}>
        <Lazy {...(props as object)} />
      </Suspense>
    );
  }
  return Object.assign(LazyNamed, { preload });
};
