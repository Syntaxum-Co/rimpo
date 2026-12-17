import React, { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import type { MatrixEvent, Room } from 'matrix-js-sdk';
import { useTranslation } from 'react-i18next';
import { Button, Input, Spinner, Text } from 'folds';
import {
  AGENT_ACTION_EVENT,
  AgentAction,
  buildAgentAction,
  MAX_ACTION_VALUE,
  validActionValue,
} from './agentActions';
import * as css from './AgentActionButtons.css';

/** How long a tap waits for the agent to edit its message before saying it did not answer. */
const ANSWER_WAIT_MS = 20_000;

const VARIANT = { primary: 'Primary', secondary: 'Secondary', critical: 'Critical' } as const;

type AgentActionButtonsProps = {
  room: Room;
  message: MatrixEvent;
  agentName: string;
  actions: AgentAction[];
  /** The id of the message's latest edit: a new one is the agent's answer. */
  revision?: string;
  phone?: boolean;
};

/**
 * The buttons an agent's message offers (`com.rimpo.agent.actions`). A tap, after the input
 * the action asks for, sends `com.rimpo.agent.action` referencing the message; the agent
 * answers by editing it, which brings new buttons and ends the wait.
 */
export function AgentActionButtons({
  room,
  message,
  agentName,
  actions,
  revision,
  phone,
}: AgentActionButtonsProps) {
  const { t } = useTranslation();
  const [asking, setAsking] = useState<AgentAction>();
  const [value, setValue] = useState('');
  const [pending, setPending] = useState<string>();
  const [problem, setProblem] = useState<'failed' | 'no_answer'>();
  const inputRef = useRef<HTMLInputElement>(null);
  const actionsKey = useMemo(() => JSON.stringify(actions), [actions]);

  // An edit from the agent (new buttons, or the same ones with a new status) answers the tap.
  useEffect(() => {
    setPending(undefined);
    setAsking(undefined);
  }, [actionsKey, revision]);

  useEffect(() => {
    if (!pending) return undefined;
    const timer = window.setTimeout(() => {
      setPending(undefined);
      setProblem('no_answer');
    }, ANSWER_WAIT_MS);
    return () => window.clearTimeout(timer);
  }, [pending]);

  useEffect(() => {
    if (asking) inputRef.current?.focus();
  }, [asking]);

  const messageId = message.getId();
  if (!messageId || actions.length === 0) return null;

  const send = async (action: AgentAction, input?: string) => {
    setProblem(undefined);
    setPending(action.id);
    try {
      // Sent like any room event: encrypted in an encrypted room. The SDK types only list
      // known event types, so a custom one goes through an untyped signature.
      const sendEvent = room.client.sendEvent.bind(room.client) as unknown as (
        roomId: string,
        type: string,
        content: object
      ) => Promise<unknown>;
      await sendEvent(
        room.roomId,
        AGENT_ACTION_EVENT,
        buildAgentAction(messageId, action.id, input)
      );
      setAsking(undefined);
      setValue('');
    } catch {
      setPending(undefined);
      setProblem('failed');
    }
  };

  const tap = (action: AgentAction) => {
    if (pending) return;
    if (action.input) {
      setAsking(asking?.id === action.id ? undefined : action);
      setValue('');
      return;
    }
    send(action);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (asking?.input && validActionValue(asking.input, value)) send(asking, value);
  };

  const size = phone ? '400' : '300';
  const buttonClass = phone ? css.phoneButton : undefined;

  return (
    <div
      className={css.actions}
      role="group"
      aria-label={t('Agents.actions.group', { name: agentName })}
      data-agent-actions
    >
      <div className={css.row}>
        {actions.map((action) => (
          <Button
            key={action.id}
            type="button"
            size={size}
            radii="Pill"
            variant={VARIANT[action.style]}
            fill={action.style === 'primary' ? 'Solid' : 'Soft'}
            className={buttonClass}
            aria-expanded={action.input ? asking?.id === action.id : undefined}
            disabled={!!pending}
            before={pending === action.id ? <Spinner size="100" variant="Secondary" /> : undefined}
            onClick={() => tap(action)}
          >
            <Text as="span" size="B300">
              {action.label}
            </Text>
          </Button>
        ))}
      </div>
      {asking?.input && (
        <form className={css.form} onSubmit={submit}>
          <Input
            ref={inputRef}
            className={css.field}
            size={size}
            variant="Background"
            type={asking.input.type === 'date' ? 'date' : 'text'}
            aria-label={asking.input.label}
            placeholder={
              asking.input.placeholder ??
              (asking.input.type === 'user' ? t('Agents.actions.user_placeholder') : undefined)
            }
            maxLength={MAX_ACTION_VALUE}
            value={value}
            onChange={(event) => setValue(event.currentTarget.value)}
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
          />
          <Button
            type="submit"
            size={size}
            radii="Pill"
            variant="Primary"
            className={buttonClass}
            disabled={!!pending || !validActionValue(asking.input, value)}
          >
            <Text as="span" size="B300">
              {t('Agents.actions.send')}
            </Text>
          </Button>
          <Button
            type="button"
            size={size}
            radii="Pill"
            variant="Secondary"
            fill="None"
            className={buttonClass}
            onClick={() => setAsking(undefined)}
          >
            <Text as="span" size="B300">
              {t('Agents.actions.cancel')}
            </Text>
          </Button>
        </form>
      )}
      {pending && (
        <Text size="T200" className={css.status} role="status">
          {t('Agents.actions.pending', { name: agentName })}
        </Text>
      )}
      {problem && (
        <Text size="T200" className={css.error} role="alert">
          {t(`Agents.actions.${problem}`, { name: agentName })}
        </Text>
      )}
    </div>
  );
}
