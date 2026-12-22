import { describe, expect, it } from 'vitest';
import {
  buildPollEnd,
  buildPollStart,
  buildVote,
  isPollContent,
  Poll,
  pollPreview,
  pollText,
  readPoll,
  readVote,
} from './pollContent';

const START = 'org.matrix.msc3381.poll.start';
const TEXT = 'org.matrix.msc1767.text';

/** As Element sends one. */
const element = (change: Record<string, unknown> = {}) => ({
  [TEXT]: 'Lunch?\n1. Pizza\n2. Sushi',
  [START]: {
    kind: 'org.matrix.msc3381.poll.disclosed',
    max_selections: 1,
    question: { [TEXT]: 'Lunch?', body: 'Lunch?', msgtype: 'm.text' },
    answers: [
      { id: 'a', [TEXT]: 'Pizza' },
      { id: 'b', [TEXT]: 'Sushi' },
    ],
    ...change,
  },
});

/** As in the merged specification. */
const stable = {
  'm.text': [{ body: 'Lunch?\n1. Pizza\n2. Sushi' }],
  'm.poll': {
    kind: 'm.disclosed',
    max_selections: 2,
    question: { 'm.text': [{ mimetype: 'text/html', body: '<b>no</b>' }, { body: 'Lunch?' }] },
    answers: [
      { 'm.id': 'a', 'm.text': [{ body: 'Pizza' }] },
      { 'm.id': 'b', 'm.text': [{ body: 'Sushi' }] },
    ],
  },
};

const options = [
  { id: 'a', text: 'Pizza' },
  { id: 'b', text: 'Sushi' },
];

describe('readPoll', () => {
  it('reads what Element sends', () => {
    expect(readPoll(element())).toEqual({
      question: 'Lunch?',
      options,
      maxSelections: 1,
      hidden: false,
      stable: false,
    });
  });

  it('reads the merged form', () => {
    expect(readPoll(stable)).toEqual({
      question: 'Lunch?',
      options,
      maxSelections: 2,
      hidden: false,
      stable: true,
    });
  });

  it('hides the results of every kind it does not know to be open', () => {
    [
      'org.matrix.msc3381.poll.undisclosed',
      'm.undisclosed',
      'com.example.odd',
      undefined,
      3,
    ].forEach((kind) => expect(readPoll(element({ kind }))?.hidden).toBe(true));
  });

  it('defaults to one choice, and never allows more than there are options', () => {
    expect(readPoll(element({ max_selections: undefined }))?.maxSelections).toBe(1);
    expect(readPoll(element({ max_selections: 9 }))?.maxSelections).toBe(2);
  });

  it.each([
    ['no question', { question: undefined }],
    ['a question of the wrong type', { question: { [TEXT]: { a: 1 } } }],
    ['a blank question', { question: { [TEXT]: '  ' } }],
    ['no options', { answers: [] }],
    ['options that are not a list', { answers: { length: 2 } }],
    [
      'too many options',
      { answers: Array.from({ length: 21 }, (_, i) => ({ id: `${i}`, [TEXT]: `${i}` })) },
    ],
    [
      'a repeated ID',
      {
        answers: [
          { id: 'a', [TEXT]: 'x' },
          { id: 'a', [TEXT]: 'y' },
        ],
      },
    ],
    ['an option without ID', { answers: [{ [TEXT]: 'x' }, { id: 'b', [TEXT]: 'y' }] }],
    [
      'an ID of the wrong type',
      {
        answers: [
          { id: 1, [TEXT]: 'x' },
          { id: 'b', [TEXT]: 'y' },
        ],
      },
    ],
    ['an option without text', { answers: [{ id: 'a' }, { id: 'b', [TEXT]: 'y' }] }],
    ['an option that is null', { answers: [null, { id: 'b', [TEXT]: 'y' }] }],
    ['a limit of the wrong type', { max_selections: '2' }],
    ['a limit of zero', { max_selections: 0 }],
    ['a fractional limit', { max_selections: 1.5 }],
  ])('refuses %s, and still has its text', (_, change) => {
    const content = element(change);
    expect(readPoll(content)).toBeUndefined();
    expect(pollText(content)).toBe('Lunch?\n1. Pizza\n2. Sushi');
    expect(pollPreview(content, 'Poll')).toBe('Lunch?\n1. Pizza\n2. Sushi');
  });

  it('survives content that is no poll at all', () => {
    [{}, { [START]: null }, { [START]: 'x' }, { [START]: [] }].forEach((content) => {
      expect(readPoll(content)).toBeUndefined();
      expect(isPollContent(content)).toBe(false);
      expect(pollPreview(content, 'Poll')).toBeUndefined();
    });
  });
});

describe('readVote', () => {
  const poll = { ...(readPoll(element()) as Poll), maxSelections: 2 };
  const vote = (answers: unknown) =>
    readVote({ 'org.matrix.msc3381.poll.response': { answers } }, poll);

  it('reads both forms', () => {
    expect(vote(['b'])).toEqual(['b']);
    expect(readVote({ 'm.selections': ['a', 'b'] }, poll)).toEqual(['a', 'b']);
  });

  it('is empty when withdrawn, malformed or for an unknown option', () => {
    [[], undefined, 'a', [1], ['a', 'nope']].forEach((answers) =>
      expect(vote(answers)).toEqual([])
    );
  });

  it('keeps only as many as allowed, and counts a repeated one once', () => {
    expect(readVote({ 'm.selections': ['b', 'a'] }, { ...poll, maxSelections: 1 })).toEqual(['b']);
    expect(vote(['a', 'a', 'b'])).toEqual(['a']);
  });
});

describe('what rimpo sends', () => {
  it('is a poll other clients read, with a text for those that do not', () => {
    const { type, content } = buildPollStart({
      question: 'Lunch?',
      options: ['Pizza', 'Sushi', 'Soup'],
      multiple: true,
      hidden: true,
    });
    expect(type).toBe(START);
    expect(content[TEXT]).toBe('Lunch?\n1. Pizza\n2. Sushi\n3. Soup');
    expect(content[START]).toMatchObject({
      kind: 'org.matrix.msc3381.poll.undisclosed',
      max_selections: 3,
      question: { [TEXT]: 'Lunch?' },
      answers: [{ [TEXT]: 'Pizza' }, { [TEXT]: 'Sushi' }, { [TEXT]: 'Soup' }],
    });
    const poll = readPoll(content);
    expect(new Set(poll?.options.map(({ id }) => id)).size).toBe(3);
    expect(poll).toMatchObject({ hidden: true, maxSelections: 3, stable: false });
  });

  const relation = { 'm.relates_to': { rel_type: 'm.reference', event_id: '$poll' } };

  it('answers in the form the poll came in, also to withdraw a vote', () => {
    const poll = readPoll(element()) as Poll;
    const type = 'org.matrix.msc3381.poll.response';
    expect(buildVote(poll, '$poll', ['a'])).toEqual({
      type,
      content: { ...relation, [type]: { answers: ['a'] } },
    });
    expect(buildVote(poll, '$poll', [])).toEqual({
      type,
      content: { ...relation, [type]: { answers: [] } },
    });
    expect(buildVote(readPoll(stable) as Poll, '$poll', ['a'])).toEqual({
      type: 'm.poll.response',
      content: { ...relation, 'm.selections': ['a'] },
    });
  });

  it('ends with a text', () => {
    const type = 'org.matrix.msc3381.poll.end';
    expect(buildPollEnd(readPoll(element()) as Poll, '$poll', 'Done')).toMatchObject({
      type,
      content: { ...relation, [type]: {}, [TEXT]: 'Done' },
    });
    expect(buildPollEnd(readPoll(stable) as Poll, '$poll', 'Done')).toEqual({
      type: 'm.poll.end',
      content: { ...relation, 'm.text': [{ body: 'Done' }] },
    });
  });
});
