#!/usr/bin/env bash
# Smoke-test one harness in a throwaway herdr pane.
# Usage: smoke.sh <kind> [--env K=V]... -- <launch args...>
# Prints exactly one line: "PASS <kind> <secs>s" or "FAIL <kind>: <reason>". Always cleans up.
set -uo pipefail
kind="$1"; shift; envs=()
while [ $# -gt 0 ] && [ "$1" != -- ]; do [ "$1" = --env ] && envs+=(--env "$2") && shift; shift; done
[ "${1:-}" = -- ] && shift
h() { herdr "$@" 2>&1 | sed '/Are you an AI/,$d'; }
js() { python -I -c "import json,sys; d=json.load(sys.stdin); print(eval(sys.argv[1]))" "$1"; }

dir="$(mktemp -d)"; win="$(cygpath -w "$dir")"; name="smoke-$kind-$$"; pane=""
cleanup() { [ -n "$pane" ] && h pane close "$pane" >/dev/null; rm -rf "$dir" 2>/dev/null || { sleep 3; rm -rf "$dir" 2>/dev/null; } || true; }
trap cleanup EXIT
fail() { echo "FAIL $kind: $*"; exit 1; }

anchor="${SUMMON_ANCHOR:-$(h pane list | js 'd["result"]["panes"][0]["pane_id"]')}"
pane="$(h pane split "$anchor" --direction down --cwd "$win" "${envs[@]}" | js 'd["result"]["pane"]["pane_id"]')" || fail "pane split"
start=$SECONDS
[ "$kind" = agy ] && set -- "$@" --settings "{\"trustedWorkspaces\":[$(python -I -c "import json,sys;print(json.dumps(sys.argv[1]))" "$win")]}"
out="$(h agent start "$name" --kind "$kind" --pane "$pane" --timeout 120000 -- "$@")"
grep -q '"error"' <<<"$out" && fail "start: $(js 'd["error"]["message"]' <<<"$out") | $(h agent read "$name" --source visible --lines 8 | tr '\n' ' ' | cut -c1-300)"
st="$(h agent prompt "$name" "Create a file named ok.txt containing exactly OK. Then run the shell command: cat ok.txt. Then create .summon/reports/smoke.md containing the line: status: done. Reply DONE." \
      --wait --until idle --until done --until blocked --timeout 300000 | js 'd.get("result",d).get("agent",{}).get("agent_status") or d.get("error",{}).get("code")')"
# a stale 'blocked' can arrive right after submit; give it one settle wait
[ "$st" = blocked ] && sleep 5 && st="$(h agent get "$name" | js 'd["result"]["agent"]["agent_status"]')"
[ "$st" = blocked ] && fail "blocked: $(h agent read "$name" --source visible --lines 10 | tr '\n' ' ' | cut -c1-300)"
[ "$(tr -d '\r\n ' < "$dir/ok.txt" 2>/dev/null)" = OK ] || fail "ok.txt missing/wrong (state $st)"
grep -q 'status: done' "$dir/.summon/reports/smoke.md" 2>/dev/null || fail "report missing (state $st)"
echo "PASS $kind $((SECONDS-start))s | footer: $(h agent read "$name" --source visible --lines 40 | grep -v '^\s*$' | tail -3 | tr -s ' \n' ' ' | cut -c1-200)"
