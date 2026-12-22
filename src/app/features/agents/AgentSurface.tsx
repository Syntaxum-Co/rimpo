import React, { CSSProperties, useState } from 'react';
import type { MatrixEvent, Room } from 'matrix-js-sdk';
import { useTranslation } from 'react-i18next';
import { Button, Icon, IconSrc, Spinner, Text } from 'folds';
import classNames from 'classnames';
import { Icons } from '../../icons';
import { AGENT_ACTION_EVENT } from './agentActions';
import {
  AgentSurface as Surface,
  buildAgentUiAction,
  UiAlign,
  UiIconName,
  UiJustify,
  UiNode,
} from './agentUi';
import { WorkComponent } from './work/WorkComponent';
import * as css from './AgentSurface.css';

const ICONS: Record<UiIconName, IconSrc> = {
  accountCircle: Icons.User,
  add: Icons.Plus,
  arrowBack: Icons.ArrowLeft,
  arrowForward: Icons.ArrowRight,
  attachFile: Icons.Paperclip,
  calendarToday: Icons.Calendar,
  call: Icons.Phone,
  camera: Icons.Camera,
  check: Icons.Check,
  close: Icons.Cross,
  delete: Icons.Delete,
  download: Icons.Download,
  edit: Icons.Pencil,
  event: Icons.Calendar,
  error: Icons.Warning,
  favorite: Icons.Heart,
  folder: Icons.Folder,
  help: Icons.Help,
  home: Icons.Home,
  info: Icons.Info,
  lock: Icons.Lock,
  lockOpen: Icons.LockOpen,
  mail: Icons.Mail,
  moreHoriz: Icons.HorizontalDots,
  moreVert: Icons.VerticalDots,
  notifications: Icons.Bell,
  notificationsOff: Icons.BellOff,
  pause: Icons.Pause,
  person: Icons.User,
  phone: Icons.Phone,
  photo: Icons.Photo,
  play: Icons.Play,
  refresh: Icons.Refresh,
  search: Icons.Search,
  send: Icons.Send,
  settings: Icons.Setting,
  share: Icons.Share,
  star: Icons.Star,
  upload: Icons.Upload,
  visibility: Icons.Eye,
  visibilityOff: Icons.EyeBlind,
  warning: Icons.Warning,
};

const FLEX: Record<UiJustify | UiAlign, CSSProperties['justifyContent']> = {
  start: 'flex-start',
  center: 'center',
  end: 'flex-end',
  spaceBetween: 'space-between',
  spaceAround: 'space-around',
  stretch: 'stretch',
};

const BUTTON = {
  primary: { variant: 'Primary', fill: 'Solid' },
  default: { variant: 'Secondary', fill: 'Soft' },
  borderless: { variant: 'Secondary', fill: 'None' },
} as const;

type Tap = (node: Extract<UiNode, { type: 'button' }>, key: string) => void;

type DrawProps = {
  node: UiNode;
  nodeKey: string;
  inButton?: boolean;
  phone?: boolean;
  pending?: string;
  onTap: Tap;
};

function Draw({ node, nodeKey, inButton, phone, pending, onTap }: DrawProps) {
  const grow: CSSProperties | undefined = node.weight
    ? { flexGrow: node.weight, flexBasis: 0 }
    : undefined;
  const children = (nodes: UiNode[]) =>
    nodes.map((child, index) => (
      <Draw
        // Template items repeat a component id; the position is what is unique.
        // eslint-disable-next-line react/no-array-index-key
        key={index}
        node={child}
        nodeKey={`${nodeKey}.${index}`}
        inButton={inButton}
        phone={phone}
        pending={pending}
        onTap={onTap}
      />
    ));

  switch (node.type) {
    case 'text': {
      if (inButton) {
        return (
          <Text as="span" size="B300" style={grow}>
            {node.text}
          </Text>
        );
      }
      let size: 'H5' | 'T300' | 'T200' = 'T300';
      if (node.variant === 'heading') size = 'H5';
      if (node.variant === 'caption') size = 'T200';
      return (
        <Text
          as={node.variant === 'heading' ? 'h3' : 'p'}
          size={size}
          priority={node.variant === 'caption' ? '300' : undefined}
          className={classNames(css.text, node.variant === 'caption' && css.caption)}
          style={{
            ...grow,
            ...(node.bold && node.variant !== 'heading' ? { fontWeight: 600 } : {}),
          }}
        >
          {node.text}
        </Text>
      );
    }
    case 'icon':
      return (
        <Icon className={css.icon} size="100" src={ICONS[node.name]} aria-hidden style={grow} />
      );
    case 'row':
    case 'column':
      return (
        <div
          className={node.type === 'row' ? css.row : css.column}
          style={{
            ...grow,
            justifyContent: FLEX[node.justify],
            alignItems: FLEX[node.align] as CSSProperties['alignItems'],
          }}
        >
          {children(node.children)}
        </div>
      );
    case 'list':
      return (
        <ul
          className={classNames(css.list, node.horizontal && css.listHorizontal)}
          style={{ ...grow, alignItems: FLEX[node.align] as CSSProperties['alignItems'] }}
        >
          {node.children.map((child, index) => (
            // eslint-disable-next-line react/no-array-index-key
            <li key={index} className={css.item}>
              <Draw
                node={child}
                nodeKey={`${nodeKey}.${index}`}
                inButton={inButton}
                phone={phone}
                pending={pending}
                onTap={onTap}
              />
            </li>
          ))}
        </ul>
      );
    case 'card':
      return (
        <div className={css.card} style={grow}>
          <Draw
            node={node.child}
            nodeKey={`${nodeKey}.0`}
            inButton={inButton}
            phone={phone}
            pending={pending}
            onTap={onTap}
          />
        </div>
      );
    case 'divider':
      return (
        <hr className={classNames(css.divider, node.vertical && css.dividerVertical)} aria-hidden />
      );
    case 'button': {
      const look = BUTTON[node.variant];
      return (
        <Button
          type="button"
          size={phone ? '400' : '300'}
          radii="Pill"
          variant={look.variant}
          fill={look.fill}
          className={phone ? css.phoneButton : undefined}
          style={grow}
          disabled={!!pending}
          data-ui-action={node.action.name}
          before={pending === nodeKey ? <Spinner size="100" variant="Secondary" /> : undefined}
          onClick={() => onTap(node, nodeKey)}
        >
          <span className={css.buttonContent}>
            <Draw node={node.child} nodeKey={`${nodeKey}.0`} inButton onTap={onTap} />
          </span>
        </Button>
      );
    }
    default:
      return <WorkComponent node={node} phone={phone} />;
  }
}

type AgentSurfaceViewProps = {
  room: Room;
  message: MatrixEvent;
  agentName: string;
  surface: Surface;
  phone?: boolean;
};

/**
 * An interface an agent built (`com.rimpo.agent.ui`, A2UI 1.0), drawn in place of the
 * message's text. A button sends `com.rimpo.agent.action` with the A2UI action; the agent
 * answers with a new message or by editing this one.
 */
export function AgentSurfaceView({
  room,
  message,
  agentName,
  surface,
  phone,
}: AgentSurfaceViewProps) {
  const { t } = useTranslation();
  const [pending, setPending] = useState<string>();
  const [result, setResult] = useState<'sent' | 'failed'>();
  const messageId = message.getId();

  const onTap: Tap = async (node, key) => {
    if (pending || !messageId) return;
    setPending(key);
    setResult(undefined);
    try {
      // Sent like any room event: encrypted in an encrypted room.
      const sendEvent = room.client.sendEvent.bind(room.client) as unknown as (
        roomId: string,
        type: string,
        content: object
      ) => Promise<unknown>;
      await sendEvent(
        room.roomId,
        AGENT_ACTION_EVENT,
        buildAgentUiAction(messageId, surface.surfaceId, node.id, node.action)
      );
      setResult('sent');
    } catch {
      setResult('failed');
    } finally {
      setPending(undefined);
    }
  };

  return (
    <div
      className={classNames(css.surface, surface.wide && css.surfaceWide)}
      data-agent-ui={surface.surfaceId}
      role="group"
      aria-label={t('Agents.ui.label', { name: agentName })}
    >
      <Draw node={surface.root} nodeKey="root" phone={phone} pending={pending} onTap={onTap} />
      {result === 'sent' && (
        <Text size="T200" className={css.status} role="status">
          {t('Agents.ui.sent', { name: agentName })}
        </Text>
      )}
      {result === 'failed' && (
        <Text size="T200" className={css.error} role="alert">
          {t('Agents.actions.failed', { name: agentName })}
        </Text>
      )}
    </div>
  );
}
