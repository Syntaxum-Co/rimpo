import React, { ComponentPropsWithoutRef, forwardRef } from 'react';
import { Icon, IconSrc, Text, Tooltip, TooltipProvider } from 'folds';
import classNames from 'classnames';
import * as css from './Composer.css';

type ComposerButtonProps = Omit<ComponentPropsWithoutRef<'button'>, 'children'> & {
  icon: IconSrc;
  /** The accessible name and the tooltip. */
  label: string;
  /** Shows the label beside the icon. */
  text?: string;
  active?: boolean;
};

/** A desktop composer action. Every one looks and answers the same. */
export const ComposerButton = forwardRef<HTMLButtonElement, ComposerButtonProps>(
  ({ icon, label, text, active, className, ...props }, ref) => (
    <TooltipProvider
      position="Top"
      offset={4}
      delay={500}
      tooltip={
        <Tooltip>
          <Text size="T300">{label}</Text>
        </Tooltip>
      }
    >
      {(triggerRef) => (
        <button
          type="button"
          ref={(element) => {
            triggerRef(element);
            if (typeof ref === 'function') ref(element);
            // eslint-disable-next-line no-param-reassign
            else if (ref) ref.current = element;
          }}
          className={classNames(css.ComposerButton, className)}
          aria-label={label}
          aria-pressed={active}
          {...props}
        >
          <Icon size="200" src={icon} filled={active} />
          {text && <span>{text}</span>}
        </button>
      )}
    </TooltipProvider>
  )
);
