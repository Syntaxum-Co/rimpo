import React, { ReactNode, useEffect, useState } from 'react';
import classNames from 'classnames';
import { useTranslation } from 'react-i18next';
import rimpoIcon from '../../../../../public/rimpo-icon.svg';
import { authTheme } from '../../../../colors.css';
import { setSystemBars } from '../../../plugins/android/ui';
import { AuthGrid, authGlow } from '../styles.css';
import { resolveColor } from '../../../utils/resolveColor';
import { dropHoverStylesOnTouch } from '../../../utils/touchHover';
import { lockPageZoom } from '../../../utils/pageZoom';
import { StepTransition } from '../StepTransition';
import { AuthStep } from '../steps';
import * as css from './phoneAuth.css';

/** Order of the steps, so going back slides the other way. */
const STEP_ORDER: Record<AuthStep, number> = {
  server: 0,
  choose: 1,
  login: 2,
  register: 2,
  reset: 2,
};

/** Whether the last step change went back, kept from render to render. */
const useStepDirection = (step: AuthStep): boolean => {
  const [state, setState] = useState({ step, back: false });
  if (state.step !== step) {
    const next = { step, back: STEP_ORDER[step] < STEP_ORDER[state.step] };
    setState(next);
    return next.back;
  }
  return state.back;
};

/** Phone wording for main's server step; the screen's headline replaces its title. */
export const usePhoneServerStepProps = (editing: boolean) => {
  const { t } = useTranslation();
  return {
    showHeading: false,
    label: t('Phone.auth.server_label'),
    placeholder: t('Phone.auth.server_placeholder'),
    hint: t('Phone.auth.server_hint'),
    // Opening the keyboard on first launch would hide the screen; editing a server is different.
    autoFocus: editing,
  };
};

type PhoneAuthLayoutProps = {
  step: AuthStep;
  /** Changes whenever the sheet should slide to new content. */
  stepKey: string;
  /** The current step: main's server, choose, login or register content. */
  children: ReactNode;
};

/**
 * Sign-in on phones: the desktop's flat petrol page, but the form sits in a bottom sheet that
 * rides on top of the keyboard instead of a card beside the text, and there is no web footer.
 */
export function PhoneAuthLayout({ step, stepKey, children }: PhoneAuthLayoutProps) {
  const { t } = useTranslation();
  const back = useStepDirection(step);

  // Outside PhoneShell: take the phone insets and tell the activity about the bars.
  useEffect(() => {
    document.body.classList.add('phone-ui');
    dropHoverStylesOnTouch();
    const unlockZoom = lockPageZoom();
    return () => {
      document.body.classList.remove('phone-ui');
      unlockZoom();
    };
  }, []);
  useEffect(() => {
    // The status bar continues the top of the page; the navigation bar sits under the sheet.
    const navColor = resolveColor(css.sheetColor);
    if (navColor)
      setSystemBars({
        navColor,
        navLightIcons: true,
        statusColor: authGlow,
        statusLightIcons: true,
      });
  }, []);

  return (
    <div className={classNames(authTheme, css.screen)} data-testid="phone-auth">
      <div className={AuthGrid} aria-hidden />
      <header className={css.hero}>
        <img className={css.appTile} src={rimpoIcon} alt="" />
        <h1 className={css.headline}>
          <span className={css.headlineText}>{t('Phone.auth.headline')}</span>
        </h1>
        <p className={css.description}>{t('Phone.auth.description')}</p>
      </header>
      <section className={css.sheet} data-testid="phone-auth-sheet">
        <StepTransition stepKey={stepKey} axis="x" back={back}>
          {children}
        </StepTransition>
      </section>
    </div>
  );
}
