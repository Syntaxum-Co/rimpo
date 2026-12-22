import { describe, expect, it } from 'vitest';
import { MatrixEvent } from 'matrix-js-sdk';
import {
  buildTask,
  buildTaskChange,
  isCalendarDate,
  MAX_TASK_TITLE,
  readTask,
  readTaskChange,
  taskChangeOf,
  taskOf,
  TASK_CHANGE_KEY,
  TASK_KEY,
} from './taskContent';

const ALICE = '@alice:example.org';
const BOB = '@bob:example.org';
const task = (data: object) => ({
  [TASK_KEY]: { version: 1, title: 'Send the plan', owner: BOB, ...data },
});
const change = (data: object) => ({ [TASK_CHANGE_KEY]: { version: 1, ...data } });
const message = (content: object, more: object = {}) =>
  new MatrixEvent({
    type: 'm.room.message',
    event_id: '$e',
    room_id: '!r:example.org',
    sender: ALICE,
    content: { msgtype: 'm.text', body: 'x', ...content },
    ...more,
  });

describe('isCalendarDate', () => {
  it('takes days that exist', () => {
    expect(['2026-12-24', '2028-02-29', '9999-12-31'].every(isCalendarDate)).toBe(true);
  });

  it('refuses anything else', () => {
    const wrong = ['2026-02-30', '2026-13-01', '2026-1-1', '2026-12-24T10:00', '', 20261224, null];
    expect(wrong.some(isCalendarDate)).toBe(false);
  });
});

describe('readTask', () => {
  it('reads a task, and drops what the contract does not know', () => {
    expect(readTask(task({ due: '2026-12-24', source: '$m', extra: 1 }))).toEqual({
      title: 'Send the plan',
      owner: BOB,
      due: '2026-12-24',
      source: '$m',
    });
  });

  it.each([
    ['no key', {}],
    ['a list', { [TASK_KEY]: [] }],
    ['a newer version', task({ version: 2 })],
    ['a version in text', task({ version: '1' })],
    ['a blank title', task({ title: ' \u202e\n ' })],
    ['a title that is no text', task({ title: { a: 1 } })],
    ['an owner that is no user', task({ owner: 'bob' })],
    ['an owner of any length', task({ owner: `@${'b'.repeat(300)}:example.org` })],
    ['a day that does not exist', task({ due: '2026-02-30' })],
    ['a source that is no event', task({ source: 'https://example.org' })],
  ])('refuses %s', (_, content) => {
    expect(readTask(content)).toBeUndefined();
  });

  it('bounds the title by letters, on one line, without marks that turn text around', () => {
    const title = readTask(task({ title: `a\n\u202eb${'😀'.repeat(500)}` }))?.title ?? '';
    expect(title.startsWith('a b😀')).toBe(true);
    expect(Array.from(title)).toHaveLength(MAX_TASK_TITLE);
    expect(title.endsWith('…')).toBe(true);
  });
});

describe('readTaskChange', () => {
  it('reads only the fields that change', () => {
    expect(readTaskChange(change({ done: false }))).toEqual({ done: false });
    expect(readTaskChange(change({ owner: BOB, due: null }))).toEqual({ owner: BOB, due: null });
  });

  it.each([
    ['nothing', {}],
    ['a done that is no boolean', { done: 'yes' }],
    ['one wrong field among right ones', { done: true, owner: 'bob' }],
    ['a wrong date', { due: 'tomorrow' }],
    ['a newer version', { version: 2, done: true }],
  ])('refuses %s', (_, data) => {
    expect(readTaskChange(change(data))).toBeUndefined();
  });
});

describe('messages', () => {
  it('reads a task as it was sent, whatever a later edit says', () => {
    const event = message(task({}));
    event.makeReplaced(
      message(
        {
          'm.new_content': task({ title: 'Other' }),
          'm.relates_to': { rel_type: 'm.replace', event_id: '$e' },
        },
        { event_id: '$edit' }
      )
    );
    expect(taskOf(event)?.title).toBe('Send the plan');
  });

  it('takes no edit, state event or other type for a task', () => {
    const edit = { 'm.relates_to': { rel_type: 'm.replace', event_id: '$other' } };
    expect(taskOf(message({ ...task({}), ...edit }))).toBeUndefined();
    expect(taskOf(message(task({}), { state_key: '' }))).toBeUndefined();
    expect(taskOf(message(task({}), { type: 'm.sticker' }))).toBeUndefined();
  });

  it('takes a change only from a reference to its task', () => {
    const relate = (type: string) =>
      message({
        ...change({ done: true }),
        'm.relates_to': { rel_type: type, event_id: '$t' },
      });
    expect(taskChangeOf(relate('m.reference'))).toEqual({ taskId: '$t', change: { done: true } });
    expect(taskChangeOf(relate('m.thread'))).toBeUndefined();
    expect(taskChangeOf(message(change({ done: true })))).toBeUndefined();
  });
});

describe('writing', () => {
  const words = { lines: ['Task: <b>Bob', 'Owner: Bob', 'Due: Thursday'], ownerName: 'Bob' };
  const facts = { title: '<b>Bob', owner: BOB, due: '2026-12-24', source: '$m' };

  it('writes text for any app, with the owner as a mention and everything else as text', () => {
    const content = buildTask(facts, words, ALICE);
    expect(content.body).toBe('Task: <b>Bob\nOwner: Bob\nDue: Thursday');
    expect(content.formatted_body).toBe(
      `Task: &lt;b&gt;Bob<br>Owner: <a href="https://matrix.to/#/${BOB}">Bob</a><br>Due: Thursday`
    );
    expect(content['m.mentions']).toEqual({ user_ids: [BOB] });
    expect(content['m.relates_to']).toEqual({ 'm.in_reply_to': { event_id: '$m' } });
    expect(readTask(content)).toEqual(facts);
  });

  it('stays in the thread of its message', () => {
    expect(buildTask(facts, words, ALICE, '$root')['m.relates_to']).toMatchObject({
      rel_type: 'm.thread',
      event_id: '$root',
      'm.in_reply_to': { event_id: '$m' },
    });
  });

  it('mentions nobody when people take a task themselves', () => {
    expect(buildTask(facts, words, BOB)['m.mentions']).toEqual({});
    expect(buildTaskChange('$t', { owner: BOB }, words, BOB)).toMatchObject({
      msgtype: 'm.notice',
      'm.mentions': {},
    });
  });

  it('notifies only a new owner', () => {
    expect(buildTaskChange('$t', { done: true }, { lines: ['Done'] }, ALICE)).toMatchObject({
      msgtype: 'm.notice',
      'm.mentions': {},
    });
    expect(buildTaskChange('$t', { owner: BOB }, words, ALICE)).toMatchObject({
      msgtype: 'm.text',
      'm.mentions': { user_ids: [BOB] },
    });
  });
});
