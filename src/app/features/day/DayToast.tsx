import React, { useEffect } from 'react';
import { useAtom } from 'jotai';
import { useTranslation } from 'react-i18next';
import { dayToastAtom } from './layerState';
import * as css from './Day.css';

const WITH_UNDO_MS = 7000;
const PLAIN_MS = 4000;

/** What was just done, and the way to take it back. */
export function DayToast() {
  const { t } = useTranslation();
  const [toast, setToast] = useAtom(dayToastAtom);
  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(
      () => setToast(undefined),
      toast.undo ? WITH_UNDO_MS : PLAIN_MS
    );
    return () => window.clearTimeout(timer);
  }, [toast, setToast]);
  useEffect(() => () => setToast(undefined), [setToast]);
  return (
    <div role="status">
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
              {t('Day.undo')}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
