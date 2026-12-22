/*
 * Interfaces an agent builds (A2UI 1.0, https://a2ui.org): `com.rimpo.agent.ui`, a key in the
 * content of an agent's message holding one A2UI `createSurface` message with its components
 * and data model inline. UI is data, not code: rimpo draws it from its own catalog, a subset
 * of the A2UI basic catalog (Text, Icon, Row, Column, List, Card, Divider, Button), and the
 * message's `body` stays the text other clients show.
 *
 * The surface is resolved here, once, into a plain tree: data bindings (`{"@path": ...}`) and
 * list templates are filled in from the data model, anything outside the catalog or the limits
 * is left out, and a surface whose root cannot be drawn gives nothing (the body is shown).
 *
 * rimpo's own catalog adds data components (`work/workData.ts`) and is strict: anything unknown,
 * malformed or over a limit gives no surface at all, so data is never missing without a word.
 *
 * A Button's `event` action becomes a `com.rimpo.agent.action` referencing the message, with
 * the A2UI renderer-to-agent action inside. The agent decides what the tap may do.
 */
import {
  A2UI_WORK_CATALOG,
  MAX_CHARTS,
  MAX_DATA_COMPONENTS,
  MAX_SURFACE_BYTES,
  readWorkComponent,
  WorkNode,
} from './work/workData';

export const AGENT_UI_KEY = 'com.rimpo.agent.ui';
export const A2UI_VERSION = '1.0';
export const A2UI_BASIC_CATALOG = 'https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json';

/**
 * What rimpo can draw, as A2UI renderer capabilities. Sent in rimpo's messages to rooms with an
 * agent, so an agent knows it may answer with a surface.
 */
export const AGENT_UI_CAPABILITIES_KEY = 'com.rimpo.agent.ui.capabilities';
export const agentUiCapabilities = () => ({
  [A2UI_VERSION]: { supportedCatalogIds: [A2UI_BASIC_CATALOG, A2UI_WORK_CATALOG] },
});

/** The basic components rimpo draws; they hold or decorate, and carry no data of their own. */
const KNOWN_LAYOUT = ['Text', 'Icon', 'Row', 'Column', 'List', 'Card', 'Divider', 'Button'];

const MAX_COMPONENTS = 100;
const MAX_NODES = 200;
const MAX_DEPTH = 12;
const MAX_TEMPLATE_ITEMS = 50;
const MAX_TEXT = 1000;
const MAX_CONTEXT = 10;
const MAX_CONTEXT_VALUE = 200;
const MAX_USER_MESSAGE = 200;
const SURFACE_ID = /^[A-Za-z0-9_.:-]{1,64}$/;
const COMPONENT_ID = /^[A-Za-z0-9_.:-]{1,64}$/;
const ACTION_NAME = /^[a-z0-9][a-z0-9_.-]{0,39}$/;
const CONTEXT_KEY = /^[A-Za-z0-9_.-]{1,40}$/;

/** The A2UI basic catalog icons rimpo draws; others are left out. */
export const UI_ICONS = [
  'accountCircle',
  'add',
  'arrowBack',
  'arrowForward',
  'attachFile',
  'calendarToday',
  'call',
  'camera',
  'check',
  'close',
  'delete',
  'download',
  'edit',
  'event',
  'error',
  'favorite',
  'folder',
  'help',
  'home',
  'info',
  'lock',
  'lockOpen',
  'mail',
  'moreHoriz',
  'moreVert',
  'notifications',
  'notificationsOff',
  'pause',
  'person',
  'phone',
  'photo',
  'play',
  'refresh',
  'search',
  'send',
  'settings',
  'share',
  'star',
  'upload',
  'visibility',
  'visibilityOff',
  'warning',
] as const;
export type UiIconName = typeof UI_ICONS[number];

export type UiJustify = 'start' | 'center' | 'end' | 'spaceBetween' | 'spaceAround' | 'stretch';
export type UiAlign = 'start' | 'center' | 'end' | 'stretch';
export type UiContextValue = string | number | boolean;

export type UiAction = {
  name: string;
  context: Record<string, UiContextValue>;
  userMessage?: string;
};

type Base = { id: string; weight?: number };
export type UiNode =
  | (Base & { type: 'text'; text: string; variant: 'heading' | 'body' | 'caption'; bold: boolean })
  | (Base & { type: 'icon'; name: UiIconName })
  | (Base & {
      type: 'row' | 'column';
      children: UiNode[];
      justify: UiJustify;
      align: UiAlign;
    })
  | (Base & { type: 'list'; children: UiNode[]; horizontal: boolean; align: UiAlign })
  | (Base & { type: 'card'; child: UiNode })
  | (Base & { type: 'divider'; vertical: boolean })
  | (Base & {
      type: 'button';
      child: UiNode;
      variant: 'default' | 'primary' | 'borderless';
      action: UiAction;
    })
  | (Base & WorkNode);

/** `wide`: it may hold tables and charts, which take the width there is. */
export type AgentSurface = { surfaceId: string; root: UiNode; wide: boolean };

type Raw = Record<string, unknown>;
const isObject = (value: unknown): value is Raw =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const JUSTIFY: UiJustify[] = ['start', 'center', 'end', 'spaceBetween', 'spaceAround', 'stretch'];
const ALIGN: UiAlign[] = ['start', 'center', 'end', 'stretch'];
const pick = <T extends string>(options: readonly T[], value: unknown, fallback: T): T =>
  options.find((option) => option === value) ?? fallback;

/** A JSON Pointer (RFC 6901) into the data model; relative paths start from `scope`. */
const lookup = (model: unknown, scope: string, path: string): unknown => {
  const absolute = path.startsWith('/') ? path : `${scope.replace(/\/$/, '')}/${path}`;
  if (absolute === '/' || absolute === '') return model;
  const tokens = absolute
    .slice(1)
    .split('/')
    .map((token) => token.replace(/~1/g, '/').replace(/~0/g, '~'));
  // `missing` stands for a token that leads nowhere, so a stored `undefined` is not confused.
  const missing = Symbol('missing');
  const found = tokens.reduce<unknown>((current, token) => {
    if (Array.isArray(current) && /^\d+$/.test(token)) return current[Number(token)];
    if (isObject(current) && Object.prototype.hasOwnProperty.call(current, token)) {
      return current[token];
    }
    return missing;
  }, model);
  return found === missing ? undefined : found;
};

/** A literal or a `{"@path"}` binding, as a scalar; function calls are not supported. */
const resolveScalar = (value: unknown, model: unknown, scope: string): unknown => {
  if (isObject(value)) {
    const path = value['@path'];
    if (typeof path !== 'string' || Object.keys(value).length !== 1) return undefined;
    return lookup(model, scope, path);
  }
  return value;
};

const resolveString = (
  value: unknown,
  model: unknown,
  scope: string,
  max: number
): string | undefined => {
  const resolved = resolveScalar(value, model, scope);
  if (typeof resolved === 'number' && Number.isFinite(resolved)) return String(resolved);
  if (typeof resolved === 'boolean') return String(resolved);
  if (typeof resolved !== 'string') return undefined;
  const text = resolved.trim();
  if (text.length === 0) return undefined;
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
};

const readWeight = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 && value <= 12
    ? value
    : undefined;

/** Text supports A2UI's simple Markdown only as far as a leading `#` heading and `**bold**`. */
const readText = (
  text: string,
  variant: unknown
): Pick<Extract<UiNode, { type: 'text' }>, 'text' | 'variant' | 'bold'> => {
  const heading = /^#{1,6}\s+([\s\S]*)$/.exec(text);
  if (heading) return { text: heading[1].trim(), variant: 'heading', bold: true };
  const bold = /^\*\*([\s\S]+)\*\*$/.exec(text);
  return {
    text: bold ? bold[1] : text,
    variant: variant === 'caption' ? 'caption' : 'body',
    bold: !!bold,
  };
};

const readContext = (value: unknown, model: unknown, scope: string) => {
  const context: Record<string, UiContextValue> = {};
  if (!isObject(value)) return context;
  Object.entries(value)
    .slice(0, MAX_CONTEXT)
    .forEach(([key, entry]) => {
      if (!CONTEXT_KEY.test(key)) return;
      const resolved = resolveScalar(entry, model, scope);
      if (typeof resolved === 'string') context[key] = resolved.slice(0, MAX_CONTEXT_VALUE);
      else if (typeof resolved === 'boolean') context[key] = resolved;
      else if (typeof resolved === 'number' && Number.isFinite(resolved)) context[key] = resolved;
    });
  return context;
};

const readAction = (value: unknown, model: unknown, scope: string): UiAction | undefined => {
  if (!isObject(value) || !isObject(value.event)) return undefined;
  const { name, context, userMessage } = value.event;
  if (typeof name !== 'string' || !ACTION_NAME.test(name)) return undefined;
  const message = resolveString(userMessage, model, scope, MAX_USER_MESSAGE);
  return {
    name,
    context: readContext(context, model, scope),
    ...(message ? { userMessage: message } : {}),
  };
};

/**
 * A reader of one surface: resolves the tree from a component id, filling in bindings and
 * templates, within the limits. `refuse` hears of everything that is left out for being
 * unknown, malformed or over a limit; the work catalog then drops the surface.
 */
const surfaceReader = (
  components: Map<string, Raw>,
  model: unknown,
  work: boolean,
  refuse: () => void,
  drawn: Set<string>
) => {
  let count = 0;
  let dataComponents = 0;
  let charts = 0;
  const refused = (): undefined => {
    refuse();
    return undefined;
  };

  function readNode(
    id: string,
    scope: string,
    depth: number,
    path: Set<string>,
    inButton: boolean
  ): UiNode | undefined {
    const raw = components.get(id);
    // A cycle, a tree too deep or too large, or an id that is not there: left out.
    if (!raw || path.has(id) || depth > MAX_DEPTH || count >= MAX_NODES) return refused();
    count += 1;
    drawn.add(id);
    const nested = new Set(path).add(id);
    const weight = readWeight(raw.weight);
    const base = weight ? { id, weight } : { id };
    const child = (childId: unknown, itemScope = scope, button = inButton) =>
      typeof childId === 'string'
        ? readNode(childId, itemScope, depth + 1, nested, button)
        : refused();

    /** The children a ChildList names: static ids, or a template repeated over a data list. */
    const children = (value: unknown): UiNode[] => {
      let found: (UiNode | undefined)[] = [];
      if (Array.isArray(value)) {
        found = value.map((childId) => child(childId));
      } else if (isObject(value) && typeof value.path === 'string') {
        const items = lookup(model, scope, value.path);
        const listPath = value.path.startsWith('/')
          ? value.path
          : `${scope.replace(/\/$/, '')}/${value.path}`;
        if (!Array.isArray(items) || items.length > MAX_TEMPLATE_ITEMS) refuse();
        if (Array.isArray(items)) {
          found = items
            .slice(0, MAX_TEMPLATE_ITEMS)
            .map((_item, index) =>
              child(value.componentId, `${listPath.replace(/\/$/, '')}/${index}`)
            );
        }
      } else {
        refuse();
      }
      return found.filter((node): node is UiNode => !!node);
    };

    switch (raw.component) {
      case 'Text': {
        const text = resolveString(raw.text, model, scope, MAX_TEXT);
        if (!text) {
          // An empty text has nothing to show; one that is not there, or not text, is a fault.
          const empty = resolveScalar(raw.text, model, scope);
          return empty === null || typeof empty === 'string' ? undefined : refused();
        }
        return { ...base, type: 'text', ...readText(text, raw.variant) };
      }
      case 'Icon': {
        const wanted = resolveScalar(raw.name, model, scope);
        const name = UI_ICONS.find((icon) => icon === wanted);
        return name ? { ...base, type: 'icon', name } : refused();
      }
      case 'Row':
      case 'Column': {
        const list = children(raw.children);
        if (list.length === 0) return undefined;
        return {
          ...base,
          type: raw.component === 'Row' ? 'row' : 'column',
          children: list,
          justify: pick(JUSTIFY, raw.justify, 'start'),
          align: pick(ALIGN, raw.align, raw.component === 'Row' ? 'center' : 'stretch'),
        };
      }
      case 'List': {
        const list = children(raw.children);
        if (list.length === 0) return undefined;
        return {
          ...base,
          type: 'list',
          children: list,
          horizontal: raw.direction === 'horizontal',
          align: pick(ALIGN, raw.align, 'stretch'),
        };
      }
      case 'Card': {
        const inner = child(raw.child);
        return inner ? { ...base, type: 'card', child: inner } : undefined;
      }
      case 'Divider':
        return { ...base, type: 'divider', vertical: raw.axis === 'vertical' };
      case 'Button': {
        // No button inside a button.
        if (inButton) return refused();
        const action = readAction(raw.action, model, scope);
        const inner = child(raw.child, scope, true);
        if (!action || !inner) return refused();
        return {
          ...base,
          type: 'button',
          child: inner,
          variant: pick(['default', 'primary', 'borderless'] as const, raw.variant, 'default'),
          action,
        };
      }
      default: {
        if (!work || inButton) return refused();
        const node = readWorkComponent(raw, (value) => resolveScalar(value, model, scope));
        dataComponents += 1;
        if (node?.type === 'chart') charts += 1;
        if (!node || dataComponents > MAX_DATA_COMPONENTS || charts > MAX_CHARTS) return refused();
        return { ...base, ...node };
      }
    }
  }

  return readNode;
};

const readSurface = (block: Raw): AgentSurface | undefined => {
  if (block.version !== A2UI_VERSION || !isObject(block.createSurface)) return undefined;
  const surface = block.createSurface;
  const { surfaceId, catalogId, components, dataModel } = surface;
  if (typeof surfaceId !== 'string' || !SURFACE_ID.test(surfaceId)) return undefined;
  const work = catalogId === A2UI_WORK_CATALOG;
  if (catalogId !== undefined && catalogId !== A2UI_BASIC_CATALOG && !work) return undefined;
  if (!Array.isArray(components) || components.length > MAX_COMPONENTS) return undefined;
  if (work && new TextEncoder().encode(JSON.stringify(surface)).length > MAX_SURFACE_BYTES) {
    return undefined;
  }

  let refused = false;
  const refuse = () => {
    refused = true;
  };
  const catalogs = [undefined, A2UI_BASIC_CATALOG, ...(work ? [A2UI_WORK_CATALOG] : [])];
  const byId = new Map<string, Raw>();
  components.forEach((component: unknown) => {
    if (
      !isObject(component) ||
      typeof component.id !== 'string' ||
      !COMPONENT_ID.test(component.id) ||
      byId.has(component.id) ||
      !catalogs.some((catalog) => catalog === component['@catalogId'])
    ) {
      refuse();
      return;
    }
    byId.set(component.id, component);
  });
  const drawn = new Set<string>();
  const readNode = surfaceReader(byId, isObject(dataModel) ? dataModel : {}, work, refuse, drawn);
  const root = readNode('root', '/', 0, new Set(), false);
  // Data that no component shows would be missing without a word too.
  byId.forEach(({ component }, id) => {
    if (!drawn.has(id) && !KNOWN_LAYOUT.some((name) => name === component)) refuse();
  });
  return root && !(work && refused) ? { surfaceId, root, wide: work } : undefined;
};

// A timeline renders often and a surface is resolved once: by the block it came from, which an
// edit replaces with another object.
const surfaces = new WeakMap<object, { surface: AgentSurface | undefined }>();

/**
 * The surface a message carries, resolved, or undefined when there is none or it cannot be
 * drawn. Reads the message's current content (the latest edit's `m.new_content`).
 */
export const readAgentSurface = (
  content: Record<string, unknown> | undefined
): AgentSurface | undefined => {
  const block = content?.[AGENT_UI_KEY];
  if (!isObject(block)) return undefined;
  const known = surfaces.get(block);
  if (known) return known.surface;
  const surface = readSurface(block);
  surfaces.set(block, { surface });
  return surface;
};

/** The content of the event a tap on a surface's button sends. */
export const buildAgentUiAction = (
  messageId: string,
  surfaceId: string,
  sourceComponentId: string,
  action: UiAction,
  now = new Date()
) => ({
  version: 1,
  action: action.name,
  [AGENT_UI_KEY]: {
    version: A2UI_VERSION,
    action: {
      name: action.name,
      surfaceId,
      sourceComponentId,
      timestamp: now.toISOString(),
      context: action.context,
      ...(action.userMessage ? { userMessage: action.userMessage } : {}),
    },
  },
  'm.relates_to': { rel_type: 'm.reference', event_id: messageId },
});
