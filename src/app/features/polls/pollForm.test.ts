import { describe, expect, it } from 'vitest';
import { checkForm, EMPTY_FORM, hasErrors, tidyOptions, toDraft, writeOption } from './pollForm';
import { MAX_OPTION, MAX_OPTIONS, MAX_QUESTION } from './pollContent';

const form = (question: string, options: string[]) => ({ ...EMPTY_FORM, question, options });

describe('poll form', () => {
  it('adds an empty option once the last is written in, up to the limit', () => {
    expect(writeOption(['a', ''], 1, 'b')).toEqual(['a', 'b', '']);
    expect(writeOption(['', ''], 0, 'a')).toEqual(['a', '']);
    const full = Array.from({ length: MAX_OPTIONS }, (_, i) => (i ? `${i}` : ''));
    expect(writeOption(full, MAX_OPTIONS - 1, 'last')).toHaveLength(MAX_OPTIONS);
  });

  it('closes the holes left by erased options', () => {
    expect(tidyOptions(['a', '', 'b', ''])).toEqual(['a', 'b', '']);
    expect(tidyOptions(['', '', ''])).toEqual(['', '']);
    expect(tidyOptions(['', 'b', ''])).toEqual(['b', '']);
  });

  it('names each problem at its field', () => {
    const empty = checkForm(EMPTY_FORM);
    expect(empty.question).toBe('empty');
    expect(Array.from(empty.options)).toEqual([[0, 'missing']]);

    const wrong = checkForm(
      form('q'.repeat(MAX_QUESTION + 1), ['Pizza', ' pizza ', 'x'.repeat(MAX_OPTION + 1), ''])
    );
    expect(wrong.question).toBe('long');
    expect(Array.from(wrong.options)).toEqual([
      [1, 'repeated'],
      [2, 'long'],
    ]);
  });

  it('accepts two options, and sends them trimmed', () => {
    const good = form(' Lunch? ', ['Pizza', ' Sushi ', '']);
    expect(hasErrors(checkForm(good))).toBe(false);
    expect(toDraft(good)).toMatchObject({ question: 'Lunch?', options: ['Pizza', 'Sushi'] });
  });
});
