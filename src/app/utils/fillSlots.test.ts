import { createElement, Fragment, ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { fillSlots, slot } from './fillSlots';

const html = (node: ReactNode) => renderToStaticMarkup(createElement(Fragment, null, node));
const bold = (text: string) => createElement('b', null, text);

describe('fillSlots', () => {
  it('keeps the word order of the translation', () => {
    const de = `${slot('actor')} hat ${slot('target')} eingeladen`;
    expect(html(fillSlots(de, { actor: bold('alice'), target: bold('bob') }))).toBe(
      '<b>alice</b> hat <b>bob</b> eingeladen'
    );
  });

  it('never reads a name as markup', () => {
    const text = `${slot('user')} joined the room`;
    expect(html(fillSlots(text, { user: bold('<i>x</i>') }))).toBe(
      '<b>&lt;i&gt;x&lt;/i&gt;</b> joined the room'
    );
  });
});
