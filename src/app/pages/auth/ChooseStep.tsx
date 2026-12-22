import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { SSOAction, createClient } from 'matrix-js-sdk';
import * as css from './styles.css';
import { ExpiredSessionNotice } from './ExpiredSessionNotice';
import { ServerBlock } from './ServerBlock';
import { useAuthFlows, RegisterFlowStatus } from '../../hooks/useAuthFlows';
import { useParsedLoginFlows } from '../../hooks/useParsedLoginFlows';
import { useAutoDiscoveryInfo } from '../../hooks/useAutoDiscoveryInfo';
import { useAuthServer } from '../../hooks/useAuthServer';
import { usePathWithOrigin } from '../../hooks/usePathWithOrigin';
import { getLoginPath } from '../pathUtils';

type ChooseStepProps = {
  onChangeServer?: () => void;
  onLogin: () => void;
  onRegister: () => void;
};

/** What the server allows: password sign-in, SSO providers and registration. */
export function ChooseStep({ onChangeServer, onLogin, onRegister }: ChooseStepProps) {
  const { t } = useTranslation();
  const server = useAuthServer();
  const discovery = useAutoDiscoveryInfo();
  const baseUrl = discovery['m.homeserver'].base_url;
  const { loginFlows, registerFlows } = useAuthFlows();
  const parsed = useParsedLoginFlows(loginFlows.flows);
  const ssoRedirectUrl = usePathWithOrigin(getLoginPath(server));
  const mx = useMemo(() => createClient({ baseUrl }), [baseUrl]);

  const canRegister = registerFlows.status === RegisterFlowStatus.FlowRequired;
  const providers = parsed.sso ? parsed.sso.identity_providers ?? [{ id: '', name: 'SSO' }] : [];
  const ssoOnly = !parsed.password;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {onChangeServer && (
        <button type="button" className={css.TextButton} onClick={onChangeServer}>
          ← {t('Auth.change_server')}
        </button>
      )}
      <ServerBlock serverName={server} baseUrl={baseUrl} />
      <ExpiredSessionNotice />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {parsed.password && (
          <button type="button" className={css.PrimaryButton} onClick={onLogin}>
            {t('Auth.choose.login')}
          </button>
        )}
        {providers.map((provider) => (
          <a
            key={provider.id || 'sso'}
            className={ssoOnly ? css.PrimaryButton : css.SecondaryButton}
            href={mx.getSsoLoginUrl(
              ssoRedirectUrl,
              'sso',
              provider.id || undefined,
              SSOAction.LOGIN
            )}
          >
            {t('Auth.choose.sso', { provider: provider.name })}
          </a>
        ))}
        {canRegister && (
          <button type="button" className={css.SecondaryButton} onClick={onRegister}>
            {t('Auth.choose.register')}
          </button>
        )}
        {!parsed.password && providers.length === 0 && (
          <p className={css.AuthError} role="alert" style={{ margin: 0, fontSize: 13 }}>
            {t('Auth.choose.unsupported')}
          </p>
        )}
      </div>
      <hr className={css.CardDivider} />
      <p className={css.CardNote}>{t('Auth.choose.data_note')}</p>
    </div>
  );
}
