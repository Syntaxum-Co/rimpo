import React, { useMemo } from 'react';
import { Box, Text, color } from 'folds';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { SSOAction } from 'matrix-js-sdk';
import { RegisterFlowStatus, useAuthFlows } from '../../../hooks/useAuthFlows';
import { useAuthServer } from '../../../hooks/useAuthServer';
import { useParsedLoginFlows } from '../../../hooks/useParsedLoginFlows';
import { PasswordLoginForm } from './PasswordLoginForm';
import { SSOLogin } from '../SSOLogin';
import { TokenLogin } from './TokenLogin';
import { OrDivider } from '../OrDivider';
import { getLoginPath, withSearchParam } from '../../pathUtils';
import { ExpiredSessionNotice, useExpiredUserId } from '../ExpiredSessionNotice';
import { AuthFormHeader } from '../AuthFormHeader';
import { useAuthStep } from '../AuthStepContext';
import * as css from '../styles.css';
import { usePathWithOrigin } from '../../../hooks/usePathWithOrigin';
import { LoginPathSearchParams } from '../../paths';
import { getMxIdLocalPart } from '../../../utils/matrix';
import { useClientConfig } from '../../../hooks/useClientConfig';

const getLoginTokenSearchParam = () => {
  // when using hasRouter query params in existing route
  // gets ignored by react-router, so we need to read it ourself
  // we only need to read loginToken as it's the only param that
  // is provided by external entity. example: SSO login
  const parmas = new URLSearchParams(window.location.search);
  const loginToken = parmas.get('loginToken');
  return loginToken ?? undefined;
};

const useLoginSearchParams = (searchParams: URLSearchParams): LoginPathSearchParams =>
  useMemo(
    () => ({
      username: searchParams.get('username') ?? undefined,
      email: searchParams.get('email') ?? undefined,
      loginToken: searchParams.get('loginToken') ?? undefined,
    }),
    [searchParams]
  );

export function Login() {
  const server = useAuthServer();
  const { t } = useTranslation();
  const { hashRouter } = useClientConfig();
  const { loginFlows, registerFlows } = useAuthFlows();
  const authStep = useAuthStep();
  const expiredUserId = useExpiredUserId();
  const canRegister = registerFlows.status === RegisterFlowStatus.FlowRequired;
  const [searchParams] = useSearchParams();
  const loginSearchParams = useLoginSearchParams(searchParams);
  const ssoRedirectUrl = usePathWithOrigin(getLoginPath(server));
  const loginTokenForHashRouter = getLoginTokenSearchParam();
  const absoluteLoginPath = usePathWithOrigin(getLoginPath(server));

  if (hashRouter?.enabled && loginTokenForHashRouter) {
    window.location.replace(
      withSearchParam(absoluteLoginPath, {
        loginToken: loginTokenForHashRouter,
      })
    );
  }

  const parsedFlows = useParsedLoginFlows(loginFlows.flows);

  return (
    <Box direction="Column" gap="500">
      <AuthFormHeader />
      <ExpiredSessionNotice />
      {parsedFlows.token && loginSearchParams.loginToken && (
        <TokenLogin token={loginSearchParams.loginToken} />
      )}
      {parsedFlows.password && (
        <>
          <PasswordLoginForm
            defaultUsername={
              loginSearchParams.username ?? (expiredUserId && getMxIdLocalPart(expiredUserId))
            }
            defaultEmail={loginSearchParams.email}
          />
          <span data-spacing-node />
          {parsedFlows.sso && <OrDivider />}
        </>
      )}
      {parsedFlows.sso && (
        <>
          <SSOLogin
            providers={parsedFlows.sso.identity_providers}
            redirectUrl={ssoRedirectUrl}
            action={SSOAction.LOGIN}
            saveScreenSpace={parsedFlows.password !== undefined}
          />
          <span data-spacing-node />
        </>
      )}
      {!parsedFlows.password && !parsedFlows.sso && (
        <>
          <Text style={{ color: color.Critical.Main }}>{t('Auth.choose.unsupported')}</Text>
          <span data-spacing-node />
        </>
      )}
      {canRegister ? (
        <Text align="Center" size="T300" className={css.AuthMuted}>
          {t('Auth.login.no_account')}{' '}
          <button
            type="button"
            className={css.InlineLink}
            onClick={() => authStep?.goTo('register')}
          >
            {t('Auth.choose.register')}
          </button>
        </Text>
      ) : (
        <Text align="Center" size="T300" className={css.AuthMuted}>
          {t('Auth.login.need_access')}
        </Text>
      )}
    </Box>
  );
}
