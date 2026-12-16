#!/usr/bin/env bash
# Pulls Docker Hub images before a build, falling back to Google's read-only Docker Hub mirror
# (mirror.gcr.io) when Docker Hub refuses the runner, as it does when it rate-limits GitHub's
# runners. The mirror's copy is tagged with the Docker Hub name, so the build uses it locally.
# Usage: scripts/pull-base-images.sh <dockerfile>...
set -euo pipefail

for dockerfile in "$@"; do
  for image in $(awk 'toupper($1) == "FROM" { print $2 }' "$dockerfile"); do
    for attempt in 1 2 3; do
      if docker pull --quiet "$image"; then
        continue 2
      fi
      case "$image" in
        */*) mirror="mirror.gcr.io/$image" ;;
        *) mirror="mirror.gcr.io/library/$image" ;;
      esac
      if docker pull --quiet "$mirror"; then
        docker tag "$mirror" "$image"
        echo "Pulled $image from $mirror"
        continue 2
      fi
      sleep $((attempt * 10))
    done
    echo "Could not pull $image from Docker Hub or its mirror" >&2
    exit 1
  done
done
