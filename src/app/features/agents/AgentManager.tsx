import React, { FormEvent, ReactNode, useEffect, useState } from 'react';
import { Box, Button, Icon, IconButton, Input, Scroll, Text, TextArea, config } from 'folds';
import { Icons } from '../../icons';
import { Page, PageContent, PageHeader } from '../../components/page';
import type { AgentManagerConfig } from '../../hooks/useClientConfig';
import { useMatrixClient } from '../../hooks/useMatrixClient';
import {
  AGENT_DIRECTORY_CHANGED,
  AgentExecution,
  ManagedAgent,
  agentManagerError,
  requestAgentManager,
} from './agentManagerApi';

import { isProviderId, PROVIDER_NAMES } from './providers';

const newAgent: ManagedAgent = {
  id: '',
  matrix_user_id: '',
  name: '',
  description: '',
  system_prompt: '',
  model: '',
  provider: 'openrouter',
  temperature: 0.4,
  max_tokens: 512,
  daily_request_limit: 20,
  enabled: false,
  rooms: {},
};

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Box as="label" direction="Column" gap="100">
      <Text size="L400">{label}</Text>
      {children}
    </Box>
  );
}

function AgentForm({
  agent,
  busy,
  save,
}: {
  agent: ManagedAgent;
  busy: boolean;
  save: (agent: ManagedAgent) => void;
}) {
  const [error, setError] = useState('');
  const [provider, setProvider] = useState(agent.provider);
  const providerChanged = !!agent.id && provider !== agent.provider;
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    const values = new FormData(event.currentTarget);
    const value = (name: string) => String(values.get(name) ?? '').trim();
    const id = value('id');
    if (!/^[a-z0-9][a-z0-9_-]{0,63}$/.test(id)) {
      setError('Use lowercase letters, numbers, hyphens or underscores for the agent ID.');
      return;
    }
    const rooms: ManagedAgent['rooms'] = Object.create(null);
    const validRooms = value('rooms')
      .split('\n')
      .every((line) => {
        if (!line.trim()) return true;
        const [roomId, ...senders] = line.trim().split(/\s+/);
        if (
          !/^!\S+$/.test(roomId) ||
          !senders.length ||
          rooms[roomId] ||
          senders.some((sender) => !/^@[^\s:]+:[^\s/]+$/.test(sender))
        ) {
          return false;
        }
        rooms[roomId] = { share_with_provider: provider, allowed_senders: senders };
        return true;
      });
    if (!validRooms) {
      setError('Use one unique Matrix room ID per line followed by allowed Matrix user IDs.');
      return;
    }
    if (providerChanged && Object.keys(rooms).length && !values.has('confirm_provider')) {
      setError('Confirm the new provider for the listed rooms before saving.');
      return;
    }
    setError('');
    save({
      ...agent,
      id,
      matrix_user_id: value('matrix_user_id'),
      name: value('name'),
      description: value('description'),
      system_prompt: value('system_prompt'),
      model: value('model'),
      provider,
      temperature: Number(value('temperature')),
      max_tokens: Number(value('max_tokens')),
      daily_request_limit: Number(value('daily_request_limit')),
      enabled: values.has('enabled'),
      rooms,
    });
  };

  return (
    <Box as="form" direction="Column" gap="300" onSubmit={submit}>
      <Field label="Agent ID">
        <Input name="id" defaultValue={agent.id} readOnly={!!agent.id} required outlined />
      </Field>
      <Field label="Matrix account">
        <Input
          name="matrix_user_id"
          defaultValue={agent.matrix_user_id}
          readOnly={!!agent.id}
          placeholder="@agent:example.org"
          required
          outlined
        />
      </Field>
      <Field label="Name">
        <Input name="name" defaultValue={agent.name} maxLength={80} required outlined />
      </Field>
      <Field label="Description">
        <TextArea
          name="description"
          defaultValue={agent.description}
          rows={2}
          maxLength={2000}
          outlined
        />
      </Field>
      <Field label="System prompt">
        <TextArea
          name="system_prompt"
          defaultValue={agent.system_prompt}
          rows={5}
          maxLength={8000}
          required
          outlined
        />
      </Field>
      <Field label="AI provider">
        <select
          value={provider}
          onChange={(event) => {
            const selected = event.currentTarget.value;
            if (isProviderId(selected)) setProvider(selected);
          }}
        >
          {Object.entries(PROVIDER_NAMES).map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Model ID">
        <Input name="model" defaultValue={agent.model} maxLength={128} required outlined />
      </Field>
      <Field label="Temperature">
        <Input
          type="number"
          name="temperature"
          min={0}
          max={provider === 'anthropic' ? 1 : 2}
          step="any"
          defaultValue={agent.temperature}
          required
          outlined
        />
      </Field>
      <Field label="Output token limit">
        <Input
          type="number"
          name="max_tokens"
          min={16}
          max={4096}
          defaultValue={agent.max_tokens}
          required
          outlined
        />
      </Field>
      <Field label="Daily request limit">
        <Input
          type="number"
          name="daily_request_limit"
          min={1}
          max={1000}
          defaultValue={agent.daily_request_limit}
          required
          outlined
        />
      </Field>
      <Field label="Authorized rooms and senders">
        <TextArea
          name="rooms"
          rows={4}
          placeholder="!room:example.org @alice:example.org"
          outlined
          defaultValue={Object.entries(agent.rooms)
            .map(([roomId, policy]) => [roomId, ...policy.allowed_senders].join(' '))
            .join('\n')}
        />
      </Field>
      <Text size="T300">
        Add one room per line followed by its allowed senders, separated by spaces. An explicit
        request from these users may share its text with {PROVIDER_NAMES[provider]}.
      </Text>
      {providerChanged && (
        <Box as="label" gap="200" alignItems="Center">
          <input key={provider} type="checkbox" name="confirm_provider" />
          <Text>Authorize {PROVIDER_NAMES[provider]} for the listed rooms.</Text>
        </Box>
      )}
      <Box as="label" gap="200" alignItems="Center">
        <input type="checkbox" name="enabled" defaultChecked={agent.enabled} />
        <Text>Enable agent</Text>
      </Box>
      {error && <Text role="alert">{error}</Text>}
      <Box justifyContent="Start">
        <Button type="submit" variant="Primary" disabled={busy}>
          {busy ? 'Saving…' : 'Save agent'}
        </Button>
      </Box>
    </Box>
  );
}

function ExecutionHistory({ agentId, gateway }: { agentId: string; gateway: AgentManagerConfig }) {
  const mx = useMatrixClient();
  const [history, setHistory] = useState<AgentExecution[]>();
  const [error, setError] = useState('');
  useEffect(() => {
    const abort = new AbortController();
    requestAgentManager<AgentExecution[]>(
      mx,
      gateway,
      `/${encodeURIComponent(agentId)}/executions`,
      {
        signal: abort.signal,
      }
    )
      .then(setHistory)
      .catch((failure) => {
        if (!abort.signal.aborted) setError(agentManagerError(failure));
      });
    return () => abort.abort();
  }, [agentId, gateway, mx]);
  return (
    <Box direction="Column" gap="200">
      <Text size="H5">Recent executions</Text>
      {error && <Text role="alert">{error}</Text>}
      {!history && !error && <Text role="status">Loading executions…</Text>}
      {history?.length === 0 && <Text>No executions yet.</Text>}
      {history?.map((entry) => (
        <Box key={entry.execution_id} gap="300" wrap="Wrap">
          <Text size="T300">{new Date(entry.created_at).toLocaleString()}</Text>
          <Text size="T300">{entry.status.replace(/_/g, ' ')}</Text>
          {typeof entry.usage?.cost_usd === 'number' && (
            <Text size="T300">${entry.usage.cost_usd.toFixed(6)} USD</Text>
          )}
        </Box>
      ))}
    </Box>
  );
}

export function AgentManager({
  gateway,
  requestClose,
  hideHeader,
}: {
  gateway: AgentManagerConfig;
  requestClose: () => void;
  /** The host draws its own header with a way back (the phone's pushed screen). */
  hideHeader?: boolean;
}) {
  const mx = useMatrixClient();
  const [agents, setAgents] = useState<ManagedAgent[]>();
  const [selected, setSelected] = useState<string>();
  const [reload, setReload] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const agent = agents?.find(({ id }) => id === selected);

  useEffect(() => {
    const abort = new AbortController();
    requestAgentManager<ManagedAgent[]>(mx, gateway, '', { signal: abort.signal })
      .then(setAgents)
      .catch((failure) => {
        if (!abort.signal.aborted) setError(agentManagerError(failure));
      });
    return () => abort.abort();
  }, [gateway, mx, reload]);

  const save = async (updated: ManagedAgent) => {
    setBusy(true);
    setSaved(false);
    setError('');
    try {
      const result = await requestAgentManager<ManagedAgent>(
        mx,
        gateway,
        `/${encodeURIComponent(updated.id)}`,
        { method: 'PUT', body: JSON.stringify(updated) }
      );
      setAgents((previous) =>
        [...(previous ?? []).filter(({ id }) => id !== result.id), result].sort((a, b) =>
          a.id.localeCompare(b.id)
        )
      );
      setSelected(result.id);
      setSaved(true);
      window.dispatchEvent(new Event(AGENT_DIRECTORY_CHANGED));
    } catch (failure) {
      setError(agentManagerError(failure));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Page>
      {!hideHeader && (
        <PageHeader outlined={false}>
          <Box grow="Yes">
            <Text size="H3">Agents</Text>
          </Box>
          <IconButton aria-label="Close agents" onClick={requestClose} variant="Surface">
            <Icon src={Icons.Cross} />
          </IconButton>
        </PageHeader>
      )}
      <Box grow="Yes">
        <Scroll hideTrack>
          <PageContent>
            <Box direction="Column" gap="500" style={{ maxWidth: '42rem', width: '100%' }}>
              {error && <Text role="alert">{error}</Text>}
              {!agents && !error && <Text role="status">Loading agents…</Text>}
              {!agents && error && (
                <Button
                  variant="Secondary"
                  onClick={() => {
                    setError('');
                    setReload(reload + 1);
                  }}
                >
                  Retry
                </Button>
              )}
              {agents && (
                <>
                  <Field label="Agent">
                    <select
                      value={selected ?? ''}
                      disabled={busy}
                      onChange={(event) => {
                        setSelected(event.target.value || undefined);
                        setSaved(false);
                        setError('');
                      }}
                      style={{ font: 'inherit', padding: config.space.S200 }}
                    >
                      <option value="">New agent</option>
                      {agents.map(({ id, name, enabled }) => (
                        <option key={id} value={id}>
                          {name} · {enabled ? 'Enabled' : 'Disabled'}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <AgentForm
                    key={agent?.id ?? 'new'}
                    agent={agent ?? newAgent}
                    busy={busy}
                    save={save}
                  />
                  {saved && <Text role="status">Agent saved.</Text>}
                  {agent && (
                    <ExecutionHistory key={agent.id} agentId={agent.id} gateway={gateway} />
                  )}
                </>
              )}
            </Box>
          </PageContent>
        </Scroll>
      </Box>
    </Page>
  );
}
