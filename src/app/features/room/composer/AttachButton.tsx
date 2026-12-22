import React, { useState } from 'react';
import FocusTrap from 'focus-trap-react';
import { Box, config, Icon, Menu, MenuItem, PopOut, RectCords, Text } from 'folds';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../../icons';
import { stopPropagation } from '../../../utils/keyboard';
import { IconTurn, RiseIn } from '../../../styles/Motion.css';
import { ComposerButton } from './ComposerButton';

type AttachButtonProps = {
  onFile: () => void;
  /** Left out where a poll can't be sent: the button then goes straight to the files. */
  onPoll?: () => void;
};

/** Desktop: what can be added to the conversation besides text. */
export function AttachButton({ onFile, onPoll }: AttachButtonProps) {
  const { t } = useTranslation();
  const [anchor, setAnchor] = useState<RectCords>();
  if (!onPoll) {
    return (
      <ComposerButton
        icon={Icons.Plus}
        className={IconTurn}
        label={t('Room.composer.attach')}
        onClick={onFile}
      />
    );
  }

  const choose = (action: () => void) => () => {
    setAnchor(undefined);
    action();
  };
  return (
    <PopOut
      anchor={anchor}
      position="Top"
      align="Start"
      offset={8}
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
          <Menu className={RiseIn}>
            <Box direction="Column" gap="100" style={{ padding: config.space.S100, minWidth: 160 }}>
              <MenuItem
                size="300"
                radii="300"
                before={<Icon size="100" src={Icons.File} />}
                onClick={choose(onFile)}
              >
                <Text size="T300">{t('Phone.attach.file')}</Text>
              </MenuItem>
              <MenuItem
                size="300"
                radii="300"
                before={<Icon size="100" src={Icons.Chart} />}
                onClick={choose(onPoll)}
              >
                <Text size="T300">{t('Polls.name')}</Text>
              </MenuItem>
            </Box>
          </Menu>
        </FocusTrap>
      }
    >
      <ComposerButton
        icon={Icons.Plus}
        className={IconTurn}
        label={t('Phone.attach.title')}
        aria-haspopup="menu"
        aria-expanded={!!anchor}
        onClick={(evt) => setAnchor(evt.currentTarget.getBoundingClientRect())}
      />
    </PopOut>
  );
}
