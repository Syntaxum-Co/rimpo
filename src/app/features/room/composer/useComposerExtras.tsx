import React, { ReactNode, useCallback, useState } from 'react';
import type { IconSrc } from 'folds';
import { IContent, Room } from 'matrix-js-sdk';
import { useStore } from 'jotai';
import { useTranslation } from 'react-i18next';
import { Editor } from 'slate';
import { ReactEditor } from 'slate-react';
import { Icons } from '../../../icons';
import { useMatrixClient } from '../../../hooks/useMatrixClient';
import { useSetting } from '../../../state/hooks/settings';
import { settingsAtom } from '../../../state/settings';
import { mobileOrTablet } from '../../../utils/user-agent';
import { ScheduledStrip } from '../scheduled/ScheduledStrip';
import { ScheduledListPanel } from '../scheduled/ScheduledListPanel';
import { SchedulePanel } from '../scheduled/SchedulePanel';
import { SchedulingNote } from '../scheduled/SchedulingStatus';
import { checkSchedulingSupport, refreshOldScheduled } from '../scheduled/scheduler';
import { TemplatesPanel } from '../templates/TemplatesPanel';
import { appendText, insertText, readEditorText, WrittenText } from './editorText';
import { ComposerDialog, PanelFrame } from './ComposerDialog';

/** Something the composer's menu offers besides files. */
export type ComposerAction = {
  icon: IconSrc;
  label: string;
  /** A short line under the label, when there is something to say. */
  note?: ReactNode;
  onClick: () => void;
};

type ComposerExtrasOptions = {
  editor: Editor;
  room: Room;
  threadRootId?: string;
  /** What is written, as the message it would be sent as. */
  getContent: () => IContent | undefined;
  /** What of the message can't be scheduled, said before a time is chosen. */
  scheduleNote?: string;
  /** Empties the composer, as sending does. */
  onScheduled: () => void;
  /** Phones: the bottom sheet that holds the panels. */
  Sheet?: PanelFrame;
};

type PanelName = 'schedule' | 'scheduled' | 'templates';

/** Scheduled messages and templates in the composer: menu entries, their panels, and a strip. */
export const useComposerExtras = ({
  editor,
  room,
  threadRootId,
  getContent,
  scheduleNote,
  onScheduled,
  Sheet,
}: ComposerExtrasOptions) => {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const store = useStore();
  const [isMarkdown] = useSetting(settingsAtom, 'isMarkdown');
  // It stays after closing, while a sheet slides out; a new number is a new panel.
  const [panel, setPanel] = useState<{ name: PanelName; id: number }>();
  const [open, setOpen] = useState(false);
  const Frame = Sheet ?? ComposerDialog;

  const show = useCallback((name: PanelName) => {
    setPanel((last) => ({ name, id: (last?.id ?? 0) + 1 }));
    setOpen(true);
  }, []);
  const showScheduled = useCallback(() => show('scheduled'), [show]);
  const showTemplates = useCallback(() => show('templates'), [show]);
  const close = useCallback(() => setOpen(false), []);

  const focusEditor = () => {
    // What closes gives focus back first. On phones that would open the keyboard.
    if (!mobileOrTablet()) setTimeout(() => ReactEditor.focus(editor), 100);
  };
  const insertTemplate = (text: WrittenText) => {
    insertText(editor, text, isMarkdown);
    close();
    focusEditor();
  };
  const putBack = (text: WrittenText) => {
    appendText(editor, text, isMarkdown);
    focusEditor();
  };

  const actions: ComposerAction[] = [
    { icon: Icons.Templates, label: t('Room.templates.title'), onClick: showTemplates },
    {
      icon: Icons.Schedule,
      label: t('Room.schedule.title'),
      note: <SchedulingNote room={room} />,
      onClick: () => show('schedule'),
    },
  ];

  let view: ReactNode = null;
  if (panel) {
    const { id } = panel;
    const frame = { Frame, open, onClose: close };
    if (panel.name === 'templates') {
      view = (
        <TemplatesPanel
          key={id}
          {...frame}
          written={() => readEditorText(editor, isMarkdown)}
          onInsert={insertTemplate}
        />
      );
    } else if (panel.name === 'scheduled') {
      view = <ScheduledListPanel key={id} {...frame} room={room} threadRootId={threadRootId} />;
    } else {
      view = (
        <SchedulePanel
          key={id}
          {...frame}
          room={room}
          getContent={getContent}
          note={scheduleNote}
          onScheduled={onScheduled}
        />
      );
    }
  }

  return {
    actions,
    /** Call it as the menu opens: the server may have been set up since the last time. */
    onMenuOpen: () => {
      checkSchedulingSupport(mx, store);
      refreshOldScheduled(mx, store);
    },
    showTemplates,
    strip: (
      <ScheduledStrip
        room={room}
        threadRootId={threadRootId}
        onOpen={showScheduled}
        onPutBack={putBack}
      />
    ),
    panel: view,
  };
};
