import React, { ReactNode, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import classNames from 'classnames';
import {
  generatePath,
  matchPath,
  useLocation,
  useNavigate,
  useOutlet,
  useParams,
} from 'react-router-dom';
import { useTranslation } from 'react-i18next';

import { AuthFooter } from './AuthFooter';
import * as css from './styles.css';
import {
  clientAllowedServer,
  clientDefaultServer,
  useClientConfig,
} from '../../hooks/useClientConfig';
import { LOGIN_PATH, REGISTER_PATH, RESET_PASSWORD_PATH } from '../paths';
import { AuthBackground, AuthBackgroundHandle } from '../../components/auth-background';
import { authTheme } from '../../../colors.css';
import rimpoIcon from '../../../../public/rimpo-icon.svg';
import { SpecVersionsProvider } from '../../hooks/useSpecVersions';
import { AutoDiscoveryInfoProvider } from '../../hooks/useAutoDiscoveryInfo';
import { AuthFlowsProvider } from '../../hooks/useAuthFlows';
import { AuthServerProvider } from '../../hooks/useAuthServer';
import { tryDecodeURIComponent } from '../../utils/dom';
import {
  ResolvedServer,
  ServerResolveError,
  getCachedServer,
  getLastServer,
  isValidServer,
  normalizeServer,
  resolveServer,
  setLastServer,
} from './serverResolve';
import { AuthStep, STEP_PARAM, getAuthStepPath, parseStep } from './steps';
import { ServerStep } from './ServerStep';
import { ChooseStep } from './ChooseStep';
import { StepTransition } from './StepTransition';
import { AuthStepContextProvider } from './AuthStepContext';
import { ScreenSize, useScreenSizeContext } from '../../hooks/useScreenSize';
import { PhoneAuthLayout } from './phone/PhoneAuthLayout';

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

const getStep = (
  pathname: string,
  search: URLSearchParams,
  server: string,
  canPickServer: boolean
): AuthStep => {
  if (matchPath(REGISTER_PATH, pathname)) return 'register';
  if (matchPath(RESET_PASSWORD_PATH, pathname)) return 'reset';
  if (!server) return canPickServer ? 'server' : 'choose';
  const step = parseStep(search.get(STEP_PARAM));
  if (step === 'server' && !canPickServer) return 'choose';
  if (step) return step;
  // SSO comes back to /login with a token, and older links carry a username.
  if (search.has('loginToken') || search.has('username') || search.has('email')) return 'login';
  return 'choose';
};

type ResolveState =
  | { status: 'loading'; server: string }
  | { status: 'error'; server: string; kind: ServerResolveError['kind'] }
  | { status: 'success'; server: string; data: ResolvedServer };

/** Resolves the server in the route, reusing what the server step already loaded. */
const useResolvedServer = (server: string, allowRegistration: boolean, enabled: boolean) => {
  const [state, setState] = useState<ResolveState | undefined>();
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!enabled || !server) return undefined;
    let alive = true;
    const cached = getCachedServer(server, allowRegistration);
    if (cached) {
      setState({ status: 'success', server, data: cached });
      return undefined;
    }
    setState({ status: 'loading', server });
    resolveServer(server, allowRegistration)
      .then((data) => {
        if (alive) setState({ status: 'success', server, data });
      })
      .catch((err) => {
        if (!alive) return;
        const kind = err instanceof ServerResolveError ? err.kind : 'no_response';
        setState({ status: 'error', server, kind });
      });
    return () => {
      alive = false;
    };
  }, [server, allowRegistration, enabled, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  const cached = server ? getCachedServer(server, allowRegistration) : undefined;
  const current: ResolveState | undefined =
    state?.server === server ? state : cached && { status: 'success', server, data: cached };
  return [current, retry] as const;
};

function CardMessage({ children, error }: { children: ReactNode; error?: boolean }) {
  return (
    <div
      className={classNames(css.FieldMessage, error && css.FieldMessageError)}
      style={{ justifyContent: 'center', minHeight: 64 }}
      role={error ? 'alert' : 'status'}
    >
      {children}
    </div>
  );
}

function AuthLayoutContent() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const outlet = useOutlet();
  const { server: urlEncodedServer } = useParams();
  const backgroundRef = useRef<AuthBackgroundHandle>(null);
  const cardRef = useRef<HTMLDivElement>(null);

  const clientConfig = useClientConfig();
  const isPhone = useScreenSizeContext() === ScreenSize.Mobile;
  const [phoneServerError, setPhoneServerError] = useState<string>();
  const serverList = clientConfig.homeserverList ?? [];
  const allowCustomServer = clientConfig.allowCustomHomeservers === true;
  const allowRegistration = clientConfig.allowRegistration === true;
  const canPickServer = allowCustomServer || serverList.length > 1;

  const defaultServer = clientDefaultServer(clientConfig);
  const requestedServer = urlEncodedServer ? tryDecodeURIComponent(urlEncodedServer) : '';
  const lastServer = getLastServer();
  let server =
    requestedServer ||
    (lastServer && clientAllowedServer(clientConfig, lastServer) ? lastServer : '') ||
    defaultServer;
  if (!clientAllowedServer(clientConfig, server)) {
    server = defaultServer;
  }

  // Put the server in the route, as before, so every step survives a reload.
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

  const searchParams = new URLSearchParams(location.search);
  const step = getStep(location.pathname, searchParams, server, canPickServer);
  const [resolved, retry] = useResolvedServer(server, allowRegistration, step !== 'server');

  const goTo = useCallback(
    (nextStep: AuthStep, nextServer = server) => navigate(getAuthStepPath(nextServer, nextStep)),
    [navigate, server]
  );
  const changeServer = useCallback(() => goTo('server'), [goTo]);

  const handleFound = useCallback(() => {
    backgroundRef.current?.pulse(cardRef.current?.getBoundingClientRect());
  }, []);
  const handleServerDone = useCallback(
    (serverName: string) => {
      setLastServer(serverName);
      goTo('choose', serverName);
    },
    [goTo]
  );

  // Phones: the server field lives in the phone layout and leads straight to the login form.
  const handlePhoneServer = useCallback(
    (value: string) => {
      const serverName = normalizeServer(value);
      if (!serverName || !isValidServer(serverName)) {
        setPhoneServerError(
          serverName ? t('Auth.server.error_invalid') : t('Auth.server.error_empty')
        );
        return;
      }
      if (!clientAllowedServer(clientConfig, serverName)) {
        setPhoneServerError(t('Auth.server.error_not_allowed'));
        return;
      }
      setPhoneServerError(undefined);
      setLastServer(serverName);
      goTo('login', serverName);
    },
    [t, clientConfig, goTo]
  );

  let content: ReactNode;
  if (step === 'server' && isPhone) {
    content = null;
  } else if (step === 'server') {
    content = (
      <ServerStep
        initialServer={server}
        serverList={serverList}
        allowCustomServer={allowCustomServer}
        allowRegistration={allowRegistration}
        onFound={handleFound}
        onDone={handleServerDone}
      />
    );
  } else if (!server) {
    content = <CardMessage error>{t('Auth.no_server_configured')}</CardMessage>;
  } else if (!resolved || resolved.status === 'loading') {
    content = (
      <CardMessage>
        <span className={css.AuthSpinner} style={{ width: 14, height: 14 }} aria-hidden />
        {t('Auth.server.searching')}
      </CardMessage>
    );
  } else if (resolved.status === 'error') {
    content = (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <CardMessage error>
          {resolved.kind === 'not_found'
            ? t('Auth.server.error_not_found')
            : t('Auth.server.error_no_response')}
        </CardMessage>
        <button type="button" className={css.PrimaryButton} onClick={retry}>
          {t('Auth.retry')}
        </button>
        {canPickServer && (
          <button type="button" className={css.SecondaryButton} onClick={changeServer}>
            {t('Auth.change_server')}
          </button>
        )}
      </div>
    );
  } else {
    const { data } = resolved;
    content = (
      <AuthServerProvider value={data.serverName}>
        <AutoDiscoveryInfoProvider value={data.discovery}>
          <SpecVersionsProvider value={data.specVersions}>
            <AuthFlowsProvider value={data.authFlows}>
              <AuthStepContextProvider
                value={{ goTo, changeServer: canPickServer ? changeServer : undefined }}
              >
                {step === 'choose' && !isPhone ? (
                  <ChooseStep
                    onChangeServer={canPickServer ? changeServer : undefined}
                    onLogin={() => goTo('login')}
                    onRegister={() => goTo('register')}
                  />
                ) : (
                  outlet
                )}
              </AuthStepContextProvider>
            </AuthFlowsProvider>
          </SpecVersionsProvider>
        </AutoDiscoveryInfoProvider>
      </AuthServerProvider>
    );
  }

  if (isPhone) {
    return (
      <PhoneAuthLayout
        server={server}
        serverList={serverList}
        allowCustomServer={allowCustomServer}
        canChangeServer={canPickServer}
        editingServer={step === 'server'}
        serverError={phoneServerError}
        onEditServer={changeServer}
        onCancelEdit={() => {
          setPhoneServerError(undefined);
          goTo('login');
        }}
        onServerChange={handlePhoneServer}
      >
        {content}
      </PhoneAuthLayout>
    );
  }

  return (
    <div className={classNames(authTheme, css.AuthLayout)}>
      <AuthBackground ref={backgroundRef} background={css.authColors.page} />
      <div className={css.AuthScroll}>
        <main className={css.AuthMain}>
          <div className={css.AuthBrand}>
            <img src={rimpoIcon} width={28} height={28} alt="" />
            <span>rimpo</span>
          </div>
          <div className={css.AuthCard} ref={cardRef}>
            <div className={css.AuthCardContent}>
              <StepTransition stepKey={`${step}|${step === 'server' ? '' : server}`}>
                {content}
              </StepTransition>
            </div>
          </div>
        </main>
      </div>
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
