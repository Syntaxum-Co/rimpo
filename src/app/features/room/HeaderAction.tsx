import React, { ComponentPropsWithoutRef } from 'react';
import { Icon, IconSrc, Text, Tooltip, TooltipProvider } from 'folds';
import { millify } from '../../plugins/millify';
import * as css from './RoomViewHeader.css';

type HeaderActionProps = Omit<ComponentPropsWithoutRef<'button'>, 'children'> & {
  icon: IconSrc;
  /** The accessible name and, unless `tooltip` says more, the tooltip. */
  label: string;
  tooltip?: string;
  /** Shown beside the icon while there is something to count. */
  count?: number;
  active?: boolean;
  align?: 'Center' | 'End';
};

/** A room header button: an icon, with how many there are of what it opens. */
export function HeaderAction({
  icon,
  label,
  tooltip,
  count,
  active,
  align = 'Center',
  ...props
}: HeaderActionProps) {
  return (
    <TooltipProvider
      position="Bottom"
      align={align}
      offset={4}
      tooltip={
        <Tooltip>
          <Text size="T300">{tooltip ?? label}</Text>
        </Tooltip>
      }
    >
      {(triggerRef) => (
        <button
          type="button"
          ref={triggerRef as React.RefCallback<HTMLButtonElement>}
          className={css.HeaderAction}
          aria-label={count ? `${label}, ${count}` : label}
          aria-pressed={active}
          {...props}
        >
          <Icon size="300" src={icon} filled={active} />
          {!!count && <span className={css.HeaderCount}>{millify(count)}</span>}
        </button>
      )}
    </TooltipProvider>
  );
}
