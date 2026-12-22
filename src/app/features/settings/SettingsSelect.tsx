import React, { MouseEventHandler, useState } from 'react';
import FocusTrap from 'focus-trap-react';
import { Box, config, Icon, Menu, MenuItem, PopOut, RectCords, Spinner, Text } from 'folds';
import { Icons } from '../../icons';
import { stopPropagation } from '../../utils/keyboard';
import * as css from './styles.css';

export type SettingsOption<T extends string> = { value: T; label: string };

type SettingsSelectProps<T extends string> = {
  /** What is being chosen, for screen readers. */
  label: string;
  value: T;
  options: SettingsOption<T>[];
  onChange: (value: T) => void;
  busy?: boolean;
};

/** The current choice of a setting, and a menu with the others. */
export function SettingsSelect<T extends string>({
  label,
  value,
  options,
  onChange,
  busy,
}: SettingsSelectProps<T>) {
  const [anchor, setAnchor] = useState<RectCords>();
  const current = options.find((option) => option.value === value)?.label ?? value;

  const open: MouseEventHandler<HTMLButtonElement> = (evt) =>
    setAnchor(evt.currentTarget.getBoundingClientRect());

  return (
    <PopOut
      anchor={anchor}
      offset={5}
      position="Bottom"
      align="End"
      content={
        <FocusTrap
          focusTrapOptions={{
            onDeactivate: () => setAnchor(undefined),
            clickOutsideDeactivates: true,
            isKeyForward: (evt: KeyboardEvent) => evt.key === 'ArrowDown',
            isKeyBackward: (evt: KeyboardEvent) => evt.key === 'ArrowUp',
            escapeDeactivates: stopPropagation,
          }}
        >
          <Menu role="menu" aria-label={label}>
            <Box direction="Column" gap="100" style={{ padding: config.space.S100 }}>
              {options.map((option) => (
                <MenuItem
                  key={option.value}
                  role="menuitemradio"
                  aria-checked={option.value === value}
                  size="300"
                  variant="Surface"
                  radii="300"
                  after={option.value === value ? <Icon size="100" src={Icons.Check} /> : undefined}
                  onClick={() => {
                    setAnchor(undefined);
                    onChange(option.value);
                  }}
                >
                  <Box grow="Yes">
                    <Text size="T300">{option.label}</Text>
                  </Box>
                </MenuItem>
              ))}
            </Box>
          </Menu>
        </FocusTrap>
      }
    >
      <button
        type="button"
        className={css.Select}
        aria-haspopup="menu"
        aria-expanded={!!anchor}
        aria-label={`${label}: ${current}`}
        disabled={busy}
        onClick={open}
      >
        <Text as="span" size="T300" truncate>
          {current}
        </Text>
        {busy ? (
          <Spinner variant="Primary" size="100" />
        ) : (
          <Icon size="100" src={Icons.ChevronBottom} />
        )}
      </button>
    </PopOut>
  );
}
