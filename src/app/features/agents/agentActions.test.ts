import { describe, expect, it } from 'vitest';
import { MatrixEvent } from 'matrix-js-sdk';
import {
  AGENT_ACTIONS_KEY,
  AGENT_DECLARATION_EVENT,
  buildAgentAction,
  mergeRoomAgents,
  readAgentActions,
  readAgentDeclaration,
  validActionValue,
} from './agentActions';
import type { RoomAgent } from './agentEvents';

const BOT = '@triage-bot:example.org';

const room = (joined: string[]) => ({
  roomId: '!team:example.org',
  getMember: (userId: string) => (joined.includes(userId) ? { membership: 'join' } : null) as never,
});

const declaration = (content: Record<string, unknown>, sender = BOT, stateKey = BOT) =>
  new MatrixEvent({
    type: AGENT_DECLARATION_EVENT,
    state_key: stateKey,
    sender,
    room_id: '!team:example.org',
    event_id: '$decl',
    content,
  });

describe('readAgentDeclaration', () => {
  it('reads a joined bot declaring itself', () => {
    const agent = readAgentDeclaration(
      declaration({
        version: 1,
        name: ' Triage ',
        e2ee: true,
        provider: 'openrouter',
        files: true,
      }),
      room([BOT])
    );
    expect(agent).toEqual({
      matrixUserId: BOT,
      name: 'Triage',
      roomIds: ['!team:example.org'],
      provider: 'openrouter',
      e2ee: true,
      files: true,
      description: '',
    });
  });

  it('ignores someone declaring another account, a bot that left, other versions', () => {
    const content = { version: 1, name: 'Triage', e2ee: true };
    expect(
      readAgentDeclaration(declaration(content, '@mallory:example.org'), room([BOT]))
    ).toBeUndefined();
    expect(readAgentDeclaration(declaration(content), room([]))).toBeUndefined();
    expect(
      readAgentDeclaration(declaration({ ...content, version: 2 }), room([BOT]))
    ).toBeUndefined();
    expect(readAgentDeclaration(declaration({ version: 1 }), room([BOT]))).toBeUndefined();
  });

  it('treats e2ee as false unless it is exactly true and drops unknown providers', () => {
    const agent = readAgentDeclaration(
      declaration({ version: 1, name: 'Triage', e2ee: 'yes', provider: 'acme' }),
      room([BOT])
    );
    expect(agent?.e2ee).toBe(false);
    expect(agent?.provider).toBeUndefined();
  });
});

describe('readAgentActions', () => {
  const content = (actions: unknown, version: unknown = 1) => ({
    [AGENT_ACTIONS_KEY]: { version, actions },
  });

  it('reads buttons, their style and input', () => {
    expect(
      readAgentActions(
        content([
          { id: 'resolve', label: 'Resolver', style: 'primary' },
          { id: 'deadline', label: 'Prazo', input: { type: 'date', label: 'Novo prazo' } },
        ])
      )
    ).toEqual([
      { id: 'resolve', label: 'Resolver', style: 'primary' },
      {
        id: 'deadline',
        label: 'Prazo',
        style: 'secondary',
        input: { type: 'date', label: 'Novo prazo' },
      },
    ]);
  });

  it('drops malformed entries, duplicates and anything past five', () => {
    const actions = readAgentActions(
      content([
        { id: 'Bad Id', label: 'x' },
        { id: 'ok', label: '' },
        { id: 'a', label: 'A' },
        { id: 'a', label: 'again' },
        { id: 'in', label: 'In', input: { type: 'file', label: 'x' } },
        { id: 'b', label: 'B' },
        { id: 'c', label: 'C' },
        { id: 'd', label: 'D' },
        { id: 'e', label: 'E' },
        { id: 'f', label: 'F' },
      ])
    );
    expect(actions.map(({ id }) => id)).toEqual(['a', 'b', 'c', 'd', 'e']);
  });

  it('gives none for a missing, malformed or other-version block', () => {
    expect(readAgentActions({ body: 'hi' })).toEqual([]);
    expect(readAgentActions(content('nope'))).toEqual([]);
    expect(readAgentActions(content([{ id: 'a', label: 'A' }], 2))).toEqual([]);
    expect(readAgentActions(undefined)).toEqual([]);
  });
});

describe('buildAgentAction', () => {
  it('references the message and trims the value', () => {
    expect(buildAgentAction('$notice', 'deadline', ' 2026-12-20 ')).toEqual({
      version: 1,
      action: 'deadline',
      value: '2026-12-20',
      'm.relates_to': { rel_type: 'm.reference', event_id: '$notice' },
    });
    expect(buildAgentAction('$notice', 'resolve')).not.toHaveProperty('value');
  });
});

describe('validActionValue', () => {
  it('checks dates, Matrix IDs and length', () => {
    expect(validActionValue({ type: 'date', label: 'd' }, '2026-12-20')).toBe(true);
    expect(validActionValue({ type: 'date', label: 'd' }, '20/12/2026')).toBe(false);
    expect(validActionValue({ type: 'user', label: 'u' }, '@ana:example.org')).toBe(true);
    expect(validActionValue({ type: 'user', label: 'u' }, 'ana')).toBe(false);
    expect(validActionValue({ type: 'text', label: 't' }, '  ')).toBe(false);
    expect(validActionValue({ type: 'text', label: 't' }, 'x'.repeat(201))).toBe(false);
  });
});

describe('mergeRoomAgents', () => {
  const listed: RoomAgent = { matrixUserId: '@notes:x', name: 'Notes', roomIds: ['!r'] };
  const bot: RoomAgent = { matrixUserId: BOT, name: 'Triage', roomIds: ['!r'], e2ee: true };
  const plain: RoomAgent = { matrixUserId: '@plain:x', name: 'Plain', roomIds: ['!r'] };

  it('adds declared agents once, after the listed ones', () => {
    expect(mergeRoomAgents([listed], [bot, { ...listed, name: 'Other' }], false)).toEqual([
      listed,
      bot,
    ]);
  });

  it('keeps only agents that handle encryption in an encrypted room', () => {
    expect(mergeRoomAgents([], [bot, plain], true)).toEqual([bot]);
  });
});
