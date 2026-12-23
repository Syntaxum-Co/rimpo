import { useCallback, useEffect, useMemo, useState } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Room } from 'matrix-js-sdk';
import { useClientConfig } from '../../hooks/useClientConfig';
import { useMatrixClient } from '../../hooks/useMatrixClient';
import {
  AgentDirectoryEntry,
  agentManagerAvailable,
  fetchAgentDirectory,
  GatewayRequestError,
} from '../agents/agentManagerApi';
import type { CalendarDate } from '../tasks/taskContent';
import { agendaDays } from './agendaDays';
import { AgendaAnswer, CalendarApi, ConnectedCalendar } from './calendarApi';

/** Asked again when the person comes back to the app, but not at every glance. */
const FRESH_MS = 60_000;
const NO_CALENDARS: ConnectedCalendar[] = [];
const NO_ANSWER: AgendaAnswer = {
  events: [],
  more: false,
  unavailable: [],
  calendars: NO_CALENDARS,
};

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

const AGENDA_KEY = 'rimpo-agenda';

/** The person's events. They stay in memory, and only a few minutes after the last screen closes. */
export const useAgenda = (first: CalendarDate, last: CalendarDate): Agenda => {
  const mx = useMatrixClient();
  const client = useQueryClient();
  const api = useCalendarApi();
  const { data, isFetching, isError } = useQuery({
    queryKey: [AGENDA_KEY, mx.getUserId(), first, last],
    queryFn: ({ signal }) =>
      (api as CalendarApi).events(agendaDays(first, last), signal).catch((error) => {
        // A Gateway from before calendars has none, which is no failure.
        if (error instanceof GatewayRequestError && error.status === 404) return NO_ANSWER;
        throw error;
      }),
    enabled: !!api,
    staleTime: FRESH_MS,
    gcTime: 5 * FRESH_MS,
    retry: false,
    refetchOnWindowFocus: true,
    // Going from one week to the next keeps the page still while it is read.
    placeholderData: keepPreviousData,
  });
  const reload = useCallback(() => {
    client.invalidateQueries({ queryKey: [AGENDA_KEY] });
  }, [client]);

  return {
    answer: data,
    calendars: data?.calendars ?? NO_CALENDARS,
    loading: isFetching,
    failed: isError && !isFetching,
    reload,
  };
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
