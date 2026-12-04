import { createContext, useContext } from 'react';
import { AuthStep } from './steps';

export type AuthStepContextValue = {
  goTo: (step: AuthStep) => void;
  /** Undefined when the client only allows one server. */
  changeServer?: () => void;
};

const AuthStepContext = createContext<AuthStepContextValue | null>(null);

export const AuthStepContextProvider = AuthStepContext.Provider;

export const useAuthStep = (): AuthStepContextValue | null => useContext(AuthStepContext);
