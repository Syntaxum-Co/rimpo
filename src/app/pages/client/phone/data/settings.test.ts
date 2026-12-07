import { describe, expect, it } from 'vitest';
import {
  AuthType,
  ConditionKind,
  IPushRules,
  MatrixError,
  PushRuleKind,
  RuleId,
} from 'matrix-js-sdk';
import { VerificationStatus } from '../../../../hooks/useDeviceVerificationStatus';
import {
  getNotificationModeActions,
  NotificationMode,
} from '../../../../hooks/useNotificationMode';
import {
  combinedMode,
  isSettingsSection,
  ownProfileName,
  keywordError,
  keywordRules,
  passwordSession,
  recoveryRow,
  ruleGroupData,
  settingsFailureKey,
  signOutWarning,
  sortSessions,
  sessionName,
  THEME_LABELS,
  themeChoice,
  themeSettings,
  thisDeviceSecurity,
} from './settings';

const loud = getNotificationModeActions(NotificationMode.NotifyLoud);
const silent = getNotificationModeActions(NotificationMode.Notify);

describe('isSettingsSection', () => {
  it.each(['account', 'notifications', 'appearance', 'devices', 'about'])('knows %s', (s) => {
    expect(isSettingsSection(s)).toBe(true);
  });

  it.each([undefined, '', 'agents', 'general', 'Account'])('rejects %s', (s) => {
    expect(isSettingsSection(s)).toBe(false);
  });
});

describe('theme', () => {
  it('follows the system while the system theme is on', () => {
    expect(themeChoice({ useSystemTheme: true, themeId: 'dark-theme' })).toBe('system');
  });

  it('maps each fixed theme to its kind', () => {
    expect(themeChoice({ useSystemTheme: false, themeId: 'dark-theme' })).toBe('dark');
    expect(themeChoice({ useSystemTheme: false, themeId: 'butter-theme' })).toBe('dark');
    expect(themeChoice({ useSystemTheme: false, themeId: 'silver-theme' })).toBe('light');
    expect(themeChoice({ useSystemTheme: false, themeId: undefined })).toBe('light');
  });

  it('turns a choice into settings', () => {
    expect(themeSettings('system')).toEqual({ useSystemTheme: true });
    expect(themeSettings('light')).toEqual({ useSystemTheme: false, themeId: 'light-theme' });
    expect(themeSettings('dark')).toEqual({ useSystemTheme: false, themeId: 'dark-theme' });
  });
});

describe('notification groups', () => {
  const rules: IPushRules = {
    global: {
      underride: [
        { rule_id: RuleId.DM, default: true, enabled: true, actions: loud },
        { rule_id: RuleId.EncryptedDM, default: true, enabled: true, actions: silent },
        { rule_id: RuleId.Message, default: true, enabled: true, actions: [] },
        { rule_id: RuleId.EncryptedMessage, default: true, enabled: true, actions: [] },
      ],
      override: [
        {
          rule_id: RuleId.IsUserMention,
          default: true,
          enabled: true,
          actions: loud,
          conditions: [{ kind: ConditionKind.ContainsDisplayName }],
        },
      ],
      content: [
        { rule_id: 'deploy', default: false, enabled: true, actions: silent, pattern: 'deploy' },
        {
          rule_id: RuleId.ContainsUserName,
          default: true,
          enabled: true,
          actions: loud,
          pattern: 'alice',
        },
      ],
    },
  };

  it('combines the modes of a group, or calls it mixed', () => {
    expect(combinedMode([NotificationMode.OFF, NotificationMode.OFF])).toBe(NotificationMode.OFF);
    expect(combinedMode([NotificationMode.NotifyLoud, NotificationMode.Notify])).toBe('mixed');
    expect(combinedMode([])).toBeUndefined();
  });

  it('finds the rules of a group that the server has', () => {
    const direct = ruleGroupData(rules, 'direct', '@alice:server');
    expect(direct.map((r) => r.pushRule.rule_id)).toEqual([RuleId.DM, RuleId.EncryptedDM]);
    expect(direct.every((r) => r.kind === PushRuleKind.Underride)).toBe(true);
    const mentions = ruleGroupData(rules, 'mentions', '@alice:server');
    expect(mentions.map((r) => r.pushRule.rule_id)).toEqual([
      RuleId.IsUserMention,
      RuleId.ContainsUserName,
    ]);
  });

  it('falls back to the default rule when the server has none of the group', () => {
    const roomMentions = ruleGroupData({ global: {} }, 'room_mentions', '@alice:server');
    expect(roomMentions).toHaveLength(1);
    expect(roomMentions[0].pushRule.rule_id).toBe(RuleId.IsRoomMention);
    expect(roomMentions[0].kind).toBe(PushRuleKind.Override);
  });

  it('lists only the keywords people added', () => {
    expect(keywordRules(rules).map((r) => r.pattern)).toEqual(['deploy']);
  });

  it('checks a new keyword', () => {
    expect(keywordError('  ', ['deploy'])).toBe('empty');
    expect(keywordError('Deploy', ['deploy'])).toBe('taken');
    expect(keywordError('release', ['deploy'])).toBeUndefined();
  });
});

describe('device security', () => {
  it('asks to set up secure messaging when the account has none', () => {
    expect(
      thisDeviceSecurity({ crossSigningActive: false, status: VerificationStatus.Unverified })
    ).toBe('setup');
  });

  it('reports verified and unverified sessions', () => {
    expect(
      thisDeviceSecurity({ crossSigningActive: true, status: VerificationStatus.Verified })
    ).toBe('verified');
    expect(
      thisDeviceSecurity({ crossSigningActive: true, status: VerificationStatus.Unverified })
    ).toBe('unverified');
    expect(
      thisDeviceSecurity({ crossSigningActive: true, status: VerificationStatus.Unknown })
    ).toBe('checking');
  });

  it('warns before signing out only when encrypted messages are at stake', () => {
    const base = {
      hasEncryptedRoom: true,
      crossSigningActive: true,
      hasRecovery: true,
      status: VerificationStatus.Verified,
    };
    expect(signOutWarning(base)).toBeUndefined();
    // Cross-signing without a recovery key in secret storage cannot bring the keys back.
    expect(signOutWarning({ ...base, hasRecovery: false })).toBe('no_recovery');
    expect(signOutWarning({ ...base, status: VerificationStatus.Unverified })).toBe('unverified');
    expect(signOutWarning({ ...base, crossSigningActive: false })).toBe('no_recovery');
    expect(
      signOutWarning({ ...base, hasEncryptedRoom: false, crossSigningActive: false })
    ).toBeUndefined();
  });
});

describe('sessions', () => {
  it('puts the most recently active first and unknown times last', () => {
    const sorted = sortSessions([
      { device_id: 'A', last_seen_ts: 10 },
      { device_id: 'B' },
      { device_id: 'C', last_seen_ts: 30 },
    ]);
    expect(sorted.map((d) => d.device_id)).toEqual(['C', 'A', 'B']);
  });

  it('names a session by its display name, else its ID', () => {
    expect(sessionName({ device_id: 'ABC', display_name: ' Pixel ' })).toBe('Pixel');
    expect(sessionName({ device_id: 'ABC', display_name: '  ' })).toBe('ABC');
  });

  it('finds the password step of an interactive auth answer', () => {
    expect(
      passwordSession({
        session: 's1',
        flows: [{ stages: [AuthType.Sso] }, { stages: [AuthType.Password] }],
        params: {},
      })
    ).toBe('s1');
    expect(
      passwordSession({ session: 's1', flows: [{ stages: [AuthType.Sso] }], params: {} })
    ).toBe(undefined);
  });
});

describe('settingsFailureKey', () => {
  const matrixError = (errcode: string, httpStatus = 400) =>
    new MatrixError({ errcode, error: 'raw server text' }, httpStatus);

  it('maps known failures to plain language', () => {
    expect(settingsFailureKey(matrixError('M_FORBIDDEN', 401))).toBe(
      'Phone.settings.error_password'
    );
    expect(settingsFailureKey(matrixError('M_LIMIT_EXCEEDED', 429))).toBe(
      'Phone.settings.error_rate'
    );
    expect(settingsFailureKey(new TypeError('Failed to fetch'))).toBe(
      'Phone.settings.error_network'
    );
    expect(settingsFailureKey(matrixError('M_UNKNOWN', 500))).toBe('Phone.settings.error_generic');
    expect(settingsFailureKey('nope')).toBe('Phone.settings.error_generic');
  });
});

describe('recoveryRow', () => {
  it('is set up only when secret storage really has a key', () => {
    expect(recoveryRow({ hasRecovery: true, security: 'verified' })).toEqual({
      state: 'on',
      action: undefined,
    });
    // Cross-signing alone (made by another app without secret storage) is not a recovery key.
    expect(recoveryRow({ hasRecovery: false, security: 'verified' }).state).not.toBe('on');
  });

  it('sends an unverified device with a recovery key to verify with it', () => {
    expect(recoveryRow({ hasRecovery: true, security: 'unverified' })).toEqual({
      state: 'on',
      action: 'verify',
    });
  });

  it('offers setup when the account has no secure messaging at all', () => {
    expect(recoveryRow({ hasRecovery: false, security: 'setup' })).toEqual({
      state: 'off',
      action: 'setup',
    });
  });

  it('never offers the setup that would replace an existing identity', () => {
    // Setting up anew resets cross-signing; that stays a deliberate desktop action.
    expect(recoveryRow({ hasRecovery: false, security: 'verified' })).toEqual({
      state: 'off_elsewhere',
      action: undefined,
    });
    expect(recoveryRow({ hasRecovery: false, security: 'unverified' }).action).toBe('verify');
  });

  it('waits while the state is unknown', () => {
    expect(recoveryRow({ hasRecovery: false, security: 'checking' })).toEqual({
      state: 'checking',
      action: undefined,
    });
  });
});

describe('THEME_LABELS', () => {
  it('labels every theme choice', () => {
    expect(Object.keys(THEME_LABELS).sort()).toEqual(['dark', 'light', 'system']);
  });
});

describe('ownProfileName', () => {
  it('keeps a name the account has set', () => {
    expect(ownProfileName('@bob:example.org', 'Bob')).toBe('Bob');
  });

  it('treats the Matrix ID placeholder of a profile not yet loaded as no name', () => {
    expect(ownProfileName('@bob:example.org', '@bob:example.org')).toBeUndefined();
    expect(ownProfileName('@bob:example.org', undefined)).toBeUndefined();
    expect(ownProfileName('@bob:example.org', '')).toBeUndefined();
  });
});
