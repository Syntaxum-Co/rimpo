#!/usr/bin/env bash
# Start a disposable Synapse instance from an empty working directory.
set -euo pipefail

python -m synapse.app.homeserver --server-name 127.0.0.1:8008 --config-path homeserver.yaml --generate-config --report-stats=no
python - <<'PYTHON'
import os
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
# The smoke tests log in, send and join far faster than people do. This server is
# thrown away after the run, so lift the rate limits as the local dev server does.
unlimited = {"per_second": 1000, "burst_count": 1000}
config["rc_message"] = unlimited
config["rc_registration"] = unlimited
config["rc_room_creation"] = unlimited
config["rc_login"] = {
    "address": unlimited,
    "account": unlimited,
    "failed_attempts": unlimited,
}
config["rc_joins"] = {"local": unlimited, "remote": unlimited}
config["rc_invites"] = {"per_room": unlimited, "per_user": unlimited}
config["rc_delayed_event_mgmt"] = unlimited
# Scheduled messages; without it Synapse has them off (docs/scheduled-messages.md).
config["max_event_delay_duration"] = "30d"
if os.environ.get("RIMPO_OPEN_REGISTRATION"):
    # The Android tests make their own accounts.
    config["enable_registration"] = True
    config["enable_registration_without_verification"] = True
path.write_text(yaml.safe_dump(config))
PYTHON
exec python -m synapse.app.homeserver --config-path homeserver.yaml
