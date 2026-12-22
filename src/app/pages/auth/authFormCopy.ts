import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

/** The words of the password login and register forms. */
export type AuthFormCopy = {
  hintTitle: string;
  hintUsername: string;
  hintMatrixId: string;
  hintEmail: string;
  username: string;
  password: string;
  confirmPassword: string;
  forgotPassword: string;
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

/** Copy for the password forms: the same plain, translated words on every width. */
export const useAuthFormCopy = (): AuthFormCopy => {
  const { t } = useTranslation();

  return useMemo(
    () => ({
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
    }),
    [t]
  );
};
