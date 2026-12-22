import type { WrittenText } from '../composer/editorText';

/**
 * Text a person sends often: private account data, so it follows them to every device and
 * nobody else can see it. Account data isn't encrypted, so the server can read it.
 */
export const TEMPLATES_EVENT = 'com.rimpo.templates';
const VERSION = 1;
export const MAX_TEMPLATES = 50;
export const MAX_NAME_LENGTH = 80;
const MAX_ID_LENGTH = 64;
const MAX_TEXT_LENGTH = 8000;
const MAX_HTML_LENGTH = 16_000;
/** Servers refuse events over 65536 bytes; this leaves room for the rest of the event. */
const MAX_BYTES = 60_000;

export type Template = WrittenText & {
  id: string;
  name?: string;
  /** When it was last changed: the later of two devices wins. */
  updated_ts: number;
};
export type TemplatesContent = { version: number; items: Template[] };

/** One thing a person did, so that it can be done again on top of another device's list. */
export type TemplateChange = { put: Template } | { remove: string; ts: number };

const isText = (value: unknown, max: number): value is string =>
  typeof value === 'string' && value.trim() !== '' && value.length <= max;

const parseTemplate = (value: Partial<Template> | null | undefined): Template | undefined => {
  if (!value || !isText(value.id, MAX_ID_LENGTH) || !isText(value.body, MAX_TEXT_LENGTH)) {
    return undefined;
  }
  if (typeof value.updated_ts !== 'number' || !Number.isFinite(value.updated_ts)) return undefined;
  return {
    id: value.id,
    ...(isText(value.name, MAX_NAME_LENGTH) && { name: value.name }),
    body: value.body,
    ...(isText(value.formatted_body, MAX_HTML_LENGTH) && { formatted_body: value.formatted_body }),
    updated_ts: value.updated_ts,
  };
};

/** Whether a list written by a newer app version would be lost by writing this one. */
export const isNewerTemplates = (content: unknown): boolean => {
  const version = (content as Partial<TemplatesContent> | undefined)?.version;
  return typeof version === 'number' && version > VERSION;
};

/** Reads the list, last changed first; other clients and versions may have written anything. */
export const parseTemplates = (content: unknown): Template[] => {
  const { version, items } = (content ?? {}) as Partial<TemplatesContent>;
  if (version !== VERSION || !Array.isArray(items)) return [];
  const byId = new Map<string, Template>();
  items.forEach((item) => {
    const template = parseTemplate(item);
    if (template && !byId.has(template.id)) byId.set(template.id, template);
  });
  return Array.from(byId.values())
    .sort((a, b) => b.updated_ts - a.updated_ts)
    .slice(0, MAX_TEMPLATES);
};

/** Why a template can't be saved. */
export class TemplateError extends Error {
  constructor(readonly reason: 'full' | 'too_long' | 'newer') {
    super(`Could not save the template: ${reason}`);
  }
}

/** The list with a change made to it. Throws rather than dropping something saved. */
export const changeTemplates = (content: unknown, change: TemplateChange): TemplatesContent => {
  if (isNewerTemplates(content)) throw new TemplateError('newer');
  const items = parseTemplates(content);
  if ('remove' in change) {
    return {
      version: VERSION,
      items: items.filter(({ id, updated_ts: ts }) => id !== change.remove || ts > change.ts),
    };
  }
  const template = parseTemplate(change.put);
  if (!template) throw new TemplateError('too_long');
  const others = items.filter(({ id }) => id !== template.id);
  if (others.length >= MAX_TEMPLATES) throw new TemplateError('full');
  const next = { version: VERSION, items: [template, ...others] };
  if (new TextEncoder().encode(JSON.stringify(next)).length > MAX_BYTES) {
    throw new TemplateError('full');
  }
  return next;
};

/** Whether a list already has a change, or a later one to the same template. */
export const hasChange = (content: unknown, change: TemplateChange): boolean => {
  const items = parseTemplates(content);
  if ('remove' in change) {
    return !items.some(({ id, updated_ts: ts }) => id === change.remove && ts <= change.ts);
  }
  return items.some(
    ({ id, updated_ts: ts }) => id === change.put.id && ts >= change.put.updated_ts
  );
};

const firstLine = (body: string) =>
  body
    .split('\n')
    .find((line) => line.trim() !== '')
    ?.trim() ?? '';

/** What a list shows: the name over the text, or the first line of the text over the rest. */
export const describeTemplate = ({ name, body }: Template): { title: string; preview: string } => {
  const text = (value: string) => value.replace(/\s+/g, ' ').trim();
  if (name) return { title: name, preview: text(body) };
  const title = firstLine(body);
  return { title, preview: text(body.slice(body.indexOf(title) + title.length)) };
};

export const searchTemplates = (items: Template[], query: string): Template[] => {
  const words = query.toLocaleLowerCase().split(/\s+/).filter(Boolean);
  return items.filter(({ name = '', body }) => {
    const text = `${name}\n${body}`.toLocaleLowerCase();
    return words.every((word) => text.includes(word));
  });
};
