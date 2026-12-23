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

const replaceLast = (pathname: string, from: string, to: string): string => {
  const base = pathname.endsWith('/') ? pathname : `${pathname}/`;
  return base.endsWith(`/${from}/`) ? `${base.slice(0, -(from.length + 1))}${to}/` : base;
};

/** Room settings, opened from Room info: `<base>/<room>/info/` → `<base>/<room>/settings/`. */
export const roomSettingsPath = (infoPathname: string): string =>
  replaceLast(infoPathname, 'info', 'settings');

/** Room info, the parent of Room settings: `<base>/<room>/settings/` → `<base>/<room>/info/`. */
export const roomInfoPathOfSettings = (settingsPathname: string): string =>
  replaceLast(settingsPathname, 'settings', 'info');

/** Roles and permissions, under Room settings or a space's lobby: `<parent>/roles/`. */
export const rolesPath = (parentPathname: string): string =>
  `${parentPathname.endsWith('/') ? parentPathname : `${parentPathname}/`}roles/`;

/** The screen Roles and permissions was pushed from: `<parent>/roles/` → `<parent>/`. */
export const parentOfRoles = (rolesPathname: string): string =>
  rolesPathname.replace(/roles\/?$/, '');
