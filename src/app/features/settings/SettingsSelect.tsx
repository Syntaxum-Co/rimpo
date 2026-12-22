import React, { MouseEventHandler, useState } from 'react';
import FocusTrap from 'focus-trap-react';
import { Box, color, config, Icon, Menu, MenuItem, PopOut, RectCords, Spinner, Text } from 'folds';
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
  disabled?: boolean;
};

type SelectButtonProps = {
  /** What is being chosen, for screen readers. */
  label: string;
  value: string;
  expanded: boolean;
  busy?: boolean;
  disabled?: boolean;
  /** The choice differs from what is saved. */
  changed?: boolean;
  onClick: MouseEventHandler<HTMLButtonElement>;
};

/** Shows the current choice and opens its menu. */
export function SelectButton({
  label,
  value,
  expanded,
  busy,
  disabled,
  changed,
  onClick,
}: SelectButtonProps) {
  return (
    <button
      type="button"
      className={css.Select}
      style={changed ? { borderColor: color.Primary.Main } : undefined}
      aria-haspopup="menu"
      aria-expanded={expanded}
      aria-label={`${label}: ${value}`}
      disabled={busy || disabled}
      onClick={onClick}
    >
      <Text as="span" size="T300" truncate>
        {value}
      </Text>
      {busy ? (
        <Spinner variant="Primary" size="100" />
      ) : (
        <Icon size="100" src={Icons.ChevronBottom} />
      )}
    </button>
  );
}

/** The current choice of a setting, and a menu with the others. */
export function SettingsSelect<T extends string>({
  label,
  value,
  options,
  onChange,
  busy,
  disabled,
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
      <SelectButton
        label={label}
        value={current}
        expanded={!!anchor}
        busy={busy}
        disabled={disabled}
        onClick={open}
      />
    </PopOut>
  );
}
