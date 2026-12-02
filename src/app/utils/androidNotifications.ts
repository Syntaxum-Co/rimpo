export type AndroidNotificationPermission = 'prompt' | 'granted' | 'denied';

type AndroidNotificationBridge = {
  postMessage: (command: 'state' | 'request' | 'message' | 'invite') => void;
  onmessage: ((event: MessageEvent<string>) => void) | null;
};

export const androidNotificationBridge = () =>
  (window as Window & { rimpoAndroidNotifications?: AndroidNotificationBridge })
    .rimpoAndroidNotifications;
