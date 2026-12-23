import { describe, expect, it } from 'vitest';
import { getMessageActions, MESSAGE_ACTIONS, MESSAGE_ACTION_ICONS } from './messageActions';

const facts = {
  own: true,
  redacted: false,
  sent: true,
  inThread: false,
  hasText: true,
  hasFile: true,
  forwardable: true,
  taskable: true,
  hasTranscript: true,
  canReact: true,
  canPin: true,
  canEdit: true,
  canDelete: true,
};

describe('getMessageActions', () => {
  it('keeps one order, and offers report only for others', () => {
    expect(getMessageActions(facts)).toEqual(MESSAGE_ACTIONS.filter((id) => id !== 'report'));
    expect(getMessageActions({ ...facts, own: false, canEdit: false, canDelete: false })).toEqual([
      'react',
      'reply',
      'reply_thread',
      'copy_text',
      'download',
      'forward',
      'save',
      'remind',
      'task',
      'find_tasks',
      'pin',
      'report',
    ]);
  });

  it('offers only what needs no server copy while a message is being sent', () => {
    expect(getMessageActions({ ...facts, sent: false })).toEqual(['copy_text']);
  });

  it('leaves a deleted message to be reported, and nothing else', () => {
    expect(getMessageActions({ ...facts, redacted: true })).toEqual([]);
    expect(getMessageActions({ ...facts, redacted: true, own: false })).toEqual(['report']);
  });

  it('starts no thread from inside one', () => {
    expect(getMessageActions({ ...facts, inThread: true })).not.toContain('reply_thread');
  });

  it('has an icon for every action', () => {
    MESSAGE_ACTIONS.forEach((id) => expect(MESSAGE_ACTION_ICONS[id]).toBeTypeOf('function'));
  });
});
