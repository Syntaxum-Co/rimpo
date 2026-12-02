#!/usr/bin/env bash
# Start a disposable Synapse instance from an empty working directory.
set -euo pipefail

python -m synapse.app.homeserver --server-name 127.0.0.1:8008 --config-path homeserver.yaml --generate-config --report-stats=no
python - <<'PYTHON'
from pathlib import Path

import yaml

path = Path("homeserver.yaml")
config = yaml.safe_load(path.read_text())
config["listeners"] = [
    {
        "port": 8008,
        "bind_addresses": ["127.0.0.1"],
        "type": "http",
        "resources": [{"names": ["client"]}],
    },
]
path.write_text(yaml.safe_dump(config))
PYTHON
exec python -m synapse.app.homeserver --config-path homeserver.yaml
