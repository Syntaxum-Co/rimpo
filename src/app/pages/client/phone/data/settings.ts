import {
  AuthType,
  IAuthData,
  IMyDevice,
  IPushRule,
  IPushRules,
  MatrixError,
  PushRuleKind,
  RuleId,
} from 'matrix-js-sdk';
import { VerificationStatus } from '../../../../hooks/useDeviceVerificationStatus';
import { getNotificationMode, NotificationMode } from '../../../../hooks/useNotificationMode';
import { getPushRule, PushRuleData } from '../../../../hooks/usePushRule';
import { getSupportedUIAFlows } from '../../../../utils/matrix-uia';
import {
  DefaultAtRoomNotification,
  DefaultContainsDisplayName,
  DefaultIsRoomMention,
  getAllMessageDefaultRule,
  getDefaultContainsUsername,
  getDefaultIsUserMention,
} from '../../../../features/settings/notifications/defaultPushRules';

/* Sections */

export const SETTINGS_SECTIONS = [
  'account',
  'notifications',
  'appearance',
  'devices',
  'about',
] as const;

export type SettingsSection = typeof SETTINGS_SECTIONS[number];

export const isSettingsSection = (value: string | undefined): value is SettingsSection =>
  (SETTINGS_SECTIONS as readonly string[]).includes(value ?? '');

/* Profile */

/**
 * The account's own display name, if it has set one. Until the profile loads, the SDK's User
 * holds the Matrix ID as its display name: that is a placeholder, not a name.
 */
export const ownProfileName = (userId: string, name: string | undefined): string | undefined =>
  name && name !== userId ? name : undefined;

/* Theme: the phone offers the system's, light or dark */

export type ThemeChoice = 'system' | 'light' | 'dark';

/** Translation keys for each choice, shared by the list summary and the Appearance picker. */
export const THEME_LABELS: Record<ThemeChoice, string> = {
  system: 'Phone.settings.theme_system',
  light: 'Phone.settings.theme_light',
  dark: 'Phone.settings.theme_dark',
};

const DARK_THEME_IDS = ['dark-theme', 'butter-theme'];

export const themeChoice = ({
  useSystemTheme,
  themeId,
}: {
  useSystemTheme: boolean;
  themeId?: string;
}): ThemeChoice => {
  if (useSystemTheme) return 'system';
  return DARK_THEME_IDS.includes(themeId ?? '') ? 'dark' : 'light';
};

export const themeSettings = (
  choice: ThemeChoice
): { useSystemTheme: boolean; themeId?: string } => {
  if (choice === 'system') return { useSystemTheme: true };
  return { useSystemTheme: false, themeId: choice === 'dark' ? 'dark-theme' : 'light-theme' };
};

/* Notifications: the phone sets related push rules together */

export type RuleGroup = 'direct' | 'rooms' | 'mentions' | 'room_mentions';

/** Mentions are highlighted, as in Cinny's "Special messages". */
export const HIGHLIGHT_GROUPS: readonly RuleGroup[] = ['mentions', 'room_mentions'];

const groupDefaults = (group: RuleGroup, userId: string): PushRuleData[] => {
  const localpart = userId.replace(/^@/, '').split(':')[0];
  switch (group) {
    case 'direct':
      return [
        getAllMessageDefaultRule(RuleId.DM, false, true),
        getAllMessageDefaultRule(RuleId.EncryptedDM, true, true),
      ];
    case 'rooms':
      return [
        getAllMessageDefaultRule(RuleId.Message, false, false),
        getAllMessageDefaultRule(RuleId.EncryptedMessage, true, false),
      ];
    case 'mentions':
      return [
        getDefaultIsUserMention(userId),
        DefaultContainsDisplayName,
        getDefaultContainsUsername(localpart),
      ];
    default:
      return [DefaultIsRoomMention, DefaultAtRoomNotification];
  }
};

/**
 * The push rules a group changes: those the server has, in the group's order. A server that
 * has none of them gets the first default, as Cinny's settings would set it.
 */
export const ruleGroupData = (
  pushRules: IPushRules,
  group: RuleGroup,
  userId: string
): PushRuleData[] => {
  const defaults = groupDefaults(group, userId);
  const found = defaults
    .map(({ pushRule }) => getPushRule(pushRules, pushRule.rule_id))
    .filter((data): data is PushRuleData => !!data);
  return found.length > 0 ? found : defaults.slice(0, 1);
};

/** One mode for several rules, or `mixed` when they differ. */
export const combinedMode = (modes: NotificationMode[]): NotificationMode | 'mixed' | undefined => {
  if (modes.length === 0) return undefined;
  return modes.every((mode) => mode === modes[0]) ? modes[0] : 'mixed';
};

export const ruleMode = (rule: IPushRule): NotificationMode =>
  rule.enabled === false ? NotificationMode.OFF : getNotificationMode(rule.actions);

/** The keywords people added: content rules that are not the server's own. */
export const keywordRules = (pushRules: IPushRules): IPushRule[] =>
  (pushRules.global.content ?? []).filter(
    (rule) => rule.default === false && typeof rule.pattern === 'string'
  );

export const KEYWORD_KIND = PushRuleKind.ContentSpecific;

export const keywordError = (text: string, existing: string[]): 'empty' | 'taken' | undefined => {
  const keyword = text.trim().toLowerCase();
  if (!keyword) return 'empty';
  if (existing.some((pattern) => pattern.toLowerCase() === keyword)) return 'taken';
  return undefined;
};

/* Devices and security */

export type DeviceSecurity = 'setup' | 'verified' | 'unverified' | 'checking';

/** This session's state as Devices & security shows it. */
export const thisDeviceSecurity = ({
  crossSigningActive,
  status,
}: {
  crossSigningActive: boolean;
  status: VerificationStatus;
}): DeviceSecurity => {
  if (!crossSigningActive) return 'setup';
  if (status === VerificationStatus.Verified) return 'verified';
  if (status === VerificationStatus.Unverified) return 'unverified';
  return 'checking';
};

export type RecoveryRow = {
  /** on: secret storage has a key. off_elsewhere: no key, but an identity a new setup would replace. */
  state: 'on' | 'off' | 'off_elsewhere' | 'checking';
  /** What a tap does: verify this device (with the key or another device) or set up from scratch. */
  action?: 'verify' | 'setup';
};

/**
 * The recovery key row. It follows secret storage itself, not cross-signing: an identity made
 * by another app may have no recovery key. Setting up anew resets cross-signing, so the phone
 * offers it only when the account has no identity yet.
 */
export const recoveryRow = ({
  hasRecovery,
  security,
}: {
  hasRecovery: boolean;
  security: DeviceSecurity;
}): RecoveryRow => {
  if (security === 'setup') return { state: hasRecovery ? 'on' : 'off', action: 'setup' };
  if (security === 'checking') return { state: hasRecovery ? 'on' : 'checking', action: undefined };
  const action = security === 'unverified' ? 'verify' : undefined;
  return { state: hasRecovery ? 'on' : 'off_elsewhere', action };
};

/** Why signing out could cost encrypted messages, as Cinny's logout dialog warns. */
export const signOutWarning = ({
  hasEncryptedRoom,
  crossSigningActive,
  hasRecovery,
  status,
}: {
  hasEncryptedRoom: boolean;
  crossSigningActive: boolean;
  /** Secret storage holds a recovery key (see recoveryRow). */
  hasRecovery: boolean;
  status: VerificationStatus;
}): 'unverified' | 'no_recovery' | undefined => {
  if (!hasEncryptedRoom) return undefined;
  if (!crossSigningActive || !hasRecovery) return 'no_recovery';
  return status === VerificationStatus.Unverified ? 'unverified' : undefined;
};

type SessionLike = Pick<IMyDevice, 'device_id'> & Partial<IMyDevice>;

/** The most recently active first; sessions without a time last. */
export const sortSessions = <T extends SessionLike>(devices: T[]): T[] =>
  [...devices].sort((a, b) => (b.last_seen_ts ?? -1) - (a.last_seen_ts ?? -1));

export const sessionName = (device: SessionLike): string =>
  device.display_name?.trim() || device.device_id;

/**
 * The UIA session to answer with a password, when the server offers a password-only flow
 * (Cinny's in-app stages). Undefined when it needs a step the phone cannot do.
 */
export const passwordSession = (authData: IAuthData): string | undefined => {
  const flows = getSupportedUIAFlows(authData.flows ?? [], [AuthType.Password]);
  return flows.length > 0 ? authData.session ?? undefined : undefined;
};

/* Failures, in plain language */

export type SettingsFailureKey =
  | 'Phone.settings.error_password'
  | 'Phone.settings.error_rate'
  | 'Phone.settings.error_network'
  | 'Phone.settings.error_generic';

export const settingsFailureKey = (error: unknown): SettingsFailureKey => {
  if (error instanceof MatrixError) {
    if (error.errcode === 'M_FORBIDDEN' && error.httpStatus === 401) {
      return 'Phone.settings.error_password';
    }
    if (error.errcode === 'M_LIMIT_EXCEEDED' || error.httpStatus === 429) {
      return 'Phone.settings.error_rate';
    }
    return 'Phone.settings.error_generic';
  }
  if (error instanceof TypeError || (error instanceof Error && error.name === 'ConnectionError')) {
    return 'Phone.settings.error_network';
  }
  return 'Phone.settings.error_generic';
};
