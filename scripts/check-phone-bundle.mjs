// Checks how much JavaScript and CSS a phone downloads and parses to open /home/.
//
// Run it after a build that writes Vite's manifest, which shipped builds leave out:
//   RIMPO_BUNDLE_MANIFEST=1 npm run build && node scripts/check-phone-bundle.mjs
// It reads dist/.vite/manifest.json and adds up the entry chunk, everything the entry imports
// statically, its CSS, and the lazy chunks the phone /home/ screen loads (PHONE_HOME_LAZY).
// Fonts, the crypto WebAssembly and other assets are not counted.
//
// `--record` writes the measured size into BASELINE_BYTES below. That is done once, before an
// optimization, so the budget can be checked against it.
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

// Size before Task 21 (desktop-only and pushed screens lazy-loaded), recorded with --record.
const BASELINE_BYTES = 4298951;
// The target is at least 20% under the baseline.
const BUDGET_BYTES = BASELINE_BYTES === null ? null : Math.floor(BASELINE_BYTES * 0.8);

// Lazy chunks the phone /home/ screen always loads, by manifest key (source path).
const PHONE_HOME_LAZY = ['node_modules/matrix-js-sdk/lib/rust-crypto/index.js'];

const root = new URL('../', import.meta.url);
const dist = new URL('dist/', root);

const readManifest = () => {
  try {
    return JSON.parse(readFileSync(new URL('.vite/manifest.json', dist), 'utf8'));
  } catch (error) {
    throw new Error(
      `Build with RIMPO_BUNDLE_MANIFEST=1 first: could not read dist/.vite/manifest.json (${error})`
    );
  }
};

/** Files (JS and CSS) of `key` and of everything it imports statically. */
const staticClosure = (manifest, key, files = new Set()) => {
  const chunk = manifest[key];
  if (!chunk) throw new Error(`The manifest has no chunk for ${key}.`);
  if (files.has(chunk.file)) return files;
  files.add(chunk.file);
  (chunk.css ?? []).forEach((css) => files.add(css));
  (chunk.imports ?? []).forEach((imported) => staticClosure(manifest, imported, files));
  return files;
};

const measure = () => {
  const manifest = readManifest();
  const entries = Object.keys(manifest).filter((key) => manifest[key].isEntry);
  if (entries.length !== 1) throw new Error(`Expected one entry chunk, found ${entries.length}.`);
  const files = staticClosure(manifest, entries[0]);
  PHONE_HOME_LAZY.forEach((key) => staticClosure(manifest, key, files));
  let bytes = 0;
  let gzip = 0;
  const rows = [...files].sort().map((file) => {
    const content = readFileSync(new URL(file, dist));
    bytes += content.length;
    gzip += gzipSync(content).length;
    return { file, bytes: content.length };
  });
  return { bytes, gzip, rows };
};

const kb = (bytes) => `${(bytes / 1024).toFixed(1)} KiB`;

const { bytes, gzip, rows } = measure();
rows.forEach((row) => console.log(`${kb(row.bytes).padStart(12)}  ${row.file}`));
console.log(`Phone /home/ JS and CSS: ${kb(bytes)} (${kb(gzip)} gzipped).`);

if (process.argv.includes('--record')) {
  const script = fileURLToPath(import.meta.url);
  const source = readFileSync(script, 'utf8');
  const recorded = source.replace(
    /^const BASELINE_BYTES = .*;$/m,
    `const BASELINE_BYTES = ${bytes};`
  );
  if (recorded === source && BASELINE_BYTES !== bytes) {
    throw new Error('Could not find the BASELINE_BYTES line to record the size.');
  }
  writeFileSync(script, recorded);
  console.log(`Recorded the baseline: ${bytes} bytes.`);
} else if (BUDGET_BYTES === null) {
  console.error('No baseline recorded yet. Run with --record on the build before optimizing.');
  process.exit(1);
} else {
  const change = ((bytes / BASELINE_BYTES - 1) * 100).toFixed(1);
  console.log(`Baseline ${kb(BASELINE_BYTES)}, budget ${kb(BUDGET_BYTES)}, change ${change}%.`);
  if (bytes > BUDGET_BYTES) {
    console.error(`Over budget by ${kb(bytes - BUDGET_BYTES)}.`);
    process.exit(1);
  }
}
