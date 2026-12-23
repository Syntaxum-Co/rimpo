import React, { useState } from 'react';
import FocusTrap from 'focus-trap-react';
import classNames from 'classnames';
import { Box, Icon, Line, Menu, MenuItem, PopOut, RectCords, Text } from 'folds';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../../icons';
import { stopPropagation } from '../../../utils/keyboard';
import { IconTurn, RiseIn } from '../../../styles/Motion.css';
import * as menuCss from '../message/styles.css';
import type { ComposerAction } from './useComposerExtras';
import { ComposerButton } from './ComposerButton';

type ComposerAddMenuProps = {
  onAttach: () => void;
  /** Writes a poll; left out where one can't be sent. */
  onPoll?: () => void;
  actions: ComposerAction[];
  onOpen: () => void;
};

/** Desktop: the plus button, and what it adds to a message or does with it. */
export function ComposerAddMenu({ onAttach, onPoll, actions, onOpen }: ComposerAddMenuProps) {
  const { t } = useTranslation();
  const [anchor, setAnchor] = useState<RectCords>();
  const close = () => setAnchor(undefined);

  const item = ({ icon, label, note, onClick }: ComposerAction) => (
    <MenuItem
      key={label}
      size="300"
      radii="300"
      after={<Icon size="100" src={icon} />}
      style={{ height: 'auto', minHeight: 32 }}
      onClick={() => {
        close();
        onClick();
      }}
    >
      <Box className={menuCss.MessageMenuItemText} as="span" direction="Column">
        <Text as="span" size="T300">
          {label}
        </Text>
        {note && (
          <Text as="span" size="T200" priority="300">
            {note}
          </Text>
        )}
      </Box>
    </MenuItem>
  );

  return (
    <PopOut
      anchor={anchor}
      position="Top"
      align="Start"
      offset={8}
      content={
        <FocusTrap
          focusTrapOptions={{
            initialFocus: false,
            onDeactivate: close,
            clickOutsideDeactivates: true,
            isKeyForward: (evt: KeyboardEvent) => evt.key === 'ArrowDown',
            isKeyBackward: (evt: KeyboardEvent) => evt.key === 'ArrowUp',
            escapeDeactivates: stopPropagation,
          }}
        >
          <Menu className={classNames(menuCss.MessageMenu, RiseIn)}>
            <Box direction="Column" className={menuCss.MessageMenuGroup}>
              {item({
                icon: Icons.Paperclip,
                label: t('Room.composer.attach'),
                onClick: onAttach,
              })}
              {onPoll && item({ icon: Icons.Chart, label: t('Polls.name'), onClick: onPoll })}
            </Box>
            <Line size="300" />
            <Box direction="Column" className={menuCss.MessageMenuGroup}>
              {actions.map(item)}
            </Box>
          </Menu>
        </FocusTrap>
      }
    >
      <ComposerButton
        icon={Icons.Plus}
        className={IconTurn}
        label={t('Room.extras.add')}
        aria-haspopup="menu"
        aria-expanded={!!anchor}
        onClick={(evt) => {
          onOpen();
          setAnchor(evt.currentTarget.getBoundingClientRect());
        }}
      />
    </PopOut>
  );
}
