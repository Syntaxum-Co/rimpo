import { readdirSync } from 'fs';
import { relative, resolve } from 'path';
import { expect, it } from 'vitest';

const SRC = resolve(__dirname, '..');

const filesIn = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = resolve(dir, entry.name);
    return entry.isDirectory() ? filesIn(path) : [path];
  });

/**
 * macOS and Windows ignore case in file names. There, `./Notes` can load `notes.ts` instead of
 * `Notes.tsx`: a static import stops the build, and a lazy one only fails when it is opened.
 */
it('has no two modules whose paths differ only in case', () => {
  const byPath = new Map<string, Set<string>>();
  filesIn(SRC)
    .filter((path) => /\.[jt]sx?$/.test(path))
    .forEach((path) => {
      const name = relative(SRC, path).replace(/\.[jt]sx?$/, '');
      const key = name.toLowerCase();
      byPath.set(key, (byPath.get(key) ?? new Set()).add(name));
    });
  expect(byPath.size).toBeGreaterThan(500);
  const clashes = Array.from(byPath.values(), (names) => Array.from(names));
  expect(clashes.filter((names) => names.length > 1)).toEqual([]);
});
