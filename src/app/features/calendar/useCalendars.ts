import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Room } from 'matrix-js-sdk';
import { useClientConfig } from '../../hooks/useClientConfig';
import { useMatrixClient } from '../../hooks/useMatrixClient';
import {
  AgentDirectoryEntry,
  agentManagerAvailable,
  fetchAgentDirectory,
} from '../agents/agentManagerApi';
import type { CalendarDate } from '../tasks/taskContent';
import { agendaDays } from './agendaDays';
import { AgendaAnswer, CalendarApi, ConnectedCalendar } from './calendarApi';

/** Asked again when the person comes back to the app, but not at every glance. */
const FRESH_MS = 60_000;

export const useCalendarApi = (): CalendarApi | undefined => {
  const mx = useMatrixClient();
  const { agentManager } = useClientConfig();
  const available = !!agentManager && agentManagerAvailable(mx, agentManager);
  return useMemo(
    () => (available && agentManager ? new CalendarApi(mx, agentManager) : undefined),
    [mx, agentManager, available]
  );
};

// What the Gateway offers changes only with its configuration.
let offered: boolean | undefined;

/** Whether the workspace's Gateway has calendars to connect. */
export const useCalendarsOffered = (): boolean => {
  const api = useCalendarApi();
  const [answer, setAnswer] = useState(offered);
  useEffect(() => {
    if (!api || offered !== undefined) return undefined;
    const request = new AbortController();
    api
      .list(request.signal)
      .then((calendars) => {
        offered = Array.isArray(calendars) && calendars.length > 0;
        setAnswer(offered);
      })
      // Not offered as far as this screen knows; the next one asks again.
      .catch(() => undefined);
    return () => request.abort();
  }, [api]);
  return !!api && !!answer;
};

export type Agenda = {
  /** The last answer: of other days while these are being read. */
  answer?: AgendaAnswer;
  calendars: ConnectedCalendar[];
  loading: boolean;
  failed: boolean;
  /** Reads again, and forgets the days seen before. */
  reload: () => void;
};

/** The person's events, only in the memory of this screen. */
export const useAgenda = (first: CalendarDate, last: CalendarDate): Agenda => {
  const api = useCalendarApi();
  const [answer, setAnswer] = useState<AgendaAnswer>();
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const request = useRef<AbortController>();
  const readAt = useRef(0);
  // Going back to days just seen shows them at once; they are read again anyway.
  const seen = useRef(new Map<string, AgendaAnswer>());

  const read = useCallback(() => {
    request.current?.abort();
    if (!api) {
      setLoading(false);
      return;
    }
    const current = new AbortController();
    request.current = current;
    const key = `${first} ${last}`;
    const known = seen.current.get(key);
    if (known) setAnswer(known);
    setLoading(true);
    setFailed(false);
    api
      .events(agendaDays(first, last), current.signal)
      .then((next) => {
        if (current.signal.aborted) return;
        readAt.current = Date.now();
        seen.current.set(key, next);
        setAnswer(next);
        setLoading(false);
      })
      .catch(() => {
        if (current.signal.aborted) return;
        setFailed(true);
        setLoading(false);
      });
  }, [api, first, last]);

  const reload = useCallback(() => {
    seen.current.clear();
    read();
  }, [read]);

  useEffect(() => {
    read();
    const onFocus = () => {
      if (Date.now() - readAt.current > FRESH_MS) read();
    };
    window.addEventListener('focus', onFocus);
    return () => {
      window.removeEventListener('focus', onFocus);
      request.current?.abort();
    };
  }, [read]);

  return { answer, calendars: answer?.calendars ?? [], loading, failed, reload };
};

/** An agent the person can call, and a room that allows it. */
export type AgendaAgent = AgentDirectoryEntry & { room: Room };

export const useAgendaAgents = (): AgendaAgent[] => {
  const mx = useMatrixClient();
  const { agentManager } = useClientConfig();
  const [agents, setAgents] = useState<AgendaAgent[]>([]);
  useEffect(() => {
    if (!agentManager || !agentManagerAvailable(mx, agentManager)) return undefined;
    const request = new AbortController();
    fetchAgentDirectory(mx, agentManager, { signal: request.signal })
      .then((entries) =>
        setAgents(
          entries.flatMap((entry) => {
            const room = (entry.roomIds ?? []).map((id) => mx.getRoom(id)).find((each) => !!each);
            return room ? [{ ...entry, room }] : [];
          })
        )
      )
      .catch(() => undefined);
    return () => request.abort();
  }, [mx, agentManager]);
  return agents;
};
