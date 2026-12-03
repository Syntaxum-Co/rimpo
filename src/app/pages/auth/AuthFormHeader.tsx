import React from 'react';
import { ServerBlock } from './ServerBlock';
import { useAuthServer } from '../../hooks/useAuthServer';
import { useAutoDiscoveryInfo } from '../../hooks/useAutoDiscoveryInfo';
import { useAuthStep } from './AuthStepContext';
import * as css from './styles.css';
import { ScreenSize, useScreenSizeContext } from '../../hooks/useScreenSize';

/** Compact server block on top of the login and register forms. */
export function AuthFormHeader() {
  const server = useAuthServer();
  const discovery = useAutoDiscoveryInfo();
  const authStep = useAuthStep();
  // Phones show the server, with its Change action, in the phone layout instead.
  const isPhone = useScreenSizeContext() === ScreenSize.Mobile;

  if (isPhone) return null;

  return (
    <>
      <ServerBlock
        compact
        serverName={server}
        baseUrl={discovery['m.homeserver'].base_url}
        onChange={authStep?.changeServer}
      />
      <hr className={css.CardDivider} />
    </>
  );
}
