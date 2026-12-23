import React, { useEffect } from 'react';
import classNames from 'classnames';
import { Icon } from 'folds';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { Icons } from '../../icons';
import { useMatrixClient } from '../../hooks/useMatrixClient';
import { ScreenSize, useScreenSizeContext } from '../../hooks/useScreenSize';
import { usePhoneBack } from '../../pages/client/phone/hooks/usePhoneBack';
import { getDayNotePath, getDayNotesPath } from '../../pages/pathUtils';
import { Notice, SkeletonRows, textButton } from '../../pages/client/phone/chrome';
import { useMinuteNow } from '../../pages/client/phone/hooks/useMinuteNow';
import { useSetting } from '../../state/hooks/settings';
import { settingsAtom } from '../../state/settings';
import { formatTime } from '../calendar/eventWords';
import { NotesKeyNotice } from '../notes/NotesKeyNotice';
import { useOpenNotes } from '../notes/useNotes';
import { useDayToast } from './layerState';
import { changedWords } from './dayWords';
import { NoteEditor } from './NoteEditor';
import { noteExcerpt } from './noteDoc';
import {
  hasUnsavedNotes,
  useNoteActions,
  useNotePages,
  useNoteSession,
  useNoteSnapshot,
} from './useNotePages';
import * as dayCss from './Day.css';
import * as css from './Notes.css';

/** The conversation with oneself: what was kept there before pages, and files. */
function KeptMessages() {
  const { t } = useTranslation();
  const { open, opening, failed } = useOpenNotes();
  return (
    <div className={css.Kept}>
      <button
        type="button"
        className={css.Item}
        aria-disabled={opening || undefined}
        onClick={open}
      >
        <span className={css.ItemTitle}>{t('Day.notes.kept')}</span>
        <span className={classNames(css.ItemText, css.ItemTextWrap)}>
          {opening ? t('Notes.opening') : t('Day.notes.kept_text')}
        </span>
      </button>
      {failed && (
        <p role="alert" className={dayCss.Failed}>
          {t('Notes.failed')}
        </p>
      )}
    </div>
  );
}

/** The person's pages, and the one being written: beside them, or on its own on phones. */
export function NotesView({ noteId }: { noteId?: string }) {
  const { t, i18n } = useTranslation();
  const mx = useMatrixClient();
  const navigate = useNavigate();
  const toast = useDayToast();
  const back = usePhoneBack(getDayNotesPath());
  const phone = useScreenSizeContext() === ScreenSize.Mobile;
  const [hour24Clock] = useSetting(settingsAtom, 'hour24Clock');
  const now = useMinuteNow();
  const { pages, loading, unread, retry } = useNotePages();
  const { remove, write } = useNoteActions();

  // The desktop always has a page open beside the list.
  const shownId = noteId ?? (phone ? undefined : pages[0]?.ref.event_id);
  const page = pages.find(({ ref }) => ref.event_id === shownId);
  const open = useNoteSession(shownId, page);
  const session = open?.session;
  const snapshot = useNoteSnapshot(session);
  const currentId = snapshot?.ref?.event_id;

  // A new page has an address once it is written; one that split in two shows this text.
  useEffect(() => {
    if (currentId && noteId && noteId !== currentId) {
      navigate(getDayNotePath(currentId), { replace: true });
    }
  }, [currentId, noteId, navigate]);

  useEffect(() => {
    const warn = (evt: BeforeUnloadEvent) => {
      if (hasUnsavedNotes(mx)) evt.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [mx]);

  const deletePage = async () => {
    if (!session || !snapshot?.ref) return;
    const { ref, doc } = session.get();
    if (!ref) return;
    if (phone) back();
    else navigate(getDayNotesPath(), { replace: true });
    try {
      await remove(ref);
      toast(t('Day.notes.deleted'), () => {
        write(doc)
          .then((again) => navigate(getDayNotePath(again.event_id)))
          .catch(() => toast(t('Day.failed')));
      });
    } catch {
      toast(t('Day.failed'));
    }
  };

  const missing = !!noteId && noteId !== 'new' && !page && !session && loading === 0;
  const editor = open && (
    <NoteEditor
      key={open.id}
      session={open.session}
      onBack={phone ? back : undefined}
      onDelete={deletePage}
    />
  );
  if (phone && noteId && !missing) {
    return editor || <SkeletonRows count={3} avatar="person" />;
  }

  const empty = pages.length === 0 && loading === 0 && unread === 0;
  const none = (
    <p className={classNames(dayCss.Nothing, css.EmptyText)} data-empty-state>
      <strong className={dayCss.NothingTitle}>{t('Day.notes.none_title')}</strong>
      {t('Day.notes.none_text')}
    </p>
  );
  return (
    <div className={css.Columns} data-day-notes>
      <nav className={css.List} aria-label={t('Day.notes.pages')}>
        {!phone && (
          <div className={css.ListHead}>
            <h1 className={css.ListTitle}>{t('Notes.title')}</h1>
            <button
              type="button"
              className={dayCss.IconButton}
              aria-label={t('Day.notes.new')}
              title={t('Day.notes.new')}
              onClick={() => navigate(getDayNotePath('new'))}
            >
              <Icon size="200" src={Icons.SquarePen} />
            </button>
          </div>
        )}
        {pages.length > 0 && <NotesKeyNotice phone={phone} />}
        {missing && <Notice role="status">{t('Day.notes.missing')}</Notice>}
        {unread > 0 && (
          <Notice
            action={
              <button type="button" className={textButton} onClick={retry}>
                {t('Tasks.retry')}
              </button>
            }
          >
            {t('Day.notes.unread', { count: unread })}
          </Notice>
        )}
        {empty && (phone || noteId === 'new') && none}
        <ul className={css.Items}>
          {pages.map(({ ref, doc, ts }) => (
            <li key={ref.event_id}>
              <Link
                to={getDayNotePath(ref.event_id)}
                replace={!phone}
                className={css.Item}
                aria-current={
                  !phone && ref.event_id === (currentId ?? shownId) ? 'page' : undefined
                }
                data-note={ref.event_id}
              >
                <span className={css.ItemHead}>
                  <span className={css.ItemTitle} dir="auto">
                    {doc.title.trim() || t('Day.notes.untitled')}
                  </span>
                  <span className={css.ItemWhen}>
                    {changedWords(t, i18n.language, ts, now, (each) =>
                      formatTime(each, i18n.language, hour24Clock)
                    )}
                  </span>
                </span>
                <span className={css.ItemText} dir="auto">
                  {noteExcerpt(doc) || t('Day.notes.empty')}
                </span>
              </Link>
            </li>
          ))}
        </ul>
        {loading > 0 && <SkeletonRows count={Math.min(loading, 3)} avatar="person" />}
        <KeptMessages />
      </nav>
      {!phone && (
        <div className={css.Editor}>
          {editor ||
            (empty && (
              <div className={css.Empty}>
                {none}
                <button
                  type="button"
                  className={classNames(dayCss.Button, dayCss.ButtonMain)}
                  onClick={() => navigate(getDayNotePath('new'))}
                >
                  <Icon size="200" src={Icons.Plus} />
                  {t('Day.notes.new')}
                </button>
              </div>
            ))}
        </div>
      )}
    </div>
  );
}
