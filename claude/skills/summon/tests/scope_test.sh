#!/usr/bin/env bash
# Self-check for bin/scope.sh. Run: bash tests/scope_test.sh
set -uo pipefail
S="$(cd "$(dirname "$0")/.." && pwd)/bin/scope.sh"
T="$(mktemp -d)/proj with space"; mkdir -p "$T"
fails=0
ok()   { echo "PASS $1"; }
bad()  { echo "FAIL $1"; fails=$((fails+1)); }
check(){ if eval "$2"; then ok "$1"; else bad "$1"; fi; }

cd "$T"
check "init new repo"        '[ "$(bash "$S" -C "$T" init)" = initialized ]'
check "init is idempotent"   '[ "$(bash "$S" -C "$T" init)" = existing ]'
check "summon excluded"      'grep -qx ".summon/" .git/info/exclude'
git -c user.name=t -c user.email=t@t commit -q --allow-empty -m root
git checkout -q -b work
check "clean on work"        'bash "$S" -C "$T" check-clean >/dev/null'
mkdir -p .summon && echo x > .summon/plan.md
check ".summon ignored"      'bash "$S" -C "$T" check-clean >/dev/null'
echo u > "untracked file.txt"
out="$(bash "$S" -C "$T" check-clean)"; rc=$?
check "untracked = dirty"    '[ $rc -ne 0 ] && grep -q "dirty: 1" <<<"$out"'
rm "untracked file.txt"
mkdir -p pkg/__pycache__ && echo b > pkg/__pycache__/m.cpython-313.pyc
check "bytecode not dirty"   'bash "$S" -C "$T" check-clean >/dev/null'
rm -r pkg
git checkout -q -b main
out="$(bash "$S" -C "$T" check-clean)"; rc=$?
check "main is protected"    '[ $rc -ne 0 ] && grep -q "protected-branch: main" <<<"$out"'
git checkout -q work

mkdir -p a b && echo 1 > a/x.txt && echo 1 > "b/y y.txt" && echo 1 > c.txt
git add -A && git -c user.name=t -c user.email=t@t commit -q -m base
base="$(bash "$S" -C "$T" base)"
check "base is HEAD"         '[ "$base" = "$(git rev-parse HEAD)" ]'
echo 2 > a/x.txt; echo 2 > "b/y y.txt"; echo 2 > c.txt
check "out-of-scope"         '[ "$(bash "$S" -C "$T" out-of-scope a/ b/)" = c.txt ]'
check "out-of-scope file"    '[ "$(bash "$S" -C "$T" out-of-scope a/x.txt "b/y y.txt")" = c.txt ]'

bash "$S" -C "$T" accept "t1" a/ >/dev/null
check "accept only scope"    '[ "$(git show --name-only --format= HEAD)" = a/x.txt ]'
check "others uncommitted"   '[ "$(git status --porcelain | wc -l)" -eq 2 ]'
bash "$S" -C "$T" accept "noop" a/ >/dev/null; rc=$?
check "accept nothing = 2"   '[ $rc -eq 2 ]'

echo new > b/new.txt
bash "$S" -C "$T" rollback "$base" b/
check "rollback tracked"     '[ "$(cat "b/y y.txt")" = 1 ]'
check "rollback new file"    '[ ! -e b/new.txt ]'
check "rollback leaves c"    '[ "$(cat c.txt)" = 2 ]'
check "rollback leaves a"    '[ "$(cat a/x.txt)" = 2 ]'

git checkout -q -- . && git clean -qfd -- c.txt a b 2>/dev/null; git add -A; git -c user.name=t -c user.email=t@t commit -q -m pre-rename --allow-empty
base2="$(git rev-parse HEAD)"
git mv a/x.txt a/renamed.txt
check "rename lists both"    '[ "$(bash "$S" -C "$T" out-of-scope b/ | sort | tr "\n" " ")" = "a/renamed.txt a/x.txt " ]'
bash "$S" -C "$T" rollback "$base2" a/
check "rollback rename"      '[ -f a/x.txt ] && [ ! -e a/renamed.txt ] && [ -z "$(git status --porcelain -- a/)" ]'
git mv a/x.txt a/renamed.txt
bash "$S" -C "$T" accept "mv" a/ >/dev/null
check "accept rename"        '[ "$(git show --name-status --format= HEAD | cut -c1)" = R ] || [ "$(git show --name-only --format= HEAD | sort | tr "\n" " ")" = "a/renamed.txt a/x.txt " ]'

rm -rf "$(dirname "$T")"
[ $fails -eq 0 ] && echo "ALL PASS" || { echo "$fails FAILED"; exit 1; }
