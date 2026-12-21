import React, { ReactNode, useMemo, useState } from 'react';
import { Box, Button, Icon, IconButton, IconSrc, Scroll, Text } from 'folds';
import { useNavigate } from 'react-router-dom';
import classNames from 'classnames';
import { useAtomValue } from 'jotai';
import { Trans, useTranslation } from 'react-i18next';
import { Room } from 'matrix-js-sdk';
import { Icons } from '../../icons';
import { Page } from '../../components/page';
import { clientVersion } from '../../clientVersion';
import { AuthBackground } from '../../components/auth-background';
import { useMatrixClient } from '../../hooks/useMatrixClient';
import { useUserProfile } from '../../hooks/useUserProfile';
import { ThemeKind, useTheme } from '../../hooks/useTheme';
import { useClientConfig } from '../../hooks/useClientConfig';
import { allRoomsAtom } from '../../state/room-list/roomList';
import { getMxIdLocalPart } from '../../utils/matrix';
import {
  getDirectCreatePath,
  getExplorePath,
  getHomeCreatePath,
  getHomeRoomPath,
  getHomeSearchPath,
  withSearchParam,
  encodeSearchParamValueArray,
} from '../pathUtils';
import { _RoomSearchParams } from '../paths';
import { JoinAddressPrompt } from '../../components/join-address-prompt';
import { InviteUserPrompt } from '../../components/invite-user-prompt';
import { Modal500 } from '../../components/Modal500';
import { Settings, SettingsPages } from '../../features/settings';
import { useRoomNavigate } from '../../hooks/useRoomNavigate';
import { useOnboarding } from './welcome/useOnboarding';
import { useCanManageAgents } from './welcome/useCanManageAgents';
import { RIMPO_REPOSITORY_URL } from '../auth/AuthFooter';
import { AGENTS_DOCS_URL } from './welcome/links';
import { StartLists } from './welcome/StartLists';
import { useRoomListReady } from './phone/hooks/useRoomListReady';
import * as css from './welcome/WelcomePage.css';

const RELEASES_URL = `${RIMPO_REPOSITORY_URL}/releases`;
const HELP_URL = `${RIMPO_REPOSITORY_URL}#readme`;
const STAGGER = 60;

const isMac = () => /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

const greetingKey = (hour: number) => {
  if (hour >= 5 && hour < 12) return 'Welcome.greeting_morning';
  if (hour >= 12 && hour < 18) return 'Welcome.greeting_afternoon';
  return 'Welcome.greeting_evening';
};

type ChecklistItemProps = {
  done: boolean;
  label: string;
  hint?: string;
  onClick: () => void;
};

function ChecklistItem({ done, label, hint, onClick }: ChecklistItemProps) {
  const { t } = useTranslation();
  const content = (
    <>
      <span className={css.CheckCircle} data-done={done} aria-hidden>
        {done && <Icon size="50" src={Icons.Check} />}
      </span>
      <span className={css.ChecklistLabel}>
        {label}
        {done && <span className={css.VisuallyHiddenInline}> ({t('Welcome.checklist.done')})</span>}
        {hint && !done && <span className={css.ChecklistHint}>{hint}</span>}
      </span>
      {!done && <Icon size="100" src={Icons.ChevronRight} />}
    </>
  );
  return (
    <li>
      {done ? (
        <div className={css.ChecklistItem} data-done>
          {content}
        </div>
      ) : (
        <button type="button" className={css.ChecklistItem} onClick={onClick}>
          {content}
        </button>
      )}
    </li>
  );
}

type FeatureCardProps = {
  icon: IconSrc;
  title: string;
  text: string;
  action: ReactNode;
};

function FeatureCard({ icon, title, text, action }: FeatureCardProps) {
  return (
    <div className={css.FeatureCard}>
      <span className={css.FeatureIcon} aria-hidden>
        <Icon size="200" src={icon} />
      </span>
      <h3 className={css.FeatureTitle}>{title}</h3>
      <p className={css.FeatureText}>{text}</p>
      {action}
    </div>
  );
}

function TextAction({
  children,
  onClick,
  href,
}: {
  children: ReactNode;
  onClick?: () => void;
  href?: string;
}) {
  const content = (
    <>
      {children}
      <Icon size="50" src={Icons.ArrowRight} />
    </>
  );
  if (href) {
    return (
      <a className={css.TextAction} href={href} target="_blank" rel="noreferrer noopener">
        {content}
      </a>
    );
  }
  return (
    <button type="button" className={css.TextAction} onClick={onClick}>
      {content}
    </button>
  );
}

export function WelcomePage() {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const navigate = useNavigate();
  const { navigateRoom } = useRoomNavigate();
  const theme = useTheme();
  const me = mx.getSafeUserId();
  const profile = useUserProfile(me);
  const roomIds = useAtomValue(allRoomsAtom);
  const { agents } = useClientConfig();
  const canManageAgents = useCanManageAgents();

  const [settingsPage, setSettingsPage] = useState<SettingsPages>();
  // Re-read the profile whenever the settings close: it may have just changed.
  const onboarding = useOnboarding(settingsPage);
  const [joinPrompt, setJoinPrompt] = useState(false);
  const [inviteRoom, setInviteRoom] = useState<Room>();
  const [inviteHint, setInviteHint] = useState(false);

  const firstName =
    (onboarding.displayName ?? profile.displayName ?? getMxIdLocalPart(me) ?? me)
      .trim()
      .split(/\s+/)[0] ?? '';
  const serverName = mx.getDomain() ?? '';
  const dark = theme.kind === ThemeKind.Dark;

  const inviteTarget = useMemo(
    () =>
      roomIds
        .map((roomId) => mx.getRoom(roomId))
        .find((room): room is Room => !!room && room.isSpaceRoom() && room.canInvite(me)),
    [mx, roomIds, me]
  );
  const agentRoomId = useMemo(
    () =>
      agents
        ?.flatMap((agent) => agent.roomIds)
        .find((roomId) => mx.getRoom(roomId)?.getMyMembership() === 'join'),
    [mx, agents]
  );

  const openAgents = () => {
    if (canManageAgents) setSettingsPage(SettingsPages.AgentsPage);
    else window.open(AGENTS_DOCS_URL, '_blank', 'noopener,noreferrer');
  };
  const handleAgentItem = () => {
    if (agentRoomId) navigateRoom(agentRoomId);
    else openAgents();
  };
  const handleInviteItem = () => {
    if (inviteTarget) setInviteRoom(inviteTarget);
    else setInviteHint(true);
  };

  const showChecklist = onboarding.completed < 4 && !onboarding.dismissed;
  const showDoneLine = onboarding.completed === 4 && !onboarding.dismissed;
  // The introduction is for an account with nowhere to go yet; afterwards the page is a start:
  // what is unread, what was recent, and the usual actions.
  const ready = useRoomListReady();
  const newcomer = ready && !roomIds.some((roomId) => !mx.getRoom(roomId)?.isSpaceRoom());
  const mod = isMac() ? '⌘' : 'Ctrl';

  let section = 0;
  const reveal = (className?: string) => {
    const style = { animationDelay: `${section * STAGGER}ms` };
    section += 1;
    return { className: classNames(css.Reveal, className), style };
  };

  return (
    <Page>
      <Scroll hideTrack visibility="Hover">
        <div className={css.WelcomeRoot}>
          {newcomer && (
            <AuthBackground
              lineColor={dark ? 'rgba(232, 239, 236, 0.055)' : 'rgba(24, 44, 56, 0.06)'}
              cellColor={dark ? 'rgba(138, 211, 184, 0.14)' : 'rgba(40, 125, 103, 0.08)'}
              mask="linear-gradient(to bottom, #000 0%, #000 12%, transparent 42%)"
              cellArea={{ top: 0, left: 0, width: 1, height: 0.33 }}
            />
          )}
          <main className={css.WelcomeContent} data-compact={!newcomer}>
            <header {...reveal()}>
              <Box direction="Column" gap="200">
                <h1 className={css.Greeting}>
                  {t(greetingKey(new Date().getHours()), { name: firstName })}
                </h1>
                <Box alignItems="Center" gap="300" wrap="Wrap">
                  {newcomer && <p className={css.Subtitle}>{t('Welcome.subtitle')}</p>}
                  {serverName && (
                    <span
                      className={css.ServerChip}
                      title={t('Welcome.connected_to', { server: serverName })}
                    >
                      <span className={css.ServerDot} aria-hidden />
                      {serverName}
                    </span>
                  )}
                </Box>
              </Box>
            </header>

            <section aria-label={t('Welcome.actions.label')} {...reveal()}>
              <Box gap="200" wrap="Wrap">
                <Button
                  size="400"
                  radii="300"
                  variant="Primary"
                  before={<Icon size="100" src={Icons.SquarePen} />}
                  onClick={() => navigate(getDirectCreatePath())}
                >
                  <Text as="span" size="B400">
                    {t('Desktop.direct.create')}
                  </Text>
                </Button>
                <Button
                  size="400"
                  radii="300"
                  variant="Secondary"
                  fill="Soft"
                  before={<Icon size="100" src={Icons.Plus} />}
                  onClick={() => navigate(getHomeCreatePath())}
                >
                  <Text as="span" size="B400">
                    {t('Welcome.actions.create_room')}
                  </Text>
                </Button>
                <Button
                  size="400"
                  radii="300"
                  variant="Secondary"
                  fill="Soft"
                  before={<Icon size="100" src={Icons.Link} />}
                  onClick={() => setJoinPrompt(true)}
                >
                  <Text as="span" size="B400">
                    {t('Welcome.actions.join_address')}
                  </Text>
                </Button>
                <Button
                  size="400"
                  radii="300"
                  variant="Secondary"
                  fill="Soft"
                  before={<Icon size="100" src={Icons.Search} />}
                  onClick={() => navigate(getHomeSearchPath())}
                >
                  <Text as="span" size="B400">
                    {t('Welcome.actions.search')}
                  </Text>
                </Button>
              </Box>
              <Text size="T200" priority="300" style={{ marginTop: 12 }}>
                <Trans
                  i18nKey="Welcome.actions.shortcut_tip"
                  values={{ shortcut: `${mod}+K` }}
                  components={{ kbd: <kbd className={css.Kbd} /> }}
                />
              </Text>
            </section>

            {showChecklist && (
              <section {...reveal(css.Card)} aria-labelledby="welcome-checklist">
                <div className={css.ChecklistHeader}>
                  <Box alignItems="Center" justifyContent="SpaceBetween" gap="200">
                    <Text as="h2" id="welcome-checklist" size="H5">
                      {t('Welcome.checklist.title')}
                    </Text>
                    <Box alignItems="Center" gap="200">
                      <Text
                        as="span"
                        size="T200"
                        priority="300"
                        style={{ fontVariantNumeric: 'tabular-nums' }}
                      >
                        {t('Welcome.checklist.progress', { done: onboarding.completed, total: 4 })}
                      </Text>
                      <IconButton
                        size="300"
                        radii="300"
                        variant="Surface"
                        onClick={onboarding.dismiss}
                        aria-label={t('Desktop.shell.start.hide_checklist')}
                        title={t('Desktop.shell.start.hide_checklist')}
                      >
                        <Icon size="100" src={Icons.Cross} />
                      </IconButton>
                    </Box>
                  </Box>
                  <div
                    className={css.Progress}
                    role="progressbar"
                    aria-valuemin={0}
                    aria-valuemax={4}
                    aria-valuenow={onboarding.completed}
                    aria-labelledby="welcome-checklist"
                  >
                    <div
                      className={css.ProgressBar}
                      style={{ width: `${(onboarding.completed / 4) * 100}%` }}
                    />
                  </div>
                </div>
                <ul className={css.ChecklistList}>
                  <ChecklistItem
                    done={onboarding.profile}
                    label={t('Welcome.checklist.profile')}
                    onClick={() => setSettingsPage(SettingsPages.AccountPage)}
                  />
                  <ChecklistItem
                    done={onboarding.space}
                    label={t('Welcome.checklist.space')}
                    onClick={() => navigate(getExplorePath())}
                  />
                  <ChecklistItem
                    done={onboarding.invite}
                    label={t('Welcome.checklist.invite')}
                    hint={inviteHint ? t('Welcome.checklist.invite_hint') : undefined}
                    onClick={handleInviteItem}
                  />
                  <ChecklistItem
                    done={onboarding.agent}
                    label={t('Welcome.checklist.agent')}
                    onClick={handleAgentItem}
                  />
                </ul>
              </section>
            )}
            {showDoneLine && (
              <div {...reveal(css.Card)}>
                <div className={css.DoneLine}>
                  <span className={css.CheckCircle} data-done aria-hidden>
                    <Icon size="50" src={Icons.Check} />
                  </span>
                  <Text as="span" size="T300" style={{ flexGrow: 1 }}>
                    {t('Welcome.checklist.all_done')}
                  </Text>
                  <IconButton
                    size="300"
                    radii="300"
                    variant="Surface"
                    onClick={onboarding.dismiss}
                    aria-label={t('Welcome.checklist.dismiss')}
                  >
                    <Icon size="100" src={Icons.Cross} />
                  </IconButton>
                </div>
              </div>
            )}

            {ready && !newcomer && (
              <div {...reveal()}>
                <StartLists />
              </div>
            )}
            {newcomer && (
              <section aria-labelledby="welcome-features" {...reveal()}>
                <Text
                  as="h2"
                  id="welcome-features"
                  size="L400"
                  priority="300"
                  style={{ marginBottom: 10 }}
                >
                  {t('Welcome.features.title')}
                </Text>
                <div className={css.FeatureGrid}>
                  <FeatureCard
                    icon={Icons.Bot}
                    title={t('Welcome.features.agents_title')}
                    text={t('Welcome.features.agents_text')}
                    action={
                      canManageAgents ? (
                        <TextAction onClick={openAgents}>
                          {t('Welcome.features.agents_action')}
                        </TextAction>
                      ) : (
                        <TextAction href={AGENTS_DOCS_URL}>
                          {t('Welcome.features.agents_docs')}
                        </TextAction>
                      )
                    }
                  />
                  <FeatureCard
                    icon={Icons.Server}
                    title={t('Welcome.features.data_title')}
                    text={t('Welcome.features.data_text')}
                    action={
                      <TextAction href={HELP_URL}>{t('Welcome.features.data_action')}</TextAction>
                    }
                  />
                  <FeatureCard
                    icon={Icons.ShieldCheck}
                    title={t('Welcome.features.e2ee_title')}
                    text={t('Welcome.features.e2ee_text')}
                    action={
                      <TextAction onClick={() => setSettingsPage(SettingsPages.DevicesPage)}>
                        {t('Welcome.features.e2ee_action')}
                      </TextAction>
                    }
                  />
                  <FeatureCard
                    icon={Icons.Devices}
                    title={t('Welcome.features.apps_title')}
                    text={t('Welcome.features.apps_text')}
                    action={
                      <TextAction href={RELEASES_URL}>
                        {t('Welcome.features.apps_action')}
                      </TextAction>
                    }
                  />
                </div>
              </section>
            )}

            <footer {...reveal(css.Footer)}>
              <span>Rimpo {clientVersion}</span>
              <span aria-hidden>·</span>
              <a href={RELEASES_URL} target="_blank" rel="noreferrer noopener">
                {t('Welcome.footer.whats_new')}
              </a>
              <span aria-hidden>·</span>
              <a href={HELP_URL} target="_blank" rel="noreferrer noopener">
                {t('Welcome.footer.help')}
              </a>
            </footer>
          </main>
        </div>
      </Scroll>

      {settingsPage !== undefined && (
        <Modal500 requestClose={() => setSettingsPage(undefined)}>
          <Settings initialPage={settingsPage} requestClose={() => setSettingsPage(undefined)} />
        </Modal500>
      )}
      {joinPrompt && (
        <JoinAddressPrompt
          onCancel={() => setJoinPrompt(false)}
          onOpen={(roomIdOrAlias, viaServers, eventId) => {
            setJoinPrompt(false);
            const path = getHomeRoomPath(roomIdOrAlias, eventId);
            navigate(
              viaServers
                ? withSearchParam<_RoomSearchParams>(path, {
                    viaServers: encodeSearchParamValueArray(viaServers),
                  })
                : path
            );
          }}
        />
      )}
      {inviteRoom && (
        <InviteUserPrompt room={inviteRoom} requestClose={() => setInviteRoom(undefined)} />
      )}
    </Page>
  );
}
