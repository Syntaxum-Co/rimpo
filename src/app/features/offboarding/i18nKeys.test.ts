import { readdirSync, readFileSync } from 'fs';
import { join, resolve } from 'path';
import { describe, expect, it } from 'vitest';

type Tree = { [key: string]: string | Tree };
const load = (lng: string): Tree =>
  JSON.parse(readFileSync(resolve(__dirname, '../../../..', `public/locales/${lng}.json`), 'utf8'));
const leaves = (tree: Tree, prefix: string): string[] =>
  Object.entries(tree).flatMap(([name, value]) =>
    typeof value === 'string' ? [`${prefix}.${name}`] : leaves(value, `${prefix}.${name}`)
  );
const sources = readdirSync(__dirname)
  .filter((name) => /\.tsx?$/.test(name) && !name.includes('.test.'))
  .map((name) => readFileSync(join(__dirname, name), 'utf8'))
  .join('\n');
const used = new Set(
  Array.from(sources.matchAll(/'(Offboarding\.[A-Za-z_.]+)'/g), ([, key]) => key)
);

describe.each(['en', 'pt-BR'])('offboarding copy in %s', (lng) => {
  const keys = new Set(
    leaves(load(lng).Offboarding as Tree, 'Offboarding').map((key) =>
      key.replace(/_(one|other)$/, '')
    )
  );
  it('has every key used, and no other', () => {
    expect(Array.from(keys).sort()).toEqual(Array.from(used).sort());
  });
});
