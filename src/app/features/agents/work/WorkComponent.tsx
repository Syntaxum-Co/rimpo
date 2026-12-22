import React from 'react';
import { useTranslation } from 'react-i18next';
import { Text } from 'folds';
import type { WorkNode } from './workData';
import { AgentTable } from './AgentTable';
import { AgentChart } from './AgentChart';
import { AgentStats } from './AgentStats';
import * as css from './work.css';

type WorkComponentProps = { node: WorkNode; phone?: boolean };

/** One data component of the work catalog, drawn. */
export function WorkComponent({ node, phone }: WorkComponentProps) {
  const { t } = useTranslation();
  switch (node.type) {
    case 'table':
      return <AgentTable table={node.table} phone={phone} />;
    case 'chart':
      return <AgentChart chart={node.chart} phone={phone} />;
    case 'stats':
      return <AgentStats items={node.items} />;
    default:
      return (
        <Text as="p" size="T200" className={css.source} data-work="source">
          {t('Agents.work.source', { label: node.label })}
        </Text>
      );
  }
}
