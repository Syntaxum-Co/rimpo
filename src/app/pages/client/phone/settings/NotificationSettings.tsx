import React, { useCallback, useMemo, useState } from 'react';
import { IPushRule, IPushRules } from 'matrix-js-sdk';
import { Icon } from 'folds';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../../../icons';
import { useMatrixClient } from '../../../../hooks/useMatrixClient';
import { useAccountData } from '../../../../hooks/useAccountData';
import { AccountDataEvent } from '../../../../../types/matrix/accountData';
import {
  getNotificationModeActions,
  NotificationMode,
} from '../../../../hooks/useNotificationMode';
import { useSetting } from '../../../../state/hooks/settings';
import { settingsAtom } from '../../../../state/settings';
import {
  BACKGROUND_SUMMARIES,
  hasAndroidBackground,
  useAndroidBackground,
} from '../../../../plugins/android/background';
import {
  androidNotification,
  androidNotificationBridge,
} from '../../../../utils/androidNotifications';
import { canKeepRunning } from '../../../../plugins/closedWindow';
import { useRunAfterClosing } from '../../../../features/settings/notifications/useRunAfterClosing';
import { useSystemNotificationPermission } from '../../../../features/settings/notifications/useSystemNotificationPermission';
import { getSettingsPath } from '../../../pathUtils';
import {
  afterLayersClose,
  FormScreen,
  ListRow,
  PickerSheet,
  Section,
  SwitchRow,
  TextEditSheet,
  ValueRow,
} from '../chrome';
import { usePhoneBack } from '../hooks/usePhoneBack';
import {
  combinedMode,
  HIGHLIGHT_GROUPS,
  KEYWORD_KIND,
  keywordError,
  keywordRules,
  RuleGroup,
  ruleGroupData,
  ruleMode,
} from '../data/settings';
import { RowIcon, WarningSummary } from './common';
import * as formCss from '../chrome/forms.css';
import * as css from './settings.css';

const MODE_LABELS: Record<NotificationMode | 'mixed', string> = {
  [NotificationMode.NotifyLoud]: 'Phone.settings.mode_loud',
  [NotificationMode.Notify]: 'Phone.settings.mode_silent',
  [NotificationMode.OFF]: 'Phone.settings.mode_off',
  mixed: 'Phone.settings.mode_mixed',
};

const MODES = [NotificationMode.NotifyLoud, NotificationMode.Notify, NotificationMode.OFF];

const GROUP_TITLES: Record<RuleGroup, string> = {
  direct: 'Phone.settings.direct_messages',
  rooms: 'Phone.settings.rooms',
  mentions: 'Phone.settings.mentions',
  room_mentions: 'Phone.settings.room_mentions',
};

/** How messages arrive while the app is closed, right under the switch that shows them at all. */
function BackgroundRows() {
  const { t } = useTranslation();
  const [background, setBackground] = useSetting(settingsAtom, 'backgroundNotifications');
  const { state, askBattery } = useAndroidBackground();
  const summary = BACKGROUND_SUMMARIES[state?.state ?? 'connected'];
  let hint: React.ReactNode = t('Phone.background.off');
  if (background && state) {
    hint = summary.problem ? <WarningSummary>{t(summary.text)}</WarningSummary> : t(summary.text);
  }
  const limited = !!state && (!state.battery || state.restricted);

  return (
    <>
      <SwitchRow
        title={t('Phone.background.title')}
        subtitle={hint}
        checked={background}
        onChange={setBackground}
      />
      {background && state && (
        <ValueRow
          title={t('Phone.background.battery')}
          value={
            limited ? (
              <WarningSummary>{t('Phone.background.battery_limited')}</WarningSummary>
            ) : (
              t('Phone.background.battery_free')
            )
          }
          onClick={limited ? askBattery : undefined}
        />
      )}
    </>
  );
}

/** In a narrow window of the desktop apps. */
function RunAfterClosingRow() {
  const { title, hint, on, setOn } = useRunAfterClosing();
  return <SwitchRow title={title} subtitle={hint} checked={on} onChange={setOn} />;
}

/** Shows one as the app would, to see that Android lets it through. */
function TestRow() {
  const { t } = useTranslation();
  return (
    <ListRow
      height={56}
      title={t('Phone.background.test')}
      onClick={() =>
        androidNotificationBridge()?.postMessage(
          androidNotification({
            type: 'about',
            title: t('Phone.background.test_title'),
            body: t('Phone.background.test_text'),
          })
        )
      }
    />
  );
}

type Picking = { kind: 'group'; group: RuleGroup } | { kind: 'keyword'; rule: IPushRule };

const usePushRules = (): IPushRules => {
  const event = useAccountData(AccountDataEvent.PushRules);
  return useMemo(() => event?.getContent<IPushRules>() ?? { global: {} }, [event]);
};

/**
 * Notifications: this device's switches, then the account's push rules as Cinny's settings
 * set them, grouped the way people think of them (encrypted and plain rooms together), and
 * keywords. Every change is a push rule write; the homeserver applies it.
 */
export function NotificationSettings() {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const back = usePhoneBack(getSettingsPath());
  const userId = mx.getSafeUserId();
  const pushRules = usePushRules();
  const system = useSystemNotificationPermission();
  const [showNotifications, setShowNotifications] = useSetting(settingsAtom, 'showNotifications');
  const [sound, setSound] = useSetting(settingsAtom, 'isNotificationSounds');
  const [picking, setPicking] = useState<Picking>();
  const [lastPicking, setLastPicking] = useState<Picking>();
  const [adding, setAdding] = useState(false);
  const [keywordProblem, setKeywordProblem] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  if (picking && picking !== lastPicking) setLastPicking(picking);
  const shownPicking = picking ?? lastPicking;
  const closePicker = useCallback(() => setPicking(undefined), []);

  const keywords = keywordRules(pushRules);

  const groupMode = (group: RuleGroup) =>
    combinedMode(ruleGroupData(pushRules, group, userId).map(({ pushRule }) => ruleMode(pushRule)));

  const run = async (change: () => Promise<unknown>) => {
    setFailed(false);
    try {
      await change();
    } catch {
      setFailed(true);
    }
  };

  const setGroupMode = (group: RuleGroup, mode: NotificationMode) =>
    run(() =>
      Promise.all(
        ruleGroupData(pushRules, group, userId).map(async ({ kind, pushRule }) => {
          const actions = getNotificationModeActions(mode, {
            highlight: HIGHLIGHT_GROUPS.includes(group),
          });
          await mx.setPushRuleActions('global', kind, pushRule.rule_id, actions);
          if (mode !== NotificationMode.OFF && pushRule.enabled === false) {
            await mx.setPushRuleEnabled('global', kind, pushRule.rule_id, true);
          }
        })
      )
    );

  const setKeywordMode = (rule: IPushRule, mode: NotificationMode) =>
    run(() =>
      mx.setPushRuleActions(
        'global',
        KEYWORD_KIND,
        rule.rule_id,
        getNotificationModeActions(mode, { highlight: true })
      )
    );

  const removeKeyword = (rule: IPushRule) =>
    run(() => mx.deletePushRule('global', KEYWORD_KIND, rule.rule_id));

  const addKeyword = async (text: string) => {
    const problem = keywordError(
      text,
      keywords.map((rule) => rule.pattern ?? '')
    );
    if (problem) {
      setKeywordProblem(
        t(problem === 'empty' ? 'Phone.settings.keyword_empty' : 'Phone.settings.keyword_taken')
      );
      return;
    }
    const keyword = text.trim();
    setBusy(true);
    setKeywordProblem(undefined);
    try {
      // As Cinny adds them: silent, highlighted.
      await mx.addPushRule('global', KEYWORD_KIND, keyword, {
        actions: getNotificationModeActions(NotificationMode.Notify, { highlight: true }),
        pattern: keyword,
      });
      setAdding(false);
    } catch {
      setKeywordProblem(t('Phone.common.error_notifications'));
    } finally {
      setBusy(false);
    }
  };

  const groupRow = (group: RuleGroup) => {
    const mode = groupMode(group);
    return (
      <ValueRow
        key={group}
        title={t(GROUP_TITLES[group])}
        value={mode ? t(MODE_LABELS[mode]) : ''}
        onClick={() => setPicking({ kind: 'group', group })}
      />
    );
  };

  let systemHint: React.ReactNode = t('Phone.settings.show_notifications_hint');
  if (system.permission === 'denied') {
    systemHint = (
      <WarningSummary>
        {t(
          system.android
            ? 'Phone.settings.notifications_blocked_android'
            : 'Phone.settings.notifications_blocked'
        )}
      </WarningSummary>
    );
  }

  let pickerTitle = '';
  let pickerMode: NotificationMode | undefined;
  if (shownPicking?.kind === 'group') {
    pickerTitle = t(GROUP_TITLES[shownPicking.group]);
    const mode = groupMode(shownPicking.group);
    pickerMode = mode === 'mixed' ? undefined : mode;
  } else if (shownPicking) {
    pickerTitle = t('Phone.settings.keyword_title', { keyword: shownPicking.rule.pattern });
    pickerMode = ruleMode(shownPicking.rule);
  }

  return (
    <FormScreen title={t('Phone.settings.notifications')} onBack={back} data-phone-settings>
      {failed && (
        <p role="alert" className={formCss.inlineAlert}>
          <span className={formCss.warningNoteIcon}>
            <Icon src={Icons.Warning} size="100" aria-hidden />
          </span>
          <span>{t('Phone.common.error_notifications')}</span>
        </p>
      )}
      <Section title={t('Phone.settings.this_device')}>
        <SwitchRow
          title={t('Phone.settings.show_notifications')}
          subtitle={systemHint}
          checked={system.permission === 'granted' && showNotifications}
          disabled={system.permission === 'denied'}
          onChange={(on) => {
            if (on && system.permission !== 'granted') system.request();
            setShowNotifications(on);
          }}
        />
        {system.permission === 'granted' && showNotifications && hasAndroidBackground() && (
          <BackgroundRows />
        )}
        {canKeepRunning() && <RunAfterClosingRow />}
        <SwitchRow
          title={t('Phone.settings.sound')}
          subtitle={t('Phone.settings.sound_hint')}
          checked={sound}
          onChange={setSound}
        />
        {system.permission === 'granted' && hasAndroidBackground() && <TestRow />}
      </Section>
      <Section title={t('Phone.settings.messages_section')}>
        {groupRow('direct')}
        {groupRow('rooms')}
      </Section>
      <Section title={t('Phone.settings.mentions_section')}>
        {groupRow('mentions')}
        {groupRow('room_mentions')}
      </Section>
      <Section title={t('Phone.settings.keywords_section')}>
        <p className={formCss.sectionNote}>{t('Phone.settings.keywords_note')}</p>
        {keywords.map((rule) => (
          <ValueRow
            key={rule.rule_id}
            title={t('Phone.settings.keyword_title', { keyword: rule.pattern })}
            value={t(MODE_LABELS[ruleMode(rule)])}
            onClick={() => setPicking({ kind: 'keyword', rule })}
          />
        ))}
        <ListRow
          height={56}
          leading={<RowIcon src={Icons.Plus} />}
          title={<span className={formCss.choiceCheck}>{t('Phone.settings.add_keyword')}</span>}
          onClick={() => {
            setKeywordProblem(undefined);
            setAdding(true);
          }}
        />
      </Section>

      <PickerSheet
        open={!!picking}
        onClose={closePicker}
        title={pickerTitle}
        options={MODES.map((mode) => ({ value: mode, label: t(MODE_LABELS[mode]) }))}
        selected={pickerMode}
        onSelect={(mode) => {
          if (picking?.kind === 'group') setGroupMode(picking.group, mode);
          else if (picking) setKeywordMode(picking.rule, mode);
          setPicking(undefined);
        }}
      >
        {shownPicking?.kind === 'keyword' && (
          <ListRow
            height={56}
            leading={<RowIcon src={Icons.Delete} critical />}
            title={<span className={css.critical}>{t('Phone.settings.remove_keyword')}</span>}
            onClick={() => {
              const { rule } = shownPicking;
              setPicking(undefined);
              afterLayersClose(() => removeKeyword(rule));
            }}
          />
        )}
      </PickerSheet>

      <TextEditSheet
        open={adding}
        title={t('Phone.settings.add_keyword')}
        label={t('Phone.settings.keyword')}
        initial=""
        helper={t('Phone.settings.keyword_hint')}
        error={keywordProblem}
        maxLength={100}
        doneLabel={t('Phone.settings.add')}
        busyLabel={t('Phone.settings.adding')}
        busy={busy}
        onClose={() => setAdding(false)}
        onDone={addKeyword}
      />
    </FormScreen>
  );
}
