import { useCallback, useEffect, useState } from 'react';
import { getNotificationState, usePermissionState } from '../../../hooks/usePermission';
import {
  hasNativeNotifications,
  NOTIFICATION_PERMISSION_EVENT,
} from '../../../plugins/nativeNotifications';
import {
  androidNotificationBridge,
  AndroidNotificationPermission,
} from '../../../utils/androidNotifications';

/** The permission of the Linux and macOS apps; undefined elsewhere, where the browser knows. */
const useNativePermission = (): PermissionState | undefined => {
  const [permission, setPermission] = useState(getNotificationState);
  useEffect(() => {
    const refresh = () => setPermission(getNotificationState());
    refresh();
    window.addEventListener(NOTIFICATION_PERMISSION_EVENT, refresh);
    return () => window.removeEventListener(NOTIFICATION_PERMISSION_EVENT, refresh);
  }, []);
  return hasNativeNotifications() ? permission : undefined;
};

export type SystemNotificationPermission = {
  /** Whether the Android app's bridge answers for the permission (else the browser does). */
  android: boolean;
  permission: PermissionState | AndroidNotificationPermission | undefined;
  request: () => void;
};

/** The notification permission of the Android app, or of the browser, and how to ask for it. */
export const useSystemNotificationPermission = (): SystemNotificationPermission => {
  const webPermission = usePermissionState('notifications', getNotificationState());
  const nativePermission = useNativePermission();
  const bridge = androidNotificationBridge();
  const [androidPermission, setAndroidPermission] = useState<AndroidNotificationPermission>();

  useEffect(() => {
    if (!bridge) return undefined;
    const refresh = () => bridge.postMessage('state');
    bridge.onmessage = ({ data }) => {
      if (data === 'prompt' || data === 'granted' || data === 'denied') setAndroidPermission(data);
    };
    refresh();
    window.addEventListener('focus', refresh);
    return () => {
      window.removeEventListener('focus', refresh);
      bridge.onmessage = null;
    };
  }, [bridge]);

  const request = useCallback(() => {
    if (bridge) bridge.postMessage('request');
    else window.Notification.requestPermission();
  }, [bridge]);

  return {
    android: !!bridge,
    permission: bridge ? androidPermission : nativePermission ?? webPermission,
    request,
  };
};
