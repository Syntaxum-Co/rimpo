/*
 * What an agent is doing for an answer (version 1): `com.rimpo.agent.steps`, a key in the
 * agent's `m.notice` content. The agent posts the message on its first tool call and edits it
 * as the work goes, so the client reads it from the latest edit's `m.new_content`. Each step
 * is one tool call with a short label; the result of a tool is never in it. Other clients
 * show the notice's text, which lists the same steps.
 */

export const AGENT_STEPS_KEY = 'com.rimpo.agent.steps';

export type AgentStepStatus = 'running' | 'done' | 'failed';

export type AgentStep = {
  tool: string;
  label: string;
  status: AgentStepStatus;
};

export type AgentSteps = {
  state: AgentStepStatus;
  steps: AgentStep[];
};

export const MAX_STEPS = 30;
const MAX_LABEL = 120;
const TOOL = /^[a-zA-Z0-9_.-]{1,64}$/;
const STATUSES: AgentStepStatus[] = ['running', 'done', 'failed'];

const readStatus = (value: unknown): AgentStepStatus | undefined =>
  STATUSES.find((status) => status === value);

/**
 * The steps a message carries, or undefined when it has no valid version 1 block. Malformed
 * steps are dropped one by one; at most `MAX_STEPS` are kept.
 */
export const readAgentSteps = (
  content: Record<string, unknown> | undefined
): AgentSteps | undefined => {
  const block = content?.[AGENT_STEPS_KEY] as Record<string, unknown> | undefined;
  if (!block || typeof block !== 'object' || block.version !== 1) return undefined;
  const state = readStatus(block.state);
  if (!state || !Array.isArray(block.steps)) return undefined;
  const steps: AgentStep[] = [];
  block.steps.forEach((entry: unknown) => {
    if (steps.length >= MAX_STEPS || typeof entry !== 'object' || entry === null) return;
    const step = entry as Record<string, unknown>;
    const status = readStatus(step.status);
    const tool = typeof step.tool === 'string' && TOOL.test(step.tool) ? step.tool : undefined;
    const label =
      typeof step.label === 'string' && step.label.trim().length > 0
        ? step.label.trim().slice(0, MAX_LABEL)
        : undefined;
    if (!status || !tool || !label) return;
    steps.push({ tool, label, status });
  });
  return steps.length > 0 ? { state, steps } : undefined;
};
