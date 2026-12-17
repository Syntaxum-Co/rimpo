import { describe, expect, it } from 'vitest';
import { AGENT_STEPS_KEY, MAX_STEPS, readAgentSteps } from './agentSteps';

const content = (block: unknown) => ({ body: 'steps', [AGENT_STEPS_KEY]: block });

describe('readAgentSteps', () => {
  it('reads a version 1 block', () => {
    expect(
      readAgentSteps(
        content({
          version: 1,
          state: 'running',
          steps: [
            { tool: 'dns_records', label: 'DNS: example.com', status: 'done' },
            { tool: 'blocklists', label: 'Listas de bloqueio', status: 'running' },
          ],
        })
      )
    ).toEqual({
      state: 'running',
      steps: [
        { tool: 'dns_records', label: 'DNS: example.com', status: 'done' },
        { tool: 'blocklists', label: 'Listas de bloqueio', status: 'running' },
      ],
    });
  });

  it('drops malformed steps one by one and caps the list', () => {
    const steps = readAgentSteps(
      content({
        version: 1,
        state: 'done',
        steps: [
          { tool: 'ok', label: 'Fine', status: 'failed' },
          { tool: 'bad tool name', label: 'x', status: 'done' },
          { tool: 'ok', label: '   ', status: 'done' },
          { tool: 'ok', label: 'Unknown status', status: 'paused' },
          'nope',
          ...Array.from({ length: 40 }, (_, i) => ({ tool: 't', label: `#${i}`, status: 'done' })),
        ],
      })
    );
    expect(steps?.steps[0]).toEqual({ tool: 'ok', label: 'Fine', status: 'failed' });
    expect(steps?.steps).toHaveLength(MAX_STEPS);
  });

  it('gives nothing for missing, unversioned or empty blocks', () => {
    expect(readAgentSteps({ body: 'hi' })).toBeUndefined();
    expect(readAgentSteps(undefined)).toBeUndefined();
    expect(readAgentSteps(content({ version: 2, state: 'done', steps: [] }))).toBeUndefined();
    expect(readAgentSteps(content({ version: 1, state: 'later', steps: [] }))).toBeUndefined();
    expect(readAgentSteps(content({ version: 1, state: 'done', steps: [] }))).toBeUndefined();
  });

  it('shortens long labels', () => {
    const steps = readAgentSteps(
      content({
        version: 1,
        state: 'done',
        steps: [{ tool: 't', label: 'x'.repeat(500), status: 'done' }],
      })
    );
    expect(steps?.steps[0].label).toHaveLength(120);
  });
});
