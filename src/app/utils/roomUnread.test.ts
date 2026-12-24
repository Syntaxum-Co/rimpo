import { MatrixClient, Room } from 'matrix-js-sdk';
import { describe, expect, it, vi } from 'vitest';
import { isNotesRoom } from '../features/notes/notesRoom';
import { roomHaveUnread } from './room';

vi.mock('../features/notes/notesRoom', () => ({ isNotesRoom: vi.fn() }));

const mx = { getUserId: () => '@me:x' } as MatrixClient;
const room = {
  getEventReadUpTo: () => null,
  getLiveTimeline: () => ({ getEvents: () => [] }),
} as unknown as Room;

describe('roomHaveUnread', () => {
  it('is never so in the conversation with oneself', () => {
    vi.mocked(isNotesRoom).mockReturnValue(false);
    expect(roomHaveUnread(mx, room)).toBe(true);
    vi.mocked(isNotesRoom).mockReturnValue(true);
    expect(roomHaveUnread(mx, room)).toBe(false);
  });
});
