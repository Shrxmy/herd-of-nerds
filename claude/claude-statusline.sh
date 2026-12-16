#!/usr/bin/env sh
set -eu

# Cross-platform POSIX twin of claude-statusline.ps1 for Linux and macOS.
# Prints nothing if oh-my-posh or the theme config isn't installed.
OMP="$(command -v oh-my-posh 2>/dev/null || true)"
CONFIG="$HOME/.claude/claude-teal.omp.json"

[ -n "$OMP" ] && [ -f "$CONFIG" ] || exit 0

PAYLOAD="$(cat)"
[ -n "$(printf '%s' "$PAYLOAD" | tr -d '[:space:]')" ] || exit 0

RENDERED="$(printf '%s' "$PAYLOAD" | "$OMP" claude --config "$CONFIG" 2>/dev/null || true)"
[ -n "$RENDERED" ] || exit 0

# Combine the two unpadded lines across COLUMNS - 4 (matching Claude Code's horizontal inset).
if command -v python3 >/dev/null 2>&1; then
  COLUMNS="${COLUMNS:-}" RENDERED="$RENDERED" python3 - <<'PY'
import os, re, shutil, sys

lines = os.environ.get("RENDERED", "").splitlines()
if not lines:
    sys.exit(0)
left = lines[0].rstrip()
right = lines[1].rstrip() if len(lines) > 1 else ""

ansi = re.compile(r"\x1b(?:\[[0-9;?]*[ -/]*[@-~]|\][^\x07\x1b]*(?:\x07|\x1b\\)|.)")
lw = len(ansi.sub("", left))
rw = len(ansi.sub("", right))

try:
    cols = int(os.environ.get("COLUMNS") or 0)
except ValueError:
    cols = 0
if cols < 40:
    cols = shutil.get_terminal_size((120, 24)).columns

usable = max(20, cols - 4)
gap = max(1, usable - lw - rw)
sys.stdout.write(left + (" " * gap) + right)
PY
else
  printf '%s' "$RENDERED" | tr '\n' ' '
fi
