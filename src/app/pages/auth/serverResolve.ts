import { createClient } from 'matrix-js-sdk';
import { AutoDiscoveryInfo, SpecVersions, autoDiscovery, specVersions } from '../../cs-api';
import { AuthFlows } from '../../hooks/useAuthFlows';
import { fetchAuthFlows } from '../../components/AuthFlowsLoader';

/**
 * Turns what a person typed into a server name: no surrounding spaces, no
 * trailing slashes and no `https://` (which is the default). `http://` is kept
 * so local development servers keep working.
 */
export const normalizeServer = (input: string): string => {
  let value = input.trim().replace(/\/+$/, '');
  value = value.replace(/^https:\/\//i, '');
  if (/^http:\/\//i.test(value)) {
    value = `http://${value.slice('http://'.length)}`;
  }
  return value.replace(/\/+$/, '');
};

const HOST_PATTERN =
  /^(?:http:\/\/)?(?:localhost|(?:\d{1,3}\.){3}\d{1,3}|(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}|\[[0-9a-f:]+\])(?::\d{1,5})?$/i;

/** Whether a normalized server name looks like a host, with an optional port. */
export const isValidServer = (server: string): boolean => HOST_PATTERN.test(server);

export type ServerResolveErrorKind = 'not_found' | 'no_response';

export class ServerResolveError extends Error {
  kind: ServerResolveErrorKind;

  constructor(kind: ServerResolveErrorKind) {
    super(kind);
    this.kind = kind;
  }
}

export type ResolvedServer = {
  serverName: string;
  discovery: AutoDiscoveryInfo;
  specVersions: SpecVersions;
  authFlows: AuthFlows;
};

const REQUEST_TIMEOUT = 15000;

/** `fetch` that gives up after a while, so an unresponsive host fails clearly. */
const fetchWithTimeout: typeof fetch = async (input, init) => {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } finally {
    window.clearTimeout(timer);
  }
};

const cache = new Map<string, ResolvedServer>();
const pending = new Map<string, Promise<ResolvedServer>>();

const resolve = async (serverName: string, allowRegistration: boolean) => {
  const [discoveryError, discovery] = await autoDiscovery(fetchWithTimeout, serverName);
  if (discoveryError || !discovery) throw new ServerResolveError('not_found');
  const baseUrl = discovery['m.homeserver'].base_url;

  // Tell "nobody answered" apart from "something answered, but not Matrix".
  let versionsResponse: Response;
  try {
    versionsResponse = await fetchWithTimeout(`${baseUrl}/_matrix/client/versions`);
  } catch {
    throw new ServerResolveError('no_response');
  }
  if (versionsResponse.status >= 500) throw new ServerResolveError('no_response');
  let versions: SpecVersions;
  try {
    versions = await specVersions(() => Promise.resolve(versionsResponse), baseUrl);
  } catch {
    throw new ServerResolveError('not_found');
  }

  let authFlows: AuthFlows;
  try {
    authFlows = await fetchAuthFlows(createClient({ baseUrl }), allowRegistration);
  } catch {
    throw new ServerResolveError('no_response');
  }

  return { serverName, discovery, specVersions: versions, authFlows };
};

/**
 * Discovers a homeserver (.well-known and /versions) and loads its login and
 * registration flows. Successful results are kept for the session, so moving
 * between the sign-in steps does not repeat the requests.
 */
export const resolveServer = (
  serverName: string,
  allowRegistration: boolean
): Promise<ResolvedServer> => {
  const key = `${serverName}|${allowRegistration}`;
  const cached = cache.get(key);
  if (cached) return Promise.resolve(cached);
  const inFlight = pending.get(key);
  if (inFlight) return inFlight;
  const promise = resolve(serverName, allowRegistration)
    .then((result) => {
      cache.set(key, result);
      return result;
    })
    .finally(() => pending.delete(key));
  pending.set(key, promise);
  return promise;
};

export const getCachedServer = (
  serverName: string,
  allowRegistration: boolean
): ResolvedServer | undefined => cache.get(`${serverName}|${allowRegistration}`);

const LAST_SERVER_KEY = 'rimpo.auth.lastServer';

export const getLastServer = (): string | undefined => {
  try {
    return localStorage.getItem(LAST_SERVER_KEY) ?? undefined;
  } catch {
    return undefined;
  }
};

export const setLastServer = (serverName: string): void => {
  try {
    localStorage.setItem(LAST_SERVER_KEY, serverName);
  } catch {
    // Storage can be unavailable (private mode); remembering is optional.
  }
};
