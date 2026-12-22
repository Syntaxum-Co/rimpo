import {
  Direction,
  EventStatus,
  MatrixClient,
  MatrixEvent,
  MatrixEventEvent,
  Room,
  RoomEvent,
} from 'matrix-js-sdk';
import { getPollReference } from './pollContent';
import type { PollRelation } from './pollTally';

/*
 * The votes of the polls on screen, one store per client.
 *
 * The SDK's `Poll` model is not used to count. When it loads a page of relations it keeps the
 * newest end event and gives up if that one is not valid, so anyone could reopen a closed poll
 * by sending an end event after the real one. It also never recovers from a failed request, and
 * leaves out votes whose keys arrive after they were fetched.
 */

const PAGE = 100;
// 10,000 events. A poll with more says that its results may be incomplete.
const MAX_PAGES = 100;

export type PollVotesState = {
  status: 'loading' | 'ready' | 'failed';
  relations: PollRelation[];
  /** Votes that can't be read on this device, or too many to load. */
  incomplete: boolean;
  /** My selection while it is being sent. */
  sending?: string[];
  sendFailed: boolean;
};

const LOADING: PollVotesState = {
  status: 'loading',
  relations: [],
  incomplete: false,
  sendFailed: false,
};

/** Local echoes count once the server has them; until then `sending` stands for the vote. */
const isAccepted = ({ status }: MatrixEvent) => status === null || status === EventStatus.SENT;

/** Votes and the end of one poll. */
export class PollVotes {
  public state = LOADING;

  private events = new Set<MatrixEvent>();

  private removed = new Set<string>();

  private listeners = new Set<() => void>();

  private stale = true;

  private loads = 0;

  private truncated = false;

  private wanted?: string[];

  private busy = false;

  constructor(private mx: MatrixClient, private roomId: string, private pollId: string) {
    // A poll that is still being sent has no votes to load.
    if (pollId.startsWith('~')) {
      this.stale = false;
      this.update({ status: 'ready' });
    }
  }

  public subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    if (this.stale) this.load();
    return () => {
      this.listeners.delete(listener);
    };
  };

  public getState = (): PollVotesState => this.state;

  private update(change: Partial<PollVotesState>) {
    this.state = { ...this.state, ...change };
    this.listeners.forEach((listener) => listener());
  }

  public recount = () => {
    const known = new Map<string, MatrixEvent>();
    this.events.forEach((mEvent) => {
      const id = mEvent.getId();
      if (id && isAccepted(mEvent) && !mEvent.isRedacted() && !this.removed.has(id)) {
        // Of two copies of an event, the one that could be decrypted.
        if (!known.has(id) || known.get(id)?.isDecryptionFailure()) known.set(id, mEvent);
      }
    });
    const events = Array.from(known);
    this.update({
      relations: events.map(([id, mEvent]) => ({
        id,
        type: mEvent.getType(),
        sender: mEvent.getSender() ?? '',
        ts: mEvent.getTs(),
        content: mEvent.getContent(),
        fresh: mEvent.status === EventStatus.SENT,
      })),
      incomplete: this.truncated || events.some(([, mEvent]) => mEvent.isDecryptionFailure()),
    });
  };

  public add(mEvent: MatrixEvent) {
    this.events.add(mEvent);
    this.recount();
  }

  public remove(eventId: string) {
    this.removed.add(eventId);
    this.recount();
  }

  /** Events may be missing: a sync left a gap. */
  public invalidate() {
    if (this.pollId.startsWith('~')) return;
    this.stale = true;
    if (this.listeners.size > 0) this.load();
  }

  public load = async () => {
    this.stale = false;
    this.loads += 1;
    const load = this.loads;
    if (this.state.status === 'failed') this.update({ status: 'loading' });
    try {
      const mapper = this.mx.getEventMapper();
      let from: string | undefined;
      let page = 0;
      do {
        // eslint-disable-next-line no-await-in-loop
        const { chunk, next_batch: next } = await this.mx.fetchRelations(
          this.roomId,
          this.pollId,
          'm.reference',
          null,
          { dir: Direction.Backward, limit: PAGE, ...(from && { from }) }
        );
        const events = chunk.map(mapper);
        // eslint-disable-next-line no-await-in-loop
        await Promise.all(events.map((mEvent) => this.mx.decryptEventIfNeeded(mEvent)));
        events.forEach((mEvent) => this.events.add(mEvent));
        from = next ?? undefined;
        page += 1;
      } while (from && page < MAX_PAGES);
      if (load !== this.loads) return;
      this.truncated = !!from;
      this.recount();
      this.update({ status: 'ready' });
    } catch {
      if (load !== this.loads) return;
      this.stale = true;
      // Votes already on screen stay there.
      if (this.state.status !== 'ready') this.update({ status: 'failed' });
    }
  };

  /**
   * Shows my vote at once and sends it. One request at a time, so that quick taps reach the
   * server in order; taps made meanwhile are sent together, as the selection they led to.
   */
  public vote = async (
    picked: string[],
    build: (optionIds: string[]) => { type: string; content: object }
  ) => {
    this.wanted = picked;
    this.update({ sending: picked, sendFailed: false });
    if (this.busy) return;
    this.busy = true;
    try {
      while (this.wanted) {
        const { type, content } = build(this.wanted);
        this.wanted = undefined;
        // eslint-disable-next-line no-await-in-loop
        await this.send(type, content);
      }
      this.recount();
      this.update({ sending: undefined });
    } catch {
      this.wanted = undefined;
      this.update({ sending: undefined, sendFailed: true });
    } finally {
      this.busy = false;
    }
  };

  /** Sends an event about this poll. A failed one leaves nothing behind to send later. */
  public send = async (type: string, content: object): Promise<void> => {
    try {
      await this.mx.sendEvent(this.roomId, type as never, content as never);
    } catch (error) {
      const { event } = (error ?? {}) as { event?: MatrixEvent };
      if (event?.status === EventStatus.NOT_SENT) this.mx.cancelPendingEvent(event);
      throw error;
    }
  };
}

type PollStore = Map<string, PollVotes>;
const stores = new WeakMap<MatrixClient, PollStore>();

const keyOf = (roomId: string | undefined, pollId: string) => `${roomId} ${pollId}`;

/** One set of listeners per client, however many polls are on screen. */
const createStore = (mx: MatrixClient): PollStore => {
  const polls: PollStore = new Map();
  const find = (mEvent: MatrixEvent) => {
    const pollId = getPollReference(mEvent);
    return pollId ? polls.get(keyOf(mEvent.getRoomId(), pollId)) : undefined;
  };
  const inRoom = (room: Room) =>
    Array.from(polls)
      .filter(([key]) => key.startsWith(keyOf(room.roomId, '')))
      .map(([, votes]) => votes);

  mx.on(RoomEvent.Timeline, (mEvent, room, toStartOfTimeline, removed) => {
    if (!removed) find(mEvent)?.add(mEvent);
  });
  mx.on(RoomEvent.LocalEchoUpdated, (mEvent) => find(mEvent)?.recount());
  mx.on(MatrixEventEvent.Decrypted, (mEvent) => find(mEvent)?.add(mEvent));
  mx.on(RoomEvent.Redaction, (redaction, room) => {
    // Since room version 11 the ID is in the content.
    const target = redaction.event.redacts ?? redaction.getContent().redacts;
    if (typeof target === 'string') inRoom(room).forEach((votes) => votes.remove(target));
  });
  mx.on(RoomEvent.TimelineReset, (room) => {
    if (room) inRoom(room).forEach((votes) => votes.invalidate());
  });
  return polls;
};

export const getPollVotes = (mx: MatrixClient, room: Room, pollId: string): PollVotes => {
  let store = stores.get(mx);
  if (!store) {
    store = createStore(mx);
    stores.set(mx, store);
  }
  const key = keyOf(room.roomId, pollId);
  let votes = store.get(key);
  if (!votes) {
    votes = new PollVotes(mx, room.roomId, pollId);
    store.set(key, votes);
  }
  return votes;
};
