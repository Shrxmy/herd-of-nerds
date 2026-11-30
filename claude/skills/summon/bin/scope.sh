#!/usr/bin/env bash
# Path-scoped git operations for /summon. Usage: scope.sh -C <dir> <cmd> [args]
#   init | check-clean | base | out-of-scope <scope>... |
#   accept "<msg>" <scope>... | rollback <base> <scope>...
# A scope is a repo-relative file path, or a directory prefix ending in "/".
set -euo pipefail
[ "${1:-}" = -C ] || { echo "usage: scope.sh -C <dir> <cmd> ..." >&2; exit 64; }
cd "$2"; shift 2
cmd="${1:-}"; shift || true
git() { command git -c core.safecrlf=false "$@"; }  # CRLF warnings are noise for the caller

# Changed paths (tracked edits/deletes + untracked), one per line, excluding .summon/ and Python bytecode caches
# (agents running tests create those; they are never anyone's work).
changed() {
  { if git rev-parse -q --verify HEAD >/dev/null; then git diff --no-renames --name-only -z HEAD; else git ls-files -z; fi
    git ls-files -z -o --exclude-standard; } | tr '\0' '\n' \
    | grep -v -e '^\.summon/' -e '^$' -e '\(^\|/\)__pycache__/' -e '\.pyc$' | sort -u || true
}
in_scope() { # path scope...
  local p="$1" s; shift
  for s in "$@"; do
    case "$s" in */) [[ "$p" == "$s"* ]] && return 0 ;; *) [[ "$p" == "$s" || "$p" == "$s/"* ]] && return 0 ;; esac
  done; return 1
}
scoped() { local p; while IFS= read -r p; do in_scope "$p" "$@" && printf '%s\n' "$p"; done < <(changed); }

case "$cmd" in
  init)
    if git rev-parse --git-dir >/dev/null 2>&1; then echo existing; else git init -q; echo initialized; fi
    ex="$(git rev-parse --git-path info/exclude)"; mkdir -p "$(dirname "$ex")"
    grep -qx '.summon/' "$ex" 2>/dev/null || echo '.summon/' >> "$ex" ;;
  check-clean)
    rc=0; n="$(changed | grep -c . || true)"
    [ "$n" -gt 0 ] && { echo "dirty: $n files"; rc=1; }
    b="$(git symbolic-ref --short -q HEAD || true)"
    [[ "$b" == main || "$b" == master ]] && { echo "protected-branch: $b"; rc=1; }
    exit $rc ;;
  base)
    git rev-parse -q --verify HEAD || echo empty ;;
  out-of-scope)
    while IFS= read -r p; do in_scope "$p" "$@" || printf '%s\n' "$p"; done < <(changed) ;;
  accept)
    msg="$1"; shift
    mapfile -t paths < <(scoped "$@")
    [ ${#paths[@]} -eq 0 ] && { echo "nothing to commit" >&2; exit 2; }
    # Build the commit in a private index seeded from HEAD, so only these paths land (whatever else is staged)
    # and renames/`git mv`/deletions all work the same.
    idx="$(mktemp)"; trap 'rm -f "$idx"' EXIT
    parent=(); if head="$(git rev-parse -q --verify HEAD)"; then parent=(-p "$head"); GIT_INDEX_FILE="$idx" git read-tree "$head"; else GIT_INDEX_FILE="$idx" git read-tree --empty; fi
    GIT_INDEX_FILE="$idx" git update-index --add --remove -- "${paths[@]}"
    new="$(git commit-tree "$(GIT_INDEX_FILE="$idx" git write-tree)" "${parent[@]}" -m "$msg")"
    git update-ref -m "summon: $msg" HEAD "$new" ${head:+"$head"}
    git reset -q -- "${paths[@]}" 2>/dev/null || true  # sync the real index for these paths to the new HEAD
    echo "$new" ;;
  rollback)
    base="$1"; shift
    mapfile -t paths < <(scoped "$@")
    for p in "${paths[@]}"; do
      if [ "$base" != empty ] && git cat-file -e "$base:$p" 2>/dev/null; then
        git checkout -q "$base" -- "$p"; git reset -q -- "$p" 2>/dev/null || true
      else
        git rm -q --cached --ignore-unmatch -- "$p" >/dev/null; rm -f -- "$p"
      fi
    done ;;
  *) echo "unknown command: $cmd" >&2; exit 64 ;;
esac
