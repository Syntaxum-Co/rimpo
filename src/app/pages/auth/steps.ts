import { getLoginPath, getRegisterPath } from '../pathUtils';

/** The sign-in steps; `step` lives in the query string so each survives a reload. */
export type AuthStep = 'server' | 'choose' | 'login' | 'register' | 'reset';

export const STEP_PARAM = 'step';

export const parseStep = (value: string | null): AuthStep | undefined =>
  value === 'server' || value === 'choose' || value === 'login' ? value : undefined;

export const getAuthStepPath = (server: string | undefined, step: AuthStep): string => {
  if (step === 'register') return getRegisterPath(server);
  return `${getLoginPath(server)}?${STEP_PARAM}=${step}`;
};
