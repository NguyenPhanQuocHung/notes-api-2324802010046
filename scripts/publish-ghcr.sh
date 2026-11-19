#!/usr/bin/env bash
set -euo pipefail

repo_root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
ghcr_owner="${GHCR_OWNER:-nguyenphanquochung}"

if [[ -z "${CR_PAT:-}" ]]; then
    echo 'Set CR_PAT in the environment from your Codespaces secret before publishing.' >&2
    exit 1
fi
if [[ ! "$ghcr_owner" =~ ^[a-z0-9-]+$ ]]; then
    echo 'GHCR_OWNER must be a lowercase GitHub owner name.' >&2
    exit 1
fi

cd "$repo_root"
docker build -t notes-api:1.0 .
printf '%s' "$CR_PAT" | docker login ghcr.io -u "$ghcr_owner" --password-stdin
trap 'docker logout ghcr.io >/dev/null 2>&1 || true' EXIT

image="ghcr.io/$ghcr_owner/notes-api:1.0"
docker tag notes-api:1.0 "$image"
docker push "$image"
