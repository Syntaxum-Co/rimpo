import React, { useCallback, useState } from 'react';
import { Box, Button, Icon, Spinner, Text } from 'folds';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../icons';
import { useLeaveGuard } from '../../hooks/useLeaveGuard';
import type { AgentManagerConfig } from '../../hooks/useClientConfig';
import { SequenceCard } from '../../components/sequence-card';
import { SettingTile } from '../../components/setting-tile';
import { FadeIn } from '../../styles/Motion.css';
import { SettingsPage } from '../settings/SettingsPage';
import { SequenceCardStyle } from '../settings/styles.css';
import type { ManagedAgent } from './agentManagerApi';
import { ConfirmDialog } from './ConfirmDialog';
import { gatewayFailure, NEW_AGENT } from './managedAgent';
import { ManagedAgents, useManagedAgents } from './useManagedAgents';
import { AgentForm } from './manager/AgentForm';
import * as css from './manager/agentForm.css';

type AgentListProps = { managed: ManagedAgents; onOpen: (agentId?: string) => void };

function AgentList({ managed, onOpen }: AgentListProps) {
  const { t } = useTranslation();
  const { agents, error, reload } = managed;

  if (!agents && error) {
    const forbidden = gatewayFailure(error) === 'forbidden';
    return (
      <Box direction="Column" gap="300" alignItems="Start">
        <Text role="alert" size="T300">
          {t(forbidden ? 'Phone.manage.load_forbidden' : 'Phone.manage.load_failed')}
        </Text>
        {!forbidden && (
          <Button variant="Secondary" fill="Soft" size="300" radii="300" onClick={reload}>
            <Text size="B300">{t('Phone.common.try_again')}</Text>
          </Button>
        )}
      </Box>
    );
  }
  if (!agents) {
    return (
      <Box role="status" alignItems="Center" gap="200">
        <Spinner variant="Secondary" size="200" />
        <Text size="T300">{t('Phone.manage.loading')}</Text>
      </Box>
    );
  }
  return (
    <Box className={FadeIn} direction="Column" gap="400">
      {agents.length === 0 && (
        <Box direction="Column" gap="100">
          <Text as="h2" size="H5">
            {t('Phone.manage.empty_title')}
          </Text>
          <Text size="T300" priority="400">
            {t('Phone.manage.empty_text')}
          </Text>
        </Box>
      )}
      {agents.length > 0 && (
        <Box direction="Column" gap="100">
          {agents.map((agent) => (
            <SequenceCard
              key={agent.id}
              className={SequenceCardStyle}
              variant="SurfaceVariant"
              direction="Column"
            >
              <SettingTile
                title={
                  <span className={css.nameLine}>
                    {agent.name || agent.id}
                    {!agent.enabled && <span className={css.offTag}>{t('Phone.manage.off')}</span>}
                  </span>
                }
                description={`${agent.model} · ${t('Phone.agents.rooms', {
                  count: Object.keys(agent.rooms).length,
                })}`}
                after={
                  <Button
                    size="300"
                    radii="300"
                    variant="Secondary"
                    fill="Soft"
                    aria-label={`${t('Pages.settings.open')}: ${agent.name || agent.id}`}
                    onClick={() => onOpen(agent.id)}
                  >
                    <Text size="B300">{t('Pages.settings.open')}</Text>
                  </Button>
                }
              />
            </SequenceCard>
          ))}
        </Box>
      )}
      <Box>
        <Button
          size="400"
          radii="300"
          variant="Primary"
          before={<Icon size="100" src={Icons.Plus} />}
          onClick={() => onOpen()}
        >
          <Text size="B400">{t('Phone.manage.new')}</Text>
        </Button>
      </Box>
    </Box>
  );
}

/** Which agent is open; `id` is undefined for a new one, until it is saved. */
type Open = { id?: string; form: number };

/**
 * The workspace's agents on desktop, in Settings: the list, then one agent's settings. The
 * phone has its own screens over the same data (`phone/agents/manage`).
 */
export function AgentManager({
  gateway,
  requestClose,
}: {
  gateway: AgentManagerConfig;
  requestClose: () => void;
}) {
  const { t } = useTranslation();
  const managed = useManagedAgents(gateway);
  const [open, setOpen] = useState<Open>();
  const [dirty, setDirty] = useState(false);
  // What to do once the person agrees to lose their changes.
  const [leaving, setLeaving] = useState<() => void>();
  const agent: ManagedAgent | undefined = open?.id
    ? managed.agents?.find(({ id }) => id === open.id)
    : NEW_AGENT;

  const ask = useCallback((then: () => void) => setLeaving(() => then), []);
  // Also for a click outside the window, Escape and the other sections.
  useLeaveGuard(dirty ? ask : undefined);
  const leave = (then: () => void) => {
    if (dirty) ask(then);
    else then();
  };
  const showList = () => {
    setDirty(false);
    setOpen(undefined);
  };

  return (
    <SettingsPage title={t('Phone.settings.agents')} requestClose={() => leave(requestClose)}>
      {!open && (
        <AgentList
          managed={managed}
          onOpen={(id) => {
            // Someone else may have changed it since the list was read.
            managed.reload();
            setOpen({ id, form: Date.now() });
          }}
        />
      )}
      {open && agent && (
        <AgentForm
          key={open.form}
          gateway={gateway}
          saved={agent}
          isNew={!open.id}
          managed={managed}
          onDirty={setDirty}
          onBack={() => leave(showList)}
          onSaved={(id) => setOpen({ ...open, id })}
          onGone={showList}
        />
      )}
      {open && !agent && (
        <Box direction="Column" gap="300" alignItems="Start">
          <Text size="T300">{t('Phone.manage.not_found')}</Text>
          <Button size="300" radii="300" variant="Secondary" fill="Soft" onClick={showList}>
            <Text size="B300">{t('Pages.agentManager.all')}</Text>
          </Button>
        </Box>
      )}
      {leaving && (
        <ConfirmDialog
          title={t('Phone.manage.discard_title')}
          text={t('Phone.manage.discard_text')}
          cancelLabel={t('Phone.manage.keep_editing')}
          action={t('Phone.manage.discard')}
          critical
          onConfirm={() => {
            setLeaving(undefined);
            leaving();
          }}
          onClose={() => setLeaving(undefined)}
        />
      )}
    </SettingsPage>
  );
}
