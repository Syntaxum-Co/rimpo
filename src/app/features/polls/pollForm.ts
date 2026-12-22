import { MAX_OPTION, MAX_OPTIONS, MAX_QUESTION, MIN_OPTIONS, PollDraft } from './pollContent';

/** The form as typed: always ends in an empty option while there is room for another. */
export type PollForm = PollDraft;

export const EMPTY_FORM: PollForm = {
  question: '',
  options: ['', ''],
  multiple: false,
  hidden: false,
};

/** The options with one changed, and a new empty one once the last is written in. */
export const writeOption = (options: string[], index: number, text: string): string[] => {
  const next = options.map((option, at) => (at === index ? text : option));
  if (next[next.length - 1].trim() && next.length < MAX_OPTIONS) next.push('');
  return next;
};

/** Without the options left empty between others, so the list has no holes. */
export const tidyOptions = (options: string[]): string[] => {
  const written = options.filter((option) => option.trim());
  while (written.length < MIN_OPTIONS) written.push('');
  if (written[written.length - 1].trim() && written.length < MAX_OPTIONS) written.push('');
  return written;
};

export type PollFormErrors = {
  question?: 'empty' | 'long';
  /** By position in the form. */
  options: Map<number, 'missing' | 'long' | 'repeated'>;
};

export const checkForm = ({ question, options }: PollForm): PollFormErrors => {
  const errors: PollFormErrors = { options: new Map() };
  if (!question.trim()) errors.question = 'empty';
  else if (question.trim().length > MAX_QUESTION) errors.question = 'long';

  const seen = new Set<string>();
  options.forEach((option, index) => {
    const text = option.trim();
    if (!text) return;
    if (text.length > MAX_OPTION) errors.options.set(index, 'long');
    else if (seen.has(text.toLowerCase())) errors.options.set(index, 'repeated');
    seen.add(text.toLowerCase());
  });
  const written = options.filter((option) => option.trim()).length;
  if (written < MIN_OPTIONS) {
    const empty = options.findIndex((option) => !option.trim());
    errors.options.set(empty, 'missing');
  }
  return errors;
};

export const hasErrors = ({ question, options }: PollFormErrors): boolean =>
  !!question || options.size > 0;

export const toDraft = (form: PollForm): PollDraft => ({
  ...form,
  question: form.question.trim(),
  options: form.options.map((option) => option.trim()).filter(Boolean),
});
