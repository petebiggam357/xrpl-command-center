#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
RELEASE_DIR="$(cd "${SCRIPT_DIR}/../release" && pwd)"

LATEST="$(
  find "${RELEASE_DIR}" -maxdepth 1 -type f -name 'XRPL-Command-Center-*-linux-x86_64.AppImage' \
    | sort -V \
    | tail -n 1
)"

if [[ -z "${LATEST}" || ! -f "${LATEST}" ]]; then
  echo "No XRPL Command Center AppImage found in ${RELEASE_DIR}" >&2
  exit 1
fi

if [[ "${1:-}" == "--print-path" ]]; then
  echo "${LATEST}"
  exit 0
fi

chmod +x "${LATEST}" 2>/dev/null || true
exec "${LATEST}" --no-sandbox "$@"
