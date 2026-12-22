import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon, Spinner, Text } from 'folds';
import { Icons } from '../../icons';
import type { AgentStep, AgentSteps } from './agentSteps';
import * as css from './AgentStepList.css';

function StepIcon({ status }: { status: AgentStep['status'] }) {
  if (status === 'running') {
    return (
      <span className={css.running}>
        <Spinner size="50" variant="Secondary" />
      </span>
    );
  }
  if (status === 'failed') {
    return <Icon className={css.failed} size="50" src={Icons.Cross} />;
  }
  return <Icon className={css.done} size="50" src={Icons.Check} />;
}

/** The Gateway's own tools, whose label is a phrase in English, then the name of what was used. */
const GATEWAY_TOOLS: Record<string, string> = {
  execute_tool: 'Agents.steps.tool.execute_tool',
  create_tool: 'Agents.steps.tool.create_tool',
  test_tool: 'Agents.steps.tool.test_tool',
  update_tool: 'Agents.steps.tool.update_tool',
  publish_tool: 'Agents.steps.tool.publish_tool',
  delegate: 'Agents.steps.tool.delegate',
  remember: 'Agents.steps.tool.remember',
  forget: 'Agents.steps.tool.forget',
  read_connection: 'Agents.connections.step',
  query_file: 'Agents.files.step_query',
  send_file: 'Agents.files.step_send',
  create_issue: 'Agents.outside.step_issue',
  use_connection_tool: 'Agents.outside.step_use',
};

type AgentStepListProps = {
  agentName: string;
  steps: AgentSteps;
};

/**
 * The tools an agent is calling for an answer (`com.rimpo.agent.steps`). Open while it works;
 * once it is done, a one-line summary that opens the list.
 */
export function AgentStepList({ agentName, steps }: AgentStepListProps) {
  const { t } = useTranslation();
  const working = steps.state === 'running';
  const [open, setOpen] = useState(false);
  const shown = working || open;
  const failedCount = steps.steps.filter((step) => step.status === 'failed').length;
  const labelOf = ({ tool, label }: AgentStep): string => {
    const key = GATEWAY_TOOLS[tool];
    if (!key) return label;
    const separator = label.indexOf(': ');
    return separator < 0 ? t(key) : `${t(key)}${label.slice(separator)}`;
  };
  let title = t('Agents.steps.working', { name: agentName });
  if (!working) {
    title = t('Agents.steps.used', { name: agentName, count: steps.steps.length });
  }

  return (
    <div className={css.card} data-agent-steps={steps.state}>
      <button
        type="button"
        className={css.header}
        aria-expanded={shown}
        disabled={working}
        onClick={() => setOpen((current) => !current)}
      >
        {working ? <Spinner size="100" variant="Secondary" /> : <Icon size="100" src={Icons.Bot} />}
        <Text className={css.title} as="span" size="T300">
          {title}
          {!working && failedCount > 0 && ` · ${t('Agents.steps.failed', { count: failedCount })}`}
        </Text>
        {!working && <Icon size="100" src={open ? Icons.ChevronBottom : Icons.ChevronRight} />}
      </button>
      {shown && (
        <ul className={css.list} aria-label={t('Agents.steps.list', { name: agentName })}>
          {steps.steps.map((step, index) => (
            // eslint-disable-next-line react/no-array-index-key
            <li key={index} className={css.step} data-step-status={step.status}>
              <StepIcon status={step.status} />
              <Text className={css.label} as="span" size="T200" title={labelOf(step)}>
                {labelOf(step)}
              </Text>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
