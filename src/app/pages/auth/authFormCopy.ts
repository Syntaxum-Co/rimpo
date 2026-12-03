import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { ScreenSize, useScreenSizeContext } from '../../hooks/useScreenSize';

/** The words of the password login and register forms. */
export type AuthFormCopy = {
  /** Phones translate everything and never show the server's own error text. */
  isPhone: boolean;
  hintTitle: string;
  hintUsername: string;
  hintMatrixId: string;
  hintEmail: string;
  username: string;
  password: string;
  confirmPassword: string;
  forgotPassword: string;
  /** The login button. Its English name stays "Login": tests find the button by it. */
  login: string;
  register: string;
  token: string;
  tokenOptional: string;
  email: string;
  emailOptional: string;
  termsBefore: string;
  termsLink: string;
  termsAfter: string;
  loginServerNotAllowed: string;
  loginInvalidServer: string;
  loginForbidden: string;
  loginDeactivated: string;
  loginInvalidRequest: string;
  loginRateLimited: string;
  loginUnknown: string;
  userTaken: string;
  userInvalid: string;
  userExclusive: string;
  passwordWeak: string;
  passwordShort: string;
  registerRateLimited: string;
  registerForbidden: string;
  registerInvalidRequest: string;
  registerUnknown: string;
};

/** Wider screens keep main's wording, word for word. */
const DESKTOP: AuthFormCopy = {
  isPhone: false,
  hintTitle: 'Hint',
  hintUsername: 'Username:',
  hintMatrixId: 'Matrix ID:',
  hintEmail: 'Email:',
  username: 'Username',
  password: 'Password',
  confirmPassword: 'Confirm Password',
  forgotPassword: 'Forget Password?',
  login: 'Login',
  register: 'Register',
  token: 'Registration Token',
  tokenOptional: 'Registration Token (Optional)',
  email: 'Email',
  emailOptional: 'Email (Optional)',
  termsBefore: 'I accept server',
  termsLink: 'Terms and Conditions',
  termsAfter: '.',
  loginServerNotAllowed: 'Login with custom server not allowed by your client instance.',
  loginInvalidServer: 'Failed to find your Matrix ID server.',
  loginForbidden: 'Invalid Username or Password.',
  loginDeactivated: 'This account has been deactivated.',
  loginInvalidRequest: 'Failed to login. Part of your request data is invalid.',
  loginRateLimited:
    'Failed to login. Your login request has been rate-limited by server, Please try after some time.',
  loginUnknown: 'Failed to login. Unknown reason.',
  userTaken: 'This username is already taken.',
  userInvalid: 'This username contains invalid characters.',
  userExclusive: 'This username is reserved.',
  passwordWeak: 'Weak Password. Password rejected by server please choosing more strong Password.',
  passwordShort: 'Short Password. Password rejected by server please choosing more long Password.',
  registerRateLimited:
    'Failed to register. Your register request has been rate-limited by server, Please try after some time.',
  registerForbidden: 'Failed to register. The homeserver does not permit registration.',
  registerInvalidRequest: 'Failed to register. Invalid request.',
  registerUnknown: 'Failed to register. Unknown Reason.',
};

/**
 * Copy for the password forms. Phones get translated, plain-language text; wider screens keep
 * main's English so desktop stays as it is upstream.
 */
export const useAuthFormCopy = (): AuthFormCopy => {
  const { t } = useTranslation();
  const isPhone = useScreenSizeContext() === ScreenSize.Mobile;

  return useMemo(() => {
    if (!isPhone) return DESKTOP;
    return {
      isPhone: true,
      hintTitle: t('Phone.auth.form.hint_title'),
      hintUsername: t('Phone.auth.form.hint_username'),
      hintMatrixId: t('Phone.auth.form.hint_full_id'),
      hintEmail: t('Phone.auth.form.hint_email'),
      username: t('Phone.auth.form.username'),
      password: t('Phone.auth.form.password'),
      confirmPassword: t('Phone.auth.form.confirm_password'),
      forgotPassword: t('Phone.auth.form.forgot_password'),
      login: t('Phone.auth.form.login'),
      register: t('Phone.auth.form.register'),
      token: t('Phone.auth.form.token'),
      tokenOptional: t('Phone.auth.form.token_optional'),
      email: t('Phone.auth.form.email'),
      emailOptional: t('Phone.auth.form.email_optional'),
      termsBefore: t('Phone.auth.form.terms_before'),
      termsLink: t('Phone.auth.form.terms_link'),
      termsAfter: t('Phone.auth.form.terms_after'),
      loginServerNotAllowed: t('Phone.auth.form.error_server_not_allowed'),
      loginInvalidServer: t('Phone.auth.form.error_server_not_found'),
      loginForbidden: t('Phone.auth.form.error_wrong_password'),
      loginDeactivated: t('Phone.auth.form.error_deactivated'),
      loginInvalidRequest: t('Phone.auth.form.error_login_invalid'),
      loginRateLimited: t('Phone.auth.form.error_rate_limited'),
      loginUnknown: t('Phone.auth.form.error_login_failed'),
      userTaken: t('Phone.auth.form.error_username_taken'),
      userInvalid: t('Phone.auth.form.error_username_invalid'),
      userExclusive: t('Phone.auth.form.error_username_reserved'),
      passwordWeak: t('Phone.auth.form.error_password_weak'),
      passwordShort: t('Phone.auth.form.error_password_short'),
      registerRateLimited: t('Phone.auth.form.error_rate_limited'),
      registerForbidden: t('Phone.auth.form.error_register_closed'),
      registerInvalidRequest: t('Phone.auth.form.error_register_invalid'),
      registerUnknown: t('Phone.auth.register_failed'),
    };
  }, [isPhone, t]);
};
