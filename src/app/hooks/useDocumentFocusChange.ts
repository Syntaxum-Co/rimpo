import { useEffect } from 'react';
import { appInForeground } from '../utils/dom';

/** The Android app says itself when it leaves the screen: its page keeps the focus. */
const APP_EVENTS = ['rimpo-app-resume', 'rimpo-app-pause'];

/** Whether the person is looking at the app, each time that changes. */
export const useDocumentFocusChange = (onChange: (focus: boolean) => void) => {
  useEffect(() => {
    let localFocus = appInForeground();

    const handleFocus = () => {
      if (appInForeground()) {
        if (localFocus) return;
        localFocus = true;
        onChange(localFocus);
      } else if (localFocus) {
        localFocus = false;
        onChange(localFocus);
      }
    };

    document.addEventListener('focusin', handleFocus);
    document.addEventListener('focusout', handleFocus);
    APP_EVENTS.forEach((event) => window.addEventListener(event, handleFocus));
    return () => {
      APP_EVENTS.forEach((event) => window.removeEventListener(event, handleFocus));
      document.removeEventListener('focusin', handleFocus);
      document.removeEventListener('focusout', handleFocus);
    };
  }, [onChange]);
};
