import { ReactNode, useCallback, useEffect, useMemo } from 'react';
import { MatrixClient, MatrixError, createClient } from 'matrix-js-sdk';
import { AsyncStatus, useAsyncCallback } from '../hooks/useAsyncCallback';
import { useAutoDiscoveryInfo } from '../hooks/useAutoDiscoveryInfo';
import { promiseFulfilledResult, promiseRejectedResult } from '../utils/common';
import {
  AuthFlows,
  RegisterFlowStatus,
  RegisterFlowsResponse,
  parseRegisterErrResp,
} from '../hooks/useAuthFlows';

/** Login flows and, when the client allows it, the registration flows of a homeserver. */
export const fetchAuthFlows = async (
  mx: MatrixClient,
  allowRegistration: boolean
): Promise<AuthFlows> => {
  const result = await Promise.allSettled([
    mx.loginFlows(),
    allowRegistration ? mx.registerRequest({}) : undefined,
  ]);
  const loginFlows = promiseFulfilledResult(result[0]);
  const registerResp = promiseRejectedResult(result[1]) as MatrixError | undefined;
  let registerFlows: RegisterFlowsResponse = {
    status: allowRegistration
      ? RegisterFlowStatus.InvalidRequest
      : RegisterFlowStatus.RegistrationDisabled,
  };

  if (typeof registerResp === 'object' && registerResp.httpStatus) {
    registerFlows = parseRegisterErrResp(registerResp);
  }

  if (!loginFlows) {
    throw new Error('Missing auth flow!');
  }
  if ('errcode' in loginFlows) {
    throw new Error('Failed to load auth flow!');
  }

  return {
    loginFlows,
    registerFlows,
  };
};

type AuthFlowsLoaderProps = {
  allowRegistration: boolean;
  fallback?: () => ReactNode;
  error?: (err: unknown) => ReactNode;
  children: (authFlows: AuthFlows) => ReactNode;
};
export function AuthFlowsLoader({
  allowRegistration,
  fallback,
  error,
  children,
}: AuthFlowsLoaderProps) {
  const autoDiscoveryInfo = useAutoDiscoveryInfo();
  const baseUrl = autoDiscoveryInfo['m.homeserver'].base_url;

  const mx = useMemo(() => createClient({ baseUrl }), [baseUrl]);

  const [state, load] = useAsyncCallback(
    useCallback(() => fetchAuthFlows(mx, allowRegistration), [mx, allowRegistration])
  );

  useEffect(() => {
    load();
  }, [load]);

  if (state.status === AsyncStatus.Idle || state.status === AsyncStatus.Loading) {
    return fallback?.();
  }

  if (state.status === AsyncStatus.Error) {
    return error?.(state.error);
  }

  return children(state.data);
}
