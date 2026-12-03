import React from 'react';
import { ServerBlock } from './ServerBlock';
import { useAuthServer } from '../../hooks/useAuthServer';
import { useAutoDiscoveryInfo } from '../../hooks/useAutoDiscoveryInfo';
import { useAuthStep } from './AuthStepContext';
import * as css from './styles.css';

/** Compact server block on top of the login and register forms. */
export function AuthFormHeader() {
  const server = useAuthServer();
  const discovery = useAutoDiscoveryInfo();
  const authStep = useAuthStep();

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
