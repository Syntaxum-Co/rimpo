import React, { FormEvent, useEffect, useId, useRef, useState } from 'react';
import { Icon } from 'folds';
import { Room } from 'matrix-js-sdk';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../../../icons';
import { RoomAgent, MAX_AGENT_PROMPT_LENGTH } from '../../../../features/agents/agentEvents';
import { ReadingChoices } from '../../../../features/agents/reading/ReadingChoices';
import { sendAgentRequest } from '../../../../features/agents/RoomAgentControl';
import { PROVIDER_NAMES } from '../../../../features/agents/providers';
import { haptic } from '../../../../plugins/android/ui';
import { BottomSheet, ListRow } from '../chrome';
import * as listCss from '../conversations/conversations.css';
import * as css from './room.css';

type AskAgentSheetProps = {
  room: Room;
  agents: RoomAgent[];
  /** The agent to select when the sheet opens (the Agents tab's "Ask in a room"). */
  preferred?: string;
  open: boolean;
  onClose: () => void;
};

/** Phone face of Cinny's agent request: pick an agent, write the request, post it in the room. */
export function AskAgentSheet({ room, agents, preferred, open, onClose }: AskAgentSheetProps) {
  const { t } = useTranslation();
  const [selected, setSelected] = useState(agents[0]?.matrixUserId);
  const fieldId = useId();
  const [prompt, setPrompt] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(false);
  const agent = agents.find(({ matrixUserId }) => matrixUserId === selected) ?? agents[0];
  const provider = agent?.provider ?? 'openrouter';

  // The request can outlive the sheet (closed, or the screen left): settle nothing then.
  const alive = useRef(true);
  const openRef = useRef(open);
  openRef.current = open;
  useEffect(() => {
    // Set here too: StrictMode runs the cleanup once before the real mount.
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    setError(false);
    setSending(false);
    if (preferred) setSelected(preferred);
  }, [open, preferred]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!agent || sending || !prompt.trim()) return;
    setSending(true);
    setError(false);
    try {
      await sendAgentRequest(room, agent, prompt);
      if (!alive.current) return;
      haptic('confirm');
      setPrompt('');
      if (openRef.current) onClose();
    } catch {
      if (alive.current) setError(true);
    } finally {
      if (alive.current) setSending(false);
    }
  };

  return (
    <BottomSheet open={open} onClose={onClose} title={t('Phone.room.ask_agent')}>
      <ReadingChoices room={room} agents={agents} onChosen={onClose} />
      {agents.length === 1 && (
        <ListRow height={56} title={agents[0].name} subtitle={agents[0].matrixUserId} />
      )}
      {agents.length > 1 &&
        agents.map(({ matrixUserId, name }) => (
          <ListRow
            key={matrixUserId}
            height={56}
            title={name}
            subtitle={matrixUserId}
            trailing={
              matrixUserId === agent?.matrixUserId ? (
                <span role="img" aria-label={t('Phone.common.selected')} className={listCss.check}>
                  <Icon src={Icons.Check} size="200" />
                </span>
              ) : undefined
            }
            onClick={() => {
              haptic('tick');
              setSelected(matrixUserId);
            }}
          />
        ))}
      <form className={listCss.form} onSubmit={submit}>
        <div className={listCss.field}>
          <span id={fieldId} className={listCss.fieldLabel}>
            {t('Phone.agent.request')}
          </span>
          <textarea
            aria-labelledby={fieldId}
            className={css.textArea}
            value={prompt}
            maxLength={MAX_AGENT_PROMPT_LENGTH}
            disabled={sending}
            onChange={(event) => setPrompt(event.currentTarget.value)}
          />
        </div>
        <span className={css.note}>
          {provider === 'openrouter'
            ? t('Phone.agent.note_openrouter', { provider: PROVIDER_NAMES[provider] })
            : t('Phone.agent.note', { provider: PROVIDER_NAMES[provider] })}
        </span>
        {error && (
          <span role="alert" className={listCss.error}>
            {t('Phone.agent.error')}
          </span>
        )}
        <button
          type="submit"
          className={`${listCss.fullButton} ${css.submit}`}
          disabled={!agent || !prompt.trim() || sending}
        >
          {sending
            ? t('Phone.agent.sending')
            : t('Phone.agent.send', { provider: PROVIDER_NAMES[provider] })}
        </button>
      </form>
    </BottomSheet>
  );
}
