/**
 * The room route's own part, without an event: `/home/<room>/` or `/home/<room>/<event>/` (also
 * under `/direct/` and `/<space>/`) → `<base>/<room>/`. `eventId` is the route's decoded event
 * parameter; its encoded form is the last path segment.
 */
const roomBasePath = (pathname: string, eventId?: string): string => {
  const base = pathname.endsWith('/') ? pathname : `${pathname}/`;
  return eventId ? base.slice(0, base.lastIndexOf('/', base.length - 2) + 1) : base;
};

/** The Room info screen over a room route: `<base>/<room>/info/`. */
export const roomInfoPath = (pathname: string, eventId?: string): string =>
  `${roomBasePath(pathname, eventId)}info/`;

/** The thread screen over a room route: `<base>/<room>/thread/<root>/`. */
export const roomThreadPath = (
  pathname: string,
  eventId: string | undefined,
  rootId: string
): string => `${roomBasePath(pathname, eventId)}thread/${encodeURIComponent(rootId)}/`;

/** The room a thread screen sits over: `<base>/<room>/thread/<root>/` → `<base>/<room>/`. */
export const roomPathOfThread = (pathname: string): string => {
  const base = pathname.endsWith('/') ? pathname : `${pathname}/`;
  const at = base.lastIndexOf('/thread/');
  return at === -1 ? base : base.slice(0, at + 1);
};
