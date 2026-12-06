#!/bin/sh
# No reports/artifacts: findings are fully redacted in console output.
set -eu
cd "$(dirname "$0")/.."
if [ -e .gitleaksignore ] || [ -L .gitleaksignore ]; then
  echo 'Secret scan refuses repository fingerprint exclusions (.gitleaksignore).' >&2
  exit 1
fi
case "${1:-history}" in
  staged) set -- --staged ;;
  history) set -- --log-opts=--all ;;
  *) echo 'Usage: sh scripts/check-secrets.sh [staged|history]' >&2; exit 2 ;;
esac
scan_config=$(mktemp)
trap 'rm -f "$scan_config"' EXIT
printf '[extend]\nuseDefault = true\n' > "$scan_config"
gitleaks git "$@" --config "$scan_config" --gitleaks-ignore-path /dev/null \
  --redact=100 --ignore-gitleaks-allow --no-banner .
