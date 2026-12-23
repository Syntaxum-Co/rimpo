import { useCallback, useEffect, useState } from 'react';
import { copyToClipboard } from '../../../utils/dom';

const COPIED_MS = 2000;

/** Copies a text, and says so for a moment. */
export const useCopied = (text: string): [boolean, () => void] => {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return undefined;
    const timer = window.setTimeout(() => setCopied(false), COPIED_MS);
    return () => window.clearTimeout(timer);
  }, [copied]);
  const copy = useCallback(() => {
    copyToClipboard(text);
    setCopied(true);
  }, [text]);
  return [copied, copy];
};
