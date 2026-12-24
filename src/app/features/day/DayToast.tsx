import React, { useEffect } from 'react';
import { useAtom, useAtomValue } from 'jotai';
import { useTranslation } from 'react-i18next';
import { dayLayersAtom, dayToastAtom } from './layerState';
import * as css from './Day.css';

const WITH_UNDO_MS = 7000;
const PLAIN_MS = 4000;

/** The words themselves, where `className` puts them. */
export function DayToastText({ className }: { className: string }) {
  const { t } = useTranslation();
  const [toast, setToast] = useAtom(dayToastAtom);
  return (
    <div role="status" className={className}>
      {toast && (
        <div key={toast.id} className={css.Toast} data-day-toast>
          <span className={css.ToastText}>{toast.text}</span>
          {toast.undo && (
            <button
              type="button"
              className={css.ToastUndo}
              onClick={() => {
                toast.undo?.();
                setToast(undefined);
              }}
            >
              {toast.label ?? t('Day.undo')}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** What was just done, and the way to take it back. An open sheet shows it itself. */
export function DayToast() {
  const [toast, setToast] = useAtom(dayToastAtom);
  const covered = useAtomValue(dayLayersAtom).length > 0;
  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(
      () => setToast(undefined),
      toast.undo ? WITH_UNDO_MS : PLAIN_MS
    );
    return () => window.clearTimeout(timer);
  }, [toast, setToast]);
  useEffect(() => () => setToast(undefined), [setToast]);
  return covered ? null : <DayToastText className={css.ToastPlace} />;
}
