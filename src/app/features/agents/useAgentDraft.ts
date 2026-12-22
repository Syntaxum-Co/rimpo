import { useState } from 'react';
import type { ManagedAgent } from './agentManagerApi';
import { agentChanged } from './managedAgent';

/**
 * A draft of an agent, and the version it was started from. The list is read again while a
 * form is open: an untouched draft follows it, and an edited one keeps its starting point, so
 * that a save can tell this person's edits from someone else's.
 */
export const useAgentDraft = (saved: ManagedAgent) => {
  const [seen, setSeen] = useState(saved);
  const [base, setBase] = useState(saved);
  const [draft, setDraft] = useState(saved);
  const dirty = agentChanged(base, draft);

  if (seen !== saved) {
    setSeen(saved);
    if (!dirty) {
      setBase(saved);
      setDraft(saved);
    }
  }
  /** Starts again from `agent`, e.g. what the Gateway answered to a save. */
  const reset = (agent: ManagedAgent) => {
    setBase(agent);
    setDraft(agent);
  };
  return { base, draft, setDraft, dirty, reset };
};
