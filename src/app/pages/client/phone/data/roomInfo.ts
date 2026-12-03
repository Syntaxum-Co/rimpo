/**
 * The Room info screen over a room route: `/home/<room>/` or `/home/<room>/<event>/` (also
 * under `/direct/` and `/<space>/`) → `<base>/<room>/info/`. `eventId` is the route's decoded
 * event parameter; its encoded form is the last path segment.
 */
export const roomInfoPath = (pathname: string, eventId?: string): string => {
  let base = pathname.endsWith('/') ? pathname : `${pathname}/`;
  if (eventId) base = base.slice(0, base.lastIndexOf('/', base.length - 2) + 1);
  return `${base}info/`;
};
