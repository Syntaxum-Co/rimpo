import { describe, expect, it } from 'vitest';
import type { RoomAgent } from '../agentEvents';
import { AGENT_FILE_KEY, askAboutFile, shownFileName, spreadsheetName } from './fileQuestion';

const agent = (name: string, provider?: RoomAgent['provider']): RoomAgent => ({
  matrixUserId: `@${name}:test`,
  name,
  roomIds: ['!room:test'],
  provider,
  files: true,
});
const file = (content: object) => ({ msgtype: 'm.file', body: 'vendas.csv', ...content });

describe('spreadsheetName', () => {
  it('knows CSV and XLSX files by name or type', () => {
    expect(spreadsheetName(file({}))).toBe('vendas.csv');
    expect(spreadsheetName(file({ body: 'Look', filename: 'A.XLSX' }))).toBe('A.XLSX');
    expect(spreadsheetName(file({ body: 'export', info: { mimetype: 'text/csv' } }))).toBe(
      'export'
    );
  });

  it('leaves out everything else', () => {
    expect(spreadsheetName(undefined)).toBeUndefined();
    expect(spreadsheetName({})).toBeUndefined();
    expect(spreadsheetName(file({ body: 'a.pdf' }))).toBeUndefined();
    expect(spreadsheetName(file({ body: 'a.xls' }))).toBeUndefined();
    expect(spreadsheetName(file({ body: undefined }))).toBeUndefined();
    expect(spreadsheetName({ msgtype: 'm.text', body: 'vendas.csv' })).toBeUndefined();
  });
});

describe('shownFileName', () => {
  it('drops what nobody sees and shortens the middle', () => {
    expect(shownFileName('a\u202Evsc.b\n.csv')).toBe('avsc.b.csv');
    const shown = shownFileName(`${'vendas-'.repeat(20)}2026.csv`);
    expect(shown).toHaveLength(28);
    expect(shown.endsWith('2026.csv')).toBe(true);
  });
});

describe('askAboutFile', () => {
  const reply = {
    msgtype: 'm.text',
    body: '@Notes what is the total?',
    format: 'org.matrix.custom.html',
    formatted_body: '<a>@Notes</a> what is the total?',
    'm.mentions': { user_ids: ['@triage:test', '@bia:test', '@notes:test'] },
    'm.relates_to': { 'm.in_reply_to': { event_id: '$file' } },
  };

  it('confirms the provider, names the file and asks one agent', () => {
    const notes = agent('notes', 'anthropic');
    expect(askAboutFile(reply, '$file', notes, [agent('triage'), notes], 'pt-BR')).toEqual({
      ...reply,
      body: '--anthropic @Notes what is the total?',
      'm.mentions': { user_ids: ['@bia:test', '@notes:test'] },
      [AGENT_FILE_KEY]: { version: 1, event_id: '$file', language: 'pt-BR' },
    });
  });

  it('takes OpenRouter for an agent that names no provider, as other requests do', () => {
    const notes = agent('notes');
    expect(askAboutFile(reply, '$file', notes, [notes], 'en').body).toMatch(/^--openrouter /);
  });
});
