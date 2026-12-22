import { readdirSync, readFileSync, statSync } from 'fs';
import { join, resolve } from 'path';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(__dirname, '../../../../..');
const PHONE_DIRS = [
  'src/app/pages/client/phone',
  'src/app/pages/auth/phone',
  'src/app/features/room',
  'src/app/features/voice-message',
];
/** Phone copy kept next to shared code: the password forms' words, the thread summary, the
 * reload prompt of a screen that failed to load. */
const PHONE_FILES = [
  'src/app/pages/auth/authFormCopy.ts',
  'src/app/utils/lazyNamed.tsx',
  // The desktop shell: navigation, the room header and composer, threads, the connection strip.
  'src/app/pages/client/home/Home.tsx',
  'src/app/pages/client/direct/Direct.tsx',
  'src/app/pages/client/inbox/Inbox.tsx',
  'src/app/pages/client/inbox/Notifications.tsx',
  'src/app/pages/client/explore/Explore.tsx',
  'src/app/pages/client/explore/Featured.tsx',
  'src/app/pages/client/SyncStatus.tsx',
  'src/app/pages/client/sidebar/HomeTab.tsx',
  'src/app/pages/client/sidebar/DirectTab.tsx',
  'src/app/pages/client/sidebar/ExploreTab.tsx',
  'src/app/pages/client/sidebar/InboxTab.tsx',
  'src/app/pages/client/sidebar/SearchTab.tsx',
  'src/app/pages/client/sidebar/SettingsTab.tsx',
  'src/app/pages/client/sidebar/CreateTab.tsx',
  'src/app/pages/client/sidebar/UnverifiedTab.tsx',
  'src/app/pages/client/agents/Agents.tsx',
  'src/app/pages/client/direct/DirectHome.tsx',
  'src/app/pages/client/direct/DirectCreate.tsx',
  'src/app/pages/client/space/Space.tsx',
  'src/app/pages/client/WelcomePage.tsx',
  'src/app/pages/client/welcome/StartLists.tsx',
  'src/app/pages/client/sidebar/AgentsTab.tsx',
  'src/app/pages/client/sidebar/SpacesTab.tsx',
  'src/app/pages/client/sidebar/SpaceTabs.tsx',
  'src/app/features/create-chat/CreateChat.tsx',
  'src/app/features/room-nav/NavFilterChips.tsx',
  'src/app/features/room-nav/RoomNavItem.tsx',
  'src/app/features/room-nav/RoomNavList.tsx',
  'src/app/components/page/NavResizer.tsx',
  'src/app/components/unread-badge/UnreadBadge.tsx',
  'src/app/features/room/RoomViewHeader.tsx',
  'src/app/features/room/RoomInput.tsx',
  'src/app/features/room/thread/ThreadList.tsx',
  'src/app/features/room/thread/ThreadPanel.tsx',
  'src/app/hooks/useMemberEventParser.tsx',
  'src/app/pages/client/ClientNonUIFeatures.tsx',
  'src/app/plugins/react-custom-html-parser.tsx',
];
const LOCALES = ['en', 'pt-BR'];

type Tree = { [key: string]: string | Tree };

const sourceFiles = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(name) && !/\.(test|css)\.ts$/.test(name) ? [path] : [];
  });

const loadLocale = (lng: string): Tree =>
  JSON.parse(readFileSync(join(ROOT, 'public/locales', `${lng}.json`), 'utf8'));

const lookup = (tree: Tree, key: string): unknown =>
  key.split('.').reduce<unknown>((node, part) => (node as Tree | undefined)?.[part], tree);

/** A key resolves to a string, or to `_one` and `_other` plural forms. */
const resolves = (tree: Tree, key: string): boolean =>
  typeof lookup(tree, key) === 'string' ||
  (typeof lookup(tree, `${key}_one`) === 'string' &&
    typeof lookup(tree, `${key}_other`) === 'string');

const leafKeys = (tree: Tree, prefix = ''): string[] =>
  Object.entries(tree).flatMap(([name, value]) =>
    typeof value === 'string' ? [`${prefix}${name}`] : leafKeys(value, `${prefix}${name}.`)
  );

const phoneSources = (): Array<{ file: string; text: string }> =>
  [
    ...PHONE_DIRS.flatMap((dir) => sourceFiles(join(ROOT, dir))),
    ...PHONE_FILES.map((file) => join(ROOT, file)),
  ].map((file) => ({
    file,
    text: readFileSync(file, 'utf8'),
  }));

// `t('…')` with any quote, and `Phone.` keys quoted anywhere (literal maps of keys).
const KEY_PATTERNS = [
  /\bt\(\s*'([^'$]+)'/g,
  /\bt\(\s*"([^"$]+)"/g,
  /\bt\(\s*`([^`$]+)`/g,
  /'((?:Phone|Desktop|Timeline|Room)\.[A-Za-z0-9_.]+)'/g,
  /"(Phone\.[A-Za-z0-9_.]+)"/g,
  /`(Phone\.[A-Za-z0-9_.]+)`/g,
];

/**
 * Every translation key the phone screens use. This only sees keys: it cannot tell English
 * written straight into JSX, which review has to catch.
 */
const usedKeys = (): Map<string, string> => {
  const keys = new Map<string, string>();
  phoneSources().forEach(({ file, text }) => {
    KEY_PATTERNS.forEach((pattern) => {
      Array.from(text.matchAll(pattern)).forEach((match) => keys.set(match[1], file));
    });
  });
  return keys;
};

describe('phone translations', () => {
  const keys = usedKeys();

  it('finds the keys the phone screens use', () => {
    expect(keys.size).toBeGreaterThan(50);
  });

  it('builds no key at run time (dynamic keys go through a literal map)', () => {
    const dynamic = phoneSources()
      .filter(({ text }) => /\bt\(\s*`[^`]*\$\{/.test(text) || /`Phone\.[^`]*\$\{/.test(text))
      .map(({ file }) => file);
    expect(dynamic).toEqual([]);
  });

  it.each(LOCALES)('has every phone key in %s.json', (lng) => {
    const tree = loadLocale(lng);
    const missing = Array.from(keys.keys()).filter((key) => !resolves(tree, key));
    expect(missing).toEqual([]);
  });

  it.each(['pt-BR', 'de'])('translates every English desktop and timeline string to %s', (lng) => {
    const tree = loadLocale(lng);
    const en = loadLocale('en');
    const missing = ['Desktop', 'Timeline', 'Voice'].flatMap((space) => {
      const branch = en[space] as Tree | undefined;
      expect(branch).toBeDefined();
      return leafKeys(branch ?? {}, `${space}.`).filter(
        (key) => typeof lookup(tree, key) !== 'string'
      );
    });
    expect(missing).toEqual([]);
  });

  it('translates every English room string to pt-BR', () => {
    const pt = loadLocale('pt-BR');
    const missing = leafKeys(loadLocale('en').Room as Tree, 'Room.').filter(
      (key) => typeof lookup(pt, key) !== 'string'
    );
    expect(missing).toEqual([]);
  });

  it('translates every English phone string to pt-BR', () => {
    const en = loadLocale('en');
    const pt = loadLocale('pt-BR');
    const phone = en.Phone as Tree | undefined;
    expect(phone).toBeDefined();
    const missing = leafKeys(phone ?? {}, 'Phone.').filter(
      (key) => typeof lookup(pt, key) !== 'string'
    );
    expect(missing).toEqual([]);
  });
});
