#!/bin/sh
# Installs the Matrix crypto library for the sidecar. The package downloads its native
# library in a postinstall script that verifies nothing, so scripts stay off and the
# library is fetched here and checked against the hashes in native.sha256.
set -eu

cd "$(dirname "$0")"
npm ci --ignore-scripts --no-audit --no-fund

package=node_modules/@matrix-org/matrix-sdk-crypto-nodejs
version=$(node -p "require('./$package/package.json').version")
library="matrix-sdk-crypto.linux-$(node -p process.arch)-gnu.node"
expected=$(grep "  $library\$" native.sha256) || {
  echo "no pinned library for this platform: $library" >&2
  exit 1
}

node --input-type=module - "$version" "$library" "$package/$library.part" <<'JS'
import { writeFile } from 'node:fs/promises';

const [version, library, target] = process.argv.slice(2);
const response = await fetch(
  `https://github.com/matrix-org/matrix-rust-sdk-crypto-nodejs/releases/download/v${version}/${library}`
);
if (!response.ok) throw new Error(`download failed: HTTP ${response.status}`);
await writeFile(target, Buffer.from(await response.arrayBuffer()));
JS

cd "$package"
if ! echo "$expected.part" | sha256sum -c -; then
  rm -f "$library.part"
  exit 1
fi
mv "$library.part" "$library"
