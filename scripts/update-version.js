import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
const requested = process.argv[2];
if (!requested || requested.startsWith('-')) {
  console.error('Provide a version such as 1.1 or 1.1.0.');
  process.exit(1);
}
const target = /^\d+\.\d+$/.test(requested) ? `${requested}.0` : requested;

const packagePath = new URL('package.json', root);
const tauriPath = new URL('src-tauri/tauri.conf.json', root);
const tauriConfig = JSON.parse(readFileSync(tauriPath, 'utf8'));
const cargoFiles = [
  ['src-tauri/Cargo.toml', /(\[package\]\nname = "rimpo"\nversion = ")[^"]+"/],
  ['src-tauri/Cargo.lock', /(\[\[package\]\]\nname = "rimpo"\nversion = ")[^"]+"/],
].map(([path, pattern]) => {
  const file = new URL(path, root);
  const content = readFileSync(file, 'utf8');
  if (!pattern.test(content)) throw new Error(`Missing rimpo package version in ${path}`);
  return { file, content, pattern };
});

const npmCli = process.env.npm_execpath;
const npmArgs = npmCli ? [npmCli] : [];
execFileSync(
  npmCli ? process.execPath : 'npm',
  [
    ...npmArgs,
    'version',
    target,
    '--no-git-tag-version',
    '--allow-same-version',
    '--ignore-scripts',
  ],
  { cwd: fileURLToPath(root), stdio: 'inherit' }
);
const { version } = JSON.parse(readFileSync(packagePath, 'utf8'));
writeFileSync(tauriPath, `${JSON.stringify({ ...tauriConfig, version }, null, 2)}\n`);
cargoFiles.forEach(({ file, content, pattern }) => {
  writeFileSync(
    file,
    content.replace(pattern, (_, prefix) => `${prefix}${version}"`)
  );
});
