import { useEffect, useRef, useState } from 'react';
import { HTTPError } from 'matrix-js-sdk';
import { useTranslation } from 'react-i18next';
import { useMatrixClient } from '../../hooks/useMatrixClient';
import { cleanStatus, isLeftOver, wantedStatus } from './statusContent';
import { useInCall, useInEvent, useOwnStatus } from './useOwnStatus';

const TICK_MS = 30_000;

const retryDelay = (error: HTTPError): number => {
  try {
    return Math.min(Math.max(error.getRetryAfterMs() ?? 0, 1000), TICK_MS) + 50;
  } catch {
    return TICK_MS;
  }
};

/**
 * Keeps the person's status right while the app runs: in a call, in an event, or what they
 * set. It is the status of their Matrix presence, so other Matrix apps show it too.
 */
export function StatusFeature() {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const [own] = useOwnStatus();
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), TICK_MS);
    return () => window.clearInterval(timer);
  }, []);
  const inCall = useInCall(now);
  const inEvent = useInEvent(now, own.event);
  const wanted = wantedStatus(
    own,
    { inCall, inEvent, now },
    { call: t('Status.in_call'), event: t('Status.in_event') }
  );

  // What this device last said; undefined until it looked at what was there.
  const said = useRef<{ status?: string }>();
  const latest = useRef({ wanted, own });
  latest.current = { wanted, own };
  const busy = useRef(false);
  const retry = useRef<number>();
  useEffect(() => () => window.clearTimeout(retry.current), []);

  useEffect(() => {
    const say = async () => {
      if (busy.current) return;
      busy.current = true;
      try {
        if (!said.current) {
          const { status_msg: message } = await mx.getPresence(mx.getSafeUserId());
          const current = cleanStatus(message) || undefined;
          const stays = !latest.current.wanted && !isLeftOver(current, latest.current.own);
          said.current = { status: stays ? undefined : current };
        }
        // Things may change while the server answers.
        while (said.current.status !== latest.current.wanted) {
          const status: string | undefined = latest.current.wanted;
          // eslint-disable-next-line no-await-in-loop
          await mx.setPresence({ presence: 'online', status_msg: status });
          said.current = { status };
        }
      } catch (error) {
        // Offline, or a server without presence: the next tick tries again. Servers take few
        // changes of presence, each sync being one, so the wait they ask for is kept to.
        if (error instanceof HTTPError && error.isRateLimitError()) {
          window.clearTimeout(retry.current);
          retry.current = window.setTimeout(say, retryDelay(error));
        }
      } finally {
        busy.current = false;
      }
    };
    say();
  }, [mx, wanted, now]);

  return null;
}
