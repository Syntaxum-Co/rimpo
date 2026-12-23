import type { MatrixClient } from 'matrix-js-sdk';
import type { AgentManagerConfig } from '../../../hooks/useClientConfig';
import type { CalendarDate } from '../../tasks/taskContent';
import { GatewayRequestError, requestWorkspaceGateway } from '../agentManagerApi';
import type { ProviderId } from '../providers';

/* The contract is docs/catch-up.md. */

/** What would go to the provider. Nothing has gone yet. */
type Preview = {
  /** What is confirmed. Null when there is nothing to send. */
  id: string | null;
  provider: ProviderId;
};
export type MissedPreview = Preview & {
  messages: number;
  first_ts: number | null;
  last_ts: number | null;
  /** The person missed more than this. */
  limited: boolean;
  /** Messages the agent can't read. */
  left_out: number;
  /** Messages of which only the beginning is sent. */
  cut: number;
};
export type TranscriptPreview = Preview & { lines: number; characters: number };

type Made = { provider: ProviderId; model: string; unsourced: number };
export type MessageSource = { event_id: string; sender: string; ts: number };
export type Summary = Made & {
  messages: number;
  points: { text: string; sources: MessageSource[] }[];
};
export type Proposal = {
  title: string;
  owner: string | null;
  owner_said: string | null;
  due: CalendarDate | null;
  passages: { line: number; text: string }[];
};
export type Proposals = Made & { tasks: Proposal[] };

export type ReadingError = 'denied' | 'limit' | 'too_long' | 'empty' | 'failed';

export const readingError = (error: unknown): ReadingError => {
  if (!(error instanceof GatewayRequestError)) return 'failed';
  if (error.status === 401 || error.status === 403) return 'denied';
  if (error.status === 413) return 'too_long';
  if (error.status === 422) return 'empty';
  return error.status === 429 ? 'limit' : 'failed';
};

export class ReadingApi {
  private mx: MatrixClient;

  private config: AgentManagerConfig;

  private roomId: string;

  constructor(mx: MatrixClient, config: AgentManagerConfig, roomId: string) {
    this.mx = mx;
    this.config = config;
    this.roomId = roomId;
  }

  private post<T>(path: string, body: object, signal?: AbortSignal): Promise<T> {
    const room = encodeURIComponent(this.roomId);
    return requestWorkspaceGateway<T>(this.mx, this.config, `/rooms/${room}/reading/${path}`, {
      method: 'POST',
      body: JSON.stringify(body),
      signal,
    });
  }

  previewMissed(agent: string, since: string, signal?: AbortSignal): Promise<MissedPreview> {
    return this.post('missed', { agent, since }, signal);
  }

  previewTranscript(
    agent: string,
    text: string,
    day: CalendarDate,
    signal?: AbortSignal
  ): Promise<TranscriptPreview> {
    return this.post('transcript', { agent, text, day }, signal);
  }

  /** Sends what the preview counted, once. */
  sendMissed(id: string, language: string): Promise<Summary> {
    return this.post(`${id}/send`, { language });
  }

  sendTranscript(id: string, language: string, text: string): Promise<Proposals> {
    return this.post(`${id}/send`, { language, text });
  }
}
