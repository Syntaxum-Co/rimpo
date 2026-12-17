import React, { Fragment, ReactNode } from 'react';

const MARK = '\u0001';

/** A placeholder to pass to `t()` in place of a value that has to stay a React node. */
export const slot = (name: string): string => `${MARK}${name}${MARK}`;

/**
 * Puts React nodes into a translated sentence made with `slot()` values, so each language
 * keeps its own word order while names stay bold and never pass through the translator as
 * markup.
 */
export const fillSlots = (text: string, slots: Record<string, ReactNode>): ReactNode =>
  text.split(MARK).map((part, index) => {
    // Odd parts sit between two marks: they name a slot.
    const key = `${index}-${part}`;
    if (index % 2 === 1 && part in slots) return <Fragment key={key}>{slots[part]}</Fragment>;
    return part ? <Fragment key={key}>{part}</Fragment> : null;
  });
