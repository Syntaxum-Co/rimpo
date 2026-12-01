import 'matrix-js-sdk/lib/@types/event';

declare module 'matrix-js-sdk/lib/@types/event' {
  interface AccountDataEvents {
    [eventType: string]: unknown;
  }

  interface RoomAccountDataEvents {
    [eventType: string]: unknown;
  }

  interface StateEvents {
    'im.ponies.room_emotes': { images?: Record<string, unknown> };
  }
}
