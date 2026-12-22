import React, { MouseEventHandler, ReactNode, useState } from 'react';
import FocusTrap from 'focus-trap-react';
import {
  Icon,
  IconButton,
  IconSrc,
  PopOut,
  RectCords,
  Text,
  Tooltip,
  TooltipProvider,
} from 'folds';
import { stopPropagation } from '../../utils/keyboard';

type NavMenuButtonProps = {
  icon: IconSrc;
  label: string;
  /** The menu; call `requestClose` once something in it was chosen. */
  children: (requestClose: () => void) => ReactNode;
};

/** An icon button of a sidebar header that opens a menu under itself. */
export function NavMenuButton({ icon, label, children }: NavMenuButtonProps) {
  const [anchor, setAnchor] = useState<RectCords>();
  const close = () => setAnchor(undefined);

  const handleClick: MouseEventHandler<HTMLButtonElement> = (evt) => {
    const cords = evt.currentTarget.getBoundingClientRect();
    setAnchor((current) => (current ? undefined : cords));
  };

  return (
    <>
      <TooltipProvider
        delay={400}
        position="Bottom"
        tooltip={
          <Tooltip>
            <Text size="T200">{label}</Text>
          </Tooltip>
        }
      >
        {(triggerRef) => (
          <IconButton
            ref={triggerRef}
            size="300"
            radii="300"
            variant="Background"
            aria-label={label}
            aria-haspopup="menu"
            aria-expanded={!!anchor}
            aria-pressed={!!anchor}
            onClick={handleClick}
          >
            <Icon src={icon} size="200" />
          </IconButton>
        )}
      </TooltipProvider>
      <PopOut
        anchor={anchor}
        position="Bottom"
        align="End"
        offset={6}
        content={
          <FocusTrap
            focusTrapOptions={{
              initialFocus: false,
              returnFocusOnDeactivate: false,
              onDeactivate: close,
              clickOutsideDeactivates: true,
              isKeyForward: (evt: KeyboardEvent) => evt.key === 'ArrowDown',
              isKeyBackward: (evt: KeyboardEvent) => evt.key === 'ArrowUp',
              escapeDeactivates: stopPropagation,
            }}
          >
            {children(close)}
          </FocusTrap>
        }
      />
    </>
  );
}

type NavActionButtonProps = {
  icon: IconSrc;
  label: string;
  active?: boolean;
  onClick: () => void;
};

/** An icon button of a sidebar header that goes somewhere. */
export function NavActionButton({ icon, label, active, onClick }: NavActionButtonProps) {
  return (
    <TooltipProvider
      delay={400}
      position="Bottom"
      tooltip={
        <Tooltip>
          <Text size="T200">{label}</Text>
        </Tooltip>
      }
    >
      {(triggerRef) => (
        <IconButton
          ref={triggerRef}
          size="300"
          radii="300"
          variant="Background"
          aria-label={label}
          aria-current={active ? 'page' : undefined}
          aria-pressed={active}
          onClick={onClick}
        >
          <Icon src={icon} size="200" filled={active} />
        </IconButton>
      )}
    </TooltipProvider>
  );
}
