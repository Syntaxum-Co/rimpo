import React, { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import classNames from 'classnames';
import { Icon } from 'folds';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { Icons } from '../../icons';
import { useMatrixClient } from '../../hooks/useMatrixClient';
import { ScreenSize, useScreenSizeContext } from '../../hooks/useScreenSize';
import { usePhoneBack } from '../../pages/client/phone/hooks/usePhoneBack';
import { getDayNotePath, getDayNotesPath } from '../../pages/pathUtils';
import { Notice, SkeletonRows, textButton, TopAppBar } from '../../pages/client/phone/chrome';
import { useMinuteNow } from '../../pages/client/phone/hooks/useMinuteNow';
import { useSetting } from '../../state/hooks/settings';
import { settingsAtom } from '../../state/settings';
import { formatTime } from '../calendar/eventWords';
import { NotesKeyNotice } from '../notes/NotesKeyNotice';
import { useDayToast } from './layerState';
import { changedWords } from './dayWords';
import { isStuck, NoteEditor, noteStateText } from './NoteEditor';
import { NoteDoc, noteExcerpt } from './noteDoc';
import type { NoteStatus } from './noteSession';
import { isBlankNote, newNoteId, removeNote, startNote, takeRemoved } from './openNotes';
import { useNotePages, useNoteSession, useNoteSnapshot, useOpenNotes } from './useNotePages';
import * as dayCss from './Day.css';
import * as css from './Notes.css';

type Item = { id: string; doc: NoteDoc; ts: number; status: NoteStatus };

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
  const { all, ready, removed } = useOpenNotes();
  const client = useQueryClient();

  const openAt = (eventId: string) =>
    all.find(({ session }) => session.get().ref?.event_id === eventId);
  const items: Item[] = [
    // Not on the server, or not in the account's list yet.
    ...all
      .filter((each) => {
        const { ref } = each.session.get();
        return !isBlankNote(each) && !pages.some((page) => page.ref.event_id === ref?.event_id);
      })
      .map(({ id, session: { get } }) => {
        const { ref, doc, status, savedAt } = get();
        return { id: ref?.event_id ?? id, doc, status, ts: savedAt ?? now };
      })
      .reverse(),
    ...pages.map(({ ref, doc, ts }): Item => {
      const id = ref.event_id;
      const writing = openAt(id)?.session.get();
      return { id, ts, doc: writing?.doc ?? doc, status: writing?.status ?? 'saved' };
    }),
  ];

  // The desktop always has a page open beside the list.
  const shownId = noteId ?? (phone ? undefined : items[0]?.id);
  const open = useNoteSession(shownId === 'new' ? undefined : shownId, pages);
  const session = open?.session;
  const snapshot = useNoteSnapshot(session);
  const currentId = snapshot?.ref?.event_id;

  // Each new page has an address of its own, so that another one never opens in its place.
  useEffect(() => {
    if (noteId === 'new') navigate(getDayNotePath(newNoteId()), { replace: true });
  }, [noteId, navigate]);

  // A new page has an address once it is written; one that split in two shows this text.
  useEffect(() => {
    if (currentId && noteId && noteId !== currentId) {
      navigate(getDayNotePath(currentId), { replace: true });
    }
  }, [currentId, noteId, navigate]);

  // Said over the list, since phones close the page's screen with all it shows.
  useEffect(() => {
    if (!removed || (phone && noteId)) return;
    const doc = takeRemoved(mx);
    if (!doc) return;
    toast(t('Day.notes.deleted'), () => {
      const id = newNoteId();
      startNote(mx, client, id, undefined, { doc }).session.save();
      navigate(getDayNotePath(id));
    });
  }, [removed, phone, noteId, mx, client, toast, navigate, t]);

  const deletePage = async () => {
    if (!open) return;
    if (phone) back();
    else navigate(getDayNotesPath(), { replace: true });
    try {
      await removeNote(mx, open);
    } catch {
      toast(t('Day.failed'));
    }
  };

  const missing = !!noteId && noteId !== 'new' && ready && !session && loading === 0;
  const editor = open && (
    <NoteEditor
      key={open.id}
      session={open.session}
      onBack={phone ? back : undefined}
      onDelete={deletePage}
    />
  );
  if (phone && noteId && editor) return editor;

  const empty = items.length === 0 && loading === 0 && unread === 0;
  const none = (
    <p className={classNames(dayCss.Nothing, css.EmptyText)} data-empty-state>
      <strong className={dayCss.NothingTitle}>{t('Day.notes.none_title')}</strong>
      {t('Day.notes.none_text')}
    </p>
  );
  // Over the columns on the desktop, where the list is too narrow for them.
  const notices = (
    <>
      {items.length > 0 && <NotesKeyNotice phone={phone} />}
      {missing && unread === 0 && <Notice role="status">{t('Day.notes.missing')}</Notice>}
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
    </>
  );
  const list = (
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
              onClick={() => navigate(getDayNotePath(newNoteId()))}
            >
              <Icon size="200" src={Icons.SquarePen} />
            </button>
          </div>
        )}
        {phone && notices}
        {empty && (phone || !!noteId) && none}
        <ul className={css.Items}>
          {items.map(({ id, doc, ts, status }) => (
            <li key={id}>
              <Link
                to={getDayNotePath(id)}
                replace={!phone}
                className={css.Item}
                aria-current={!phone && id === (currentId ?? shownId) ? 'page' : undefined}
                data-note={id}
              >
                <span className={css.ItemHead}>
                  <span className={css.ItemTitle} dir="auto">
                    {doc.title.trim() || t('Day.notes.untitled')}
                  </span>
                  <span className={css.ItemWhen}>
                    {status === 'waiting' || status === 'saving'
                      ? t('Day.notes.saving')
                      : changedWords(t, i18n.language, ts, now, (each) =>
                          formatTime(each, i18n.language, hour24Clock)
                        )}
                  </span>
                </span>
                {isStuck(status) ? (
                  <span className={classNames(css.ItemText, css.StateFailed)}>
                    {noteStateText(t, status)}
                  </span>
                ) : (
                  <span className={css.ItemText} dir="auto">
                    {noteExcerpt(doc) || t('Day.notes.empty')}
                  </span>
                )}
              </Link>
            </li>
          ))}
        </ul>
        {loading > 0 && <SkeletonRows count={Math.min(loading, 3)} avatar="person" />}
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
                  onClick={() => navigate(getDayNotePath(newNoteId()))}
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
  if (!phone) {
    return (
      <>
        {notices}
        {list}
      </>
    );
  }
  if (!noteId) return list;
  // A page that is still being read, or that isn't there.
  return (
    <>
      <TopAppBar onBack={back} title={t('Notes.title')} />
      {missing ? list : <SkeletonRows count={3} avatar="person" />}
    </>
  );
}
