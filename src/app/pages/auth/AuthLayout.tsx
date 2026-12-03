import React, { Suspense, useCallback, useEffect, useRef } from 'react';
import classNames from 'classnames';
import { Box, Scroll, Spinner, Text, color } from 'folds';
import {
  Outlet,
  generatePath,
  matchPath,
  useLocation,
  useNavigate,
  useParams,
} from 'react-router-dom';

import { AuthFooter } from './AuthFooter';
import * as css from './styles.css';
import {
  clientAllowedServer,
  clientDefaultServer,
  useClientConfig,
} from '../../hooks/useClientConfig';
import { AsyncStatus, useAsyncCallback } from '../../hooks/useAsyncCallback';
import { LOGIN_PATH, REGISTER_PATH, RESET_PASSWORD_PATH } from '../paths';
import { AuthBackground, AuthBackgroundHandle } from '../../components/auth-background';
import { authTheme } from '../../../colors.css';
import rimpoIcon from '../../../../public/rimpo-icon.svg';
import { ServerPicker } from './ServerPicker';
import { AutoDiscoveryAction, autoDiscovery } from '../../cs-api';
import { SpecVersionsLoader } from '../../components/SpecVersionsLoader';
import { SpecVersionsProvider } from '../../hooks/useSpecVersions';
import { AutoDiscoveryInfoProvider } from '../../hooks/useAutoDiscoveryInfo';
import { AuthFlowsLoader } from '../../components/AuthFlowsLoader';
import { AuthFlowsProvider } from '../../hooks/useAuthFlows';
import { AuthServerProvider } from '../../hooks/useAuthServer';
import { tryDecodeURIComponent } from '../../utils/dom';

const currentAuthPath = (pathname: string): string => {
  if (matchPath(LOGIN_PATH, pathname)) {
    return LOGIN_PATH;
  }
  if (matchPath(RESET_PASSWORD_PATH, pathname)) {
    return RESET_PASSWORD_PATH;
  }
  if (matchPath(REGISTER_PATH, pathname)) {
    return REGISTER_PATH;
  }
  return LOGIN_PATH;
};

function AuthLayoutLoading({ message }: { message: string }) {
  return (
    <Box justifyContent="Center" alignItems="Center" gap="200">
      <Spinner size="100" variant="Secondary" />
      <Text align="Center" size="T300">
        {message}
      </Text>
    </Box>
  );
}

function AuthLayoutError({ message }: { message: string }) {
  return (
    <Box justifyContent="Center" alignItems="Center" gap="200">
      <Text align="Center" style={{ color: color.Critical.Main }} size="T300">
        {message}
      </Text>
    </Box>
  );
}

function AuthLayoutContent() {
  const navigate = useNavigate();
  const backgroundRef = useRef<AuthBackgroundHandle>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const location = useLocation();
  const { server: urlEncodedServer } = useParams();

  const clientConfig = useClientConfig();

  const defaultServer = clientDefaultServer(clientConfig);
  const requestedServer = urlEncodedServer ? tryDecodeURIComponent(urlEncodedServer) : '';
  let server = requestedServer || defaultServer;

  if (!clientAllowedServer(clientConfig, server)) {
    server = defaultServer;
  }

  const [discoveryState, discoverServer] = useAsyncCallback(
    useCallback(async (serverName: string) => {
      const response = await autoDiscovery(fetch, serverName);
      return {
        serverName,
        response,
      };
    }, [])
  );

  useEffect(() => {
    if (server) discoverServer(server);
  }, [discoverServer, server]);

  useEffect(() => {
    if (requestedServer === server) return;
    const authPath = currentAuthPath(location.pathname);
    navigate(
      {
        pathname: generatePath(authPath, { server: server ? encodeURIComponent(server) : null }),
        search: requestedServer ? '' : location.search,
      },
      { replace: true }
    );
  }, [requestedServer, navigate, location.pathname, location.search, server]);

  const selectServer = useCallback(
    (newServer: string) => {
      if (newServer === server) {
        if (discoveryState.status === AsyncStatus.Loading) return;
        discoverServer(server);
        return;
      }
      navigate(
        generatePath(currentAuthPath(location.pathname), { server: encodeURIComponent(newServer) })
      );
    },
    [navigate, location, discoveryState, server, discoverServer]
  );

  const [autoDiscoveryError, autoDiscoveryInfo] =
    discoveryState.status === AsyncStatus.Success && discoveryState.data.serverName === server
      ? discoveryState.data.response
      : [];
  const showServerPicker =
    clientConfig.allowCustomHomeservers || (clientConfig.homeserverList?.length ?? 0) > 1;

  return (
    <div className={classNames(authTheme, css.AuthLayout)}>
      <AuthBackground ref={backgroundRef} background={css.authColors.page} />
      <Scroll className={css.AuthScroll} visibility="Hover" size="300" hideTrack>
        <main className={css.AuthMain}>
          <div className={css.AuthBrand}>
            <img src={rimpoIcon} width={28} height={28} alt="" />
            <span>rimpo</span>
          </div>
          <Box direction="Column" className={css.AuthCard} ref={cardRef}>
            <Box className={css.AuthCardContent} direction="Column">
              {showServerPicker && (
                <Box direction="Column" gap="100">
                  <Text as="label" htmlFor="workspace-server" size="L400" priority="300">
                    Workspace server
                  </Text>
                  <ServerPicker
                    server={server}
                    serverList={clientConfig.homeserverList ?? []}
                    allowCustomServer={clientConfig.allowCustomHomeservers}
                    onServerChange={selectServer}
                  />
                  {!server && (
                    <Text size="T300">Enter the server address provided by your organization.</Text>
                  )}
                </Box>
              )}
              {!showServerPicker && server && <Text size="T300">Workspace server: {server}</Text>}
              {!showServerPicker && !server && (
                <AuthLayoutError message="No workspace server has been configured. Contact your administrator." />
              )}
              {discoveryState.status === AsyncStatus.Loading && (
                <AuthLayoutLoading message="Looking for homeserver..." />
              )}
              {discoveryState.status === AsyncStatus.Error && (
                <AuthLayoutError message="Failed to find homeserver." />
              )}
              {autoDiscoveryError?.action === AutoDiscoveryAction.FAIL_PROMPT && (
                <AuthLayoutError
                  message={`Failed to connect. Homeserver configuration found with ${autoDiscoveryError.host} appears unusable.`}
                />
              )}
              {autoDiscoveryError?.action === AutoDiscoveryAction.FAIL_ERROR && (
                <AuthLayoutError message="Failed to connect. Homeserver configuration base_url appears invalid." />
              )}
              {discoveryState.status === AsyncStatus.Success && autoDiscoveryInfo && (
                <AuthServerProvider value={discoveryState.data.serverName}>
                  <AutoDiscoveryInfoProvider value={autoDiscoveryInfo}>
                    <SpecVersionsLoader
                      baseUrl={autoDiscoveryInfo['m.homeserver'].base_url}
                      fallback={() => (
                        <AuthLayoutLoading
                          message={`Connecting to ${autoDiscoveryInfo['m.homeserver'].base_url}`}
                        />
                      )}
                      error={() => (
                        <AuthLayoutError message="Failed to connect. Either homeserver is unavailable at this moment or does not exist." />
                      )}
                    >
                      {(specVersions) => (
                        <SpecVersionsProvider value={specVersions}>
                          <AuthFlowsLoader
                            allowRegistration={clientConfig.allowRegistration === true}
                            fallback={() => (
                              <AuthLayoutLoading message="Loading authentication flow..." />
                            )}
                            error={() => (
                              <AuthLayoutError message="Failed to get authentication flow information." />
                            )}
                          >
                            {(authFlows) => (
                              <AuthFlowsProvider value={authFlows}>
                                <Outlet />
                              </AuthFlowsProvider>
                            )}
                          </AuthFlowsLoader>
                        </SpecVersionsProvider>
                      )}
                    </SpecVersionsLoader>
                  </AutoDiscoveryInfoProvider>
                </AuthServerProvider>
              )}
            </Box>
          </Box>
        </main>
      </Scroll>
      <AuthFooter />
    </div>
  );
}

export function AuthLayout() {
  return (
    <Suspense fallback={<div className={classNames(authTheme, css.AuthLayout)} />}>
      <AuthLayoutContent />
    </Suspense>
  );
}
