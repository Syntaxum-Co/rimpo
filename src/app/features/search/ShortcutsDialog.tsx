import React from 'react';
import { Box, config, Header, Icon, IconButton, Scroll, Text } from 'folds';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../icons';
import { Modal500 } from '../../components/Modal500';
import { useSetting } from '../../state/hooks/settings';
import { isDesktopApp } from '../../plugins/desktopApp';
import { settingsAtom } from '../../state/settings';
import { Keys } from './Kbd';
import * as css from './search.css';

type Shortcut = { keys: string; label: string };

/** Only shortcuts the app handles; add a row here when you add one. Labels are keys. */
const GENERAL: Shortcut[] = [
  { keys: 'mod+k', label: 'Pages.shortcuts.switcher' },
  { keys: 'mod+/', label: 'Pages.shortcuts.shortcuts' },
];
const CONVERSATION: Shortcut[] = [
  { keys: 'up', label: 'Pages.shortcuts.edit_last' },
  { keys: 'Esc', label: 'Pages.shortcuts.mark_read' },
];
const FORMATTING: Shortcut[] = [
  { keys: 'mod+b', label: 'Pages.shortcuts.bold' },
  { keys: 'mod+i', label: 'Pages.shortcuts.italic' },
  { keys: 'mod+u', label: 'Pages.shortcuts.underline' },
  { keys: 'mod+s', label: 'Pages.shortcuts.strike' },
  { keys: 'mod+[', label: 'Pages.shortcuts.code' },
  { keys: 'mod+h', label: 'Pages.shortcuts.spoiler' },
  { keys: 'mod+1', label: 'Pages.shortcuts.heading' },
  { keys: 'mod+7', label: 'Pages.shortcuts.ordered_list' },
  { keys: 'mod+8', label: 'Pages.shortcuts.list' },
  { keys: "mod+'", label: 'Pages.shortcuts.quote' },
  { keys: 'mod+;', label: 'Pages.shortcuts.code_block' },
];

function ShortcutSection({ title, items }: { title: string; items: Shortcut[] }) {
  const { t } = useTranslation();
  return (
    <Box direction="Column" gap="100">
      <Text as="h2" size="L400">
        {title}
      </Text>
      {items.map((item) => (
        <div key={item.keys + item.label} className={css.ShortcutRow}>
          <Text as="span" size="T300">
            {t(item.label)}
          </Text>
          <Keys hotkey={item.keys} />
        </div>
      ))}
    </Box>
  );
}

const SETTINGS: Shortcut = { keys: 'mod+,', label: 'Pages.shortcuts.settings' };

export function ShortcutsDialog({ requestClose }: { requestClose: () => void }) {
  const { t } = useTranslation();
  const [enterForNewline] = useSetting(settingsAtom, 'enterForNewline');
  const sending: Shortcut[] = [
    { keys: enterForNewline ? 'mod+Enter' : 'Enter', label: 'Pages.shortcuts.send' },
    { keys: enterForNewline ? 'Enter' : 'shift+Enter', label: 'Pages.shortcuts.new_line' },
  ];

  return (
    <Modal500 requestClose={requestClose}>
      <Box grow="Yes" direction="Column" role="dialog" aria-label={t('Pages.shortcuts.title')}>
        <Header size="500" style={{ padding: `0 ${config.space.S200} 0 ${config.space.S400}` }}>
          <Box grow="Yes">
            <Text as="h1" size="H4">
              {t('Pages.shortcuts.title')}
            </Text>
          </Box>
          <IconButton
            autoFocus
            size="300"
            radii="300"
            aria-label={t('Pages.settings.close')}
            onClick={requestClose}
          >
            <Icon src={Icons.Cross} />
          </IconButton>
        </Header>
        <Scroll hideTrack visibility="Hover">
          <Box
            direction="Column"
            gap="500"
            style={{ padding: config.space.S400, paddingTop: config.space.S200 }}
          >
            <ShortcutSection
              title={t('Pages.shortcuts.general')}
              items={isDesktopApp() ? [...GENERAL, SETTINGS] : GENERAL}
            />
            <ShortcutSection
              title={t('Pages.shortcuts.conversation')}
              items={[...sending, ...CONVERSATION]}
            />
            <ShortcutSection title={t('Pages.shortcuts.formatting')} items={FORMATTING} />
          </Box>
        </Scroll>
      </Box>
    </Modal500>
  );
}
