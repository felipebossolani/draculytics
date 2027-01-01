#!/usr/bin/env bash
# Runs the pinned Blood 0.0.29 inside engine/, whatever version is the default on this machine.
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
pinned="$HOME/.blood/toolchains/v0.0.29/blood"
blood="${BLOOD:-$([ -x "$pinned" ] && echo "$pinned" || echo blood)}"

case "$("$blood" --version)" in
  "blood 0.0.29 "*) ;;
  *) echo "Blood 0.0.29 is required" >&2; exit 1 ;;
esac

cd "$root/engine"
exec "$blood" "$@"
