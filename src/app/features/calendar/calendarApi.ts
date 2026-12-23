import type { MatrixClient } from 'matrix-js-sdk';
import type { AgentManagerConfig } from '../../hooks/useClientConfig';
import { GatewayRequestError, requestWorkspaceGateway } from '../agents/agentManagerApi';
import type { ProviderId } from '../agents/providers';
import type { OwnEvent } from '../day/ownEvent';
import type { CalendarDate } from '../tasks/taskContent';

/* The contract is docs/calendar.md. */

export type CalendarService = 'google' | 'outlook';
/** Product names, the same in every language. */
export const SERVICE_NAMES: Record<CalendarService, string> = {
  google: 'Google Calendar',
  outlook: 'Outlook',
};

export type ConnectedCalendar = {
  service: CalendarService;
  connected: boolean;
  sign_in_again: boolean;
};

export type CalendarEvent = {
  /** The calendar it comes from. Without one it is the person's own, in `own`. */
  service?: CalendarService;
  own?: OwnEvent;
  title: string;
  place: string;
  free: boolean;
  tentative: boolean;
  start?: string;
  end?: string;
  /** Instead of `start` and `end`, for whole days: the first and the last. */
  first_day?: CalendarDate;
  last_day?: CalendarDate;
};

export type AgendaDays = { first: CalendarDate; last: CalendarDate; zone: string };

export type AgendaAnswer = {
  events: CalendarEvent[];
  more: boolean;
  unavailable: CalendarService[];
  calendars: ConnectedCalendar[];
};

/** What would go to the provider. Nothing has gone yet. */
export type QuestionPreview = {
  id: string;
  provider: ProviderId;
  events: CalendarEvent[];
  more: boolean;
};

export type QuestionAnswer = {
  provider: ProviderId;
  model: string;
  points: { text: string; events: CalendarEvent[] }[];
};

export type QuestionError = 'denied' | 'limit' | 'changed' | 'sign_in' | 'failed';

export const questionError = (error: unknown): QuestionError => {
  if (!(error instanceof GatewayRequestError)) return 'failed';
  if (error.status === 401 || error.status === 403) return 'denied';
  if (error.status === 409) return error.detail === 'sign in again' ? 'sign_in' : 'changed';
  return error.status === 429 ? 'limit' : 'failed';
};

export class CalendarApi {
  private mx: MatrixClient;

  private config: AgentManagerConfig;

  constructor(mx: MatrixClient, config: AgentManagerConfig) {
    this.mx = mx;
    this.config = config;
  }

  private request<T>(path: string, method: string, body?: object, signal?: AbortSignal) {
    return requestWorkspaceGateway<T>(this.mx, this.config, path, {
      method,
      body: body && JSON.stringify(body),
      signal,
    });
  }

  list(signal?: AbortSignal): Promise<ConnectedCalendar[]> {
    return this.request('/calendars', 'GET', undefined, signal);
  }

  signIn(service: CalendarService, language: string): Promise<{ url: string }> {
    return this.request(`/calendars/${service}/sign-in`, 'POST', { language });
  }

  finish(service: CalendarService, code: string): Promise<void> {
    return this.request(`/calendars/${service}/code`, 'POST', { code });
  }

  disconnect(service: CalendarService): Promise<{ revoked: boolean }> {
    return this.request(`/calendars/${service}`, 'DELETE');
  }

  events(days: AgendaDays, signal?: AbortSignal): Promise<AgendaAnswer> {
    return this.request('/calendars/events', 'POST', days, signal);
  }

  /** The room is one where the person can call the agent. It gets nothing. */
  preview(
    roomId: string,
    agent: string,
    question: string,
    days: AgendaDays
  ): Promise<QuestionPreview> {
    const room = encodeURIComponent(roomId);
    return this.request(`/rooms/${room}/calendar/question`, 'POST', { ...days, agent, question });
  }

  /** Sends what the preview showed, once. */
  send(
    roomId: string,
    id: string,
    question: string,
    days: AgendaDays,
    language: string
  ): Promise<QuestionAnswer> {
    const room = encodeURIComponent(roomId);
    return this.request(`/rooms/${room}/calendar/${id}/send`, 'POST', {
      ...days,
      question,
      language,
    });
  }
}
