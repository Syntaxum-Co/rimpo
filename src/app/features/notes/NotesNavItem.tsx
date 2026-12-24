import React from 'react';
import { Avatar, Box, Spinner, Text } from 'folds';
import { useAtomValue } from 'jotai';
import { useTranslation } from 'react-i18next';
import { NavButton, NavItem, NavItemContent, NavLink } from '../../components/nav';
import { useSelectedRoom } from '../../hooks/router/useSelectedRoom';
import { getDirectRoomPath } from '../../pages/pathUtils';
import { notesRoomIdAtom } from '../../state/notesRoom';
import { NotesFace } from './NotesFace';
import { useOpenNotes } from './useNotes';
import * as css from './notes.css';

/** Desktop: the conversation with oneself, always first in the Direct list. */
export function NotesNavItem() {
  const { t } = useTranslation();
  const notesRoomId = useAtomValue(notesRoomIdAtom);
  const selected = useSelectedRoom() === notesRoomId && !!notesRoomId;
  const { open, opening, failed } = useOpenNotes();

  const content = (
    <NavItemContent>
      <Box as="span" grow="Yes" alignItems="Center" gap="200">
        <Avatar size="200" radii="Pill" aria-hidden>
          <NotesFace />
        </Avatar>
        <Box as="span" grow="Yes">
          <Text as="span" size="Inherit" priority="400" truncate>
            {t('SelfChat.title')}
          </Text>
        </Box>
        {opening && (
          <Spinner
            size="100"
            variant="Secondary"
            role="status"
            aria-label={t('SelfChat.opening')}
          />
        )}
      </Box>
    </NavItemContent>
  );

  return (
    <div>
      <NavItem variant="Background" radii="400" aria-selected={selected}>
        {notesRoomId ? (
          <NavLink to={getDirectRoomPath(notesRoomId)}>{content}</NavLink>
        ) : (
          <NavButton type="button" aria-disabled={opening || undefined} onClick={open}>
            {content}
          </NavButton>
        )}
      </NavItem>
      {failed && (
        <p role="alert" className={css.NavError}>
          {t('SelfChat.failed')}
        </p>
      )}
    </div>
  );
}
