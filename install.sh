#!/usr/bin/env bash
# Install the FlakyHunter CLI as `flakyhunter` in ~/.local/bin.
# Stdlib-only Python 3 — nothing else to install, nothing uploaded.
set -euo pipefail

cd "$(dirname "$0")"

if ! command -v python3 >/dev/null 2>&1; then
  echo "install.sh: python3 is required (3.10+)." >&2
  exit 1
fi
python3 - <<'PY'
import sys
if sys.version_info < (3, 10):
    sys.exit("install.sh: python3 3.10+ required, found " + sys.version.split()[0])
PY

DEST="${FLAKYHUNTER_BIN:-$HOME/.local/bin}"
mkdir -p "$DEST"
install -m 0755 cli/flakyhunter.py "$DEST/flakyhunter"

echo "Installed: $DEST/flakyhunter"
case ":$PATH:" in
  *":$DEST:"*) ;;
  *) echo "Note: $DEST is not on your PATH. Add it, or run $DEST/flakyhunter directly." ;;
esac
echo "Try:  flakyhunter history.csv --fail-on-flaky"
