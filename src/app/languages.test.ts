import { readdirSync, readFileSync } from 'fs';
import { resolve } from 'path';
import { describe, expect, it } from 'vitest';
import { LANGUAGE_NAMES, SUPPORTED_LANGUAGES, toSupportedLanguage } from './languages';

type Tree = { [key: string]: string | Tree };

const DIR = resolve(__dirname, '../../public/locales');
const PLURAL = /_(zero|one|two|few|many|other)$/;

const flatten = (tree: Tree, prefix = ''): Array<[string, string]> =>
  Object.entries(tree).flatMap(([name, value]) =>
    typeof value === 'string'
      ? [[prefix + name, value] as [string, string]]
      : flatten(value, `${prefix}${name}.`)
  );
const load = (lng: string): Map<string, string> =>
  new Map(flatten(JSON.parse(readFileSync(resolve(DIR, `${lng}.json`), 'utf8'))));

/** What the code fills in or renders: `{{name}}` values and `<tag>` markers. */
const slots = (text: string): string[] =>
  Array.from(new Set(text.match(/\{\{[^}]+\}\}|<\/?\w+\/?>/g) ?? [])).sort();

const COUNTS = Array.from(Array(201).keys());
const en = load('en');
const isPlural = (key: string) => PLURAL.test(key) && en.has(key.replace(PLURAL, '_other'));

describe('languages', () => {
  it('has one file for each language', () => {
    const files = readdirSync(DIR).map((name) => name.replace(/\.json$/, ''));
    expect(files.sort()).toEqual([...SUPPORTED_LANGUAGES].sort());
  });

  it('names every language', () => {
    expect(Object.keys(LANGUAGE_NAMES).sort()).toEqual([...SUPPORTED_LANGUAGES].sort());
  });

  it('maps what a device reports to a file', () => {
    expect(
      ['pt-PT', 'de-AT', 'zh-Hans-CN', 'zh', 'ja-JP', 'es-419', 'et', 'sv', 'EN-us'].map(
        toSupportedLanguage
      )
    ).toEqual(['pt-BR', 'de', 'zh-CN', 'zh-CN', 'ja', 'es', 'et', 'en', 'en']);
  });
});

describe.each(SUPPORTED_LANGUAGES.filter((lng) => lng !== 'en'))('copy in %s', (lng) => {
  const copy = load(lng);
  const rules = new Intl.PluralRules(lng);
  const forms = Array.from(new Set(COUNTS.map((n) => rules.select(n))));

  it('has every string, with the plural forms of the language, and no other', () => {
    const expected = Array.from(en.keys()).flatMap((key) =>
      isPlural(key) ? forms.map((form) => key.replace(PLURAL, `_${form}`)) : [key]
    );
    expect(Array.from(copy.keys()).sort()).toEqual(Array.from(new Set(expected)).sort());
  });

  it('keeps the values and markers of every string', () => {
    const wrong = Array.from(copy).filter(([key, text]) => {
      const source = en.get(isPlural(key) ? key.replace(PLURAL, '_other') : key) ?? '';
      const wanted = slots(source);
      // A form used for exactly one number may spell it out. Nothing is counted down to zero.
      const spelled =
        isPlural(key) &&
        COUNTS.filter((n) => n > 0 && key.endsWith(`_${rules.select(n)}`)).length === 1;
      const found = slots(text);
      return (
        text.trim() === '' ||
        found.some((slot) => !wanted.includes(slot)) ||
        wanted.some((slot) => !found.includes(slot) && !(spelled && slot === '{{count}}'))
      );
    });
    expect(wrong).toEqual([]);
  });
});
