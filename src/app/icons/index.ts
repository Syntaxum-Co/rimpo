/**
 * rimpo icon set.
 *
 * Exposes the same `Icons` names as folds, drawn with Lucide (ISC license) instead of the
 * folds glyphs. Every entry is a folds `IconSrc`, so folds' `<Icon>` keeps handling size,
 * color and the `filled` prop. Lucide has no filled variants: `filled` draws a heavier stroke.
 */
import { createElement, ReactElement } from 'react';
import type { IconSrc } from 'folds';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUpDown,
  AtSign,
  Ban,
  Baseline,
  Bell,
  BellDot,
  BellOff,
  BellRing,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  CirclePlus,
  Clapperboard,
  Clock,
  Code,
  Coffee,
  Compass,
  Download,
  Ellipsis,
  EllipsisVertical,
  ExternalLink,
  Eye,
  EyeOff,
  FaceSlightlySmiling,
  FaceSlightlySmilingPlus,
  File,
  FileCode,
  Flag,
  Globe,
  Hash,
  HeadphoneOff,
  Headphones,
  Heading1,
  Heading2,
  Heading3,
  Heart,
  House,
  type IconNode,
  Image,
  Inbox,
  Info,
  Italic,
  LayoutGrid,
  Leaf,
  LetterB,
  Lightbulb,
  Link,
  List,
  ListFilter,
  ListOrdered,
  Lock,
  LogIn,
  LogOut,
  Mail,
  MessageSquare,
  MessageSquareDot,
  MessageSquarePlus,
  MessagesSquare,
  Mic,
  MicOff,
  Minus,
  Monitor,
  Pause,
  Pencil,
  Phone,
  PhoneOff,
  Pin,
  Play,
  Plus,
  Power,
  Reply,
  ScreenShare,
  Search,
  SendHorizontal,
  Server,
  Settings,
  Shapes,
  ShieldUser,
  SquareCode,
  SquareTerminal,
  Sticker,
  Strikethrough,
  TextQuote,
  Trash,
  TriangleExclamationPoint,
  Type,
  Underline,
  User,
  UserPlus,
  UserX,
  Video,
  VideoOff,
  Volleyball,
  Volume2,
  VolumeX,
  X,
} from 'lucide';

const STROKE = 1.75;
const STROKE_FILLED = 2.25;

const BADGE_SCALE = 0.5;
const BADGE_OFFSET = 12;
const MAIN_SCALE = 0.8;

// Icon nodes are static lists that never reorder, so the position is a stable key.
const drawNode = (node: IconNode, keyPrefix: string): ReactElement[] =>
  node.map(([tag, attrs], index) =>
    // eslint-disable-next-line react/no-array-index-key
    createElement(tag, { key: `${keyPrefix}${index}`, ...attrs })
  );

const strokeGroup = (
  key: string,
  strokeWidth: number,
  children: ReactElement[],
  transform?: string
): ReactElement =>
  createElement(
    'g',
    {
      key,
      transform,
      fill: 'none',
      stroke: 'currentColor',
      strokeWidth,
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
    },
    children
  );

const lucide =
  (node: IconNode): IconSrc =>
  (filled) =>
    strokeGroup('icon', filled ? STROKE_FILLED : STROKE, drawNode(node, 'n'));

/**
 * Lucide has no "room with a globe" or "room with a lock" glyphs, which folds uses to show
 * a room's join rule. This draws the main icon slightly smaller and a small badge in the
 * bottom-right corner, compensating the stroke so both parts keep the same line weight.
 */
const withBadge = (main: IconNode, badge: IconNode): IconSrc =>
  function (filled) {
    const stroke = filled ? STROKE_FILLED : STROKE;
    return createElement('g', null, [
      strokeGroup('main', stroke / MAIN_SCALE, drawNode(main, 'm'), `scale(${MAIN_SCALE})`),
      strokeGroup(
        'badge',
        stroke / BADGE_SCALE,
        drawNode(badge, 'b'),
        `translate(${BADGE_OFFSET} ${BADGE_OFFSET}) scale(${BADGE_SCALE})`
      ),
    ]);
  };

export const Icons = {
  Alphabet: lucide(Type),
  AlphabetUnderline: lucide(Baseline),
  ArrowBottom: lucide(ArrowDown),
  ArrowGoLeft: lucide(LogOut),
  ArrowGoRight: lucide(LogIn),
  ArrowGoRightCross: lucide(UserX),
  ArrowGoRightPlus: lucide(UserPlus),
  ArrowLeft: lucide(ArrowLeft),
  ArrowRight: lucide(ArrowRight),
  Ball: lucide(Volleyball),
  Bell: lucide(Bell),
  BellMute: lucide(BellOff),
  BellPing: lucide(BellDot),
  BellRing: lucide(BellRing),
  BlockCode: lucide(SquareCode),
  BlockQuote: lucide(TextQuote),
  Bold: lucide(LetterB),
  Bulb: lucide(Lightbulb),
  Check: lucide(Check),
  CheckTwice: lucide(CheckCheck),
  ChevronBottom: lucide(ChevronDown),
  ChevronLeft: lucide(ChevronLeft),
  ChevronRight: lucide(ChevronRight),
  ChevronTop: lucide(ChevronUp),
  Code: lucide(Code),
  Cross: lucide(X),
  Cup: lucide(Coffee),
  Delete: lucide(Trash),
  Download: lucide(Download),
  Explore: lucide(Compass),
  External: lucide(ExternalLink),
  Eye: lucide(Eye),
  EyeBlind: lucide(EyeOff),
  File: lucide(File),
  Filter: lucide(ListFilter),
  Flag: lucide(Flag),
  Hash: lucide(Hash),
  HashGlobe: withBadge(Hash, Globe),
  HashLock: withBadge(Hash, Lock),
  Heading1: lucide(Heading1),
  Heading2: lucide(Heading2),
  Heading3: lucide(Heading3),
  Headphone: lucide(Headphones),
  HeadphoneMute: lucide(HeadphoneOff),
  Heart: lucide(Heart),
  Home: lucide(House),
  HorizontalDots: lucide(Ellipsis),
  Inbox: lucide(Inbox),
  Info: lucide(Info),
  Italic: lucide(Italic),
  Leaf: lucide(Leaf),
  Link: lucide(Link),
  Lock: lucide(Lock),
  Mail: lucide(Mail),
  Markdown: lucide(FileCode),
  Mention: lucide(AtSign),
  Message: lucide(MessageSquare),
  MessageUnread: lucide(MessageSquareDot),
  Mic: lucide(Mic),
  MicMute: lucide(MicOff),
  Minus: lucide(Minus),
  Monitor: lucide(Monitor),
  OrderList: lucide(ListOrdered),
  Pause: lucide(Pause),
  Peace: lucide(Shapes),
  Pencil: lucide(Pencil),
  Phone: lucide(Phone),
  PhoneDown: lucide(PhoneOff),
  Photo: lucide(Image),
  Pin: lucide(Pin),
  Play: lucide(Play),
  Plus: lucide(Plus),
  PlusCircle: lucide(CirclePlus),
  Power: lucide(Power),
  Prohibited: lucide(Ban),
  RecentClock: lucide(Clock),
  ReplyArrow: lucide(Reply),
  ScreenShare: lucide(ScreenShare),
  Search: lucide(Search),
  Send: lucide(SendHorizontal),
  Server: lucide(Server),
  Setting: lucide(Settings),
  ShieldUser: lucide(ShieldUser),
  Smile: lucide(FaceSlightlySmiling),
  SmilePlus: lucide(FaceSlightlySmilingPlus),
  Sort: lucide(ArrowUpDown),
  Space: lucide(LayoutGrid),
  SpaceGlobe: withBadge(LayoutGrid, Globe),
  SpaceLock: withBadge(LayoutGrid, Lock),
  Sticker: lucide(Sticker),
  Strike: lucide(Strikethrough),
  Terminal: lucide(SquareTerminal),
  Thread: lucide(MessagesSquare),
  ThreadPlus: lucide(MessageSquarePlus),
  Underline: lucide(Underline),
  UnorderList: lucide(List),
  User: lucide(User),
  UserPlus: lucide(UserPlus),
  VerticalDots: lucide(EllipsisVertical),
  VideoCamera: lucide(Video),
  VideoCameraMute: lucide(VideoOff),
  Vlc: lucide(Clapperboard),
  VolumeHigh: lucide(Volume2),
  VolumeHighGlobe: withBadge(Volume2, Globe),
  VolumeHighLock: withBadge(Volume2, Lock),
  VolumeMute: lucide(VolumeX),
  Warning: lucide(TriangleExclamationPoint),
} satisfies Record<string, IconSrc>;

export type IconName = keyof typeof Icons;
