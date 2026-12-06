"""Path-scoped git operations for /summon. Run: python -I scope.py -C <project> <cmd> [args]

  init                          git init if needed; keep .summon/ out of git (local exclude only)
  check-clean                   exit 1 if there are uncommitted changes or the branch is main/master
  base                          print HEAD's sha, or "empty" in a repo with no commits
  out-of-scope <scope>...       print changed paths that match none of the scopes
  accept "<msg>" <scope>...     commit only in-scope changes (exit 2 if none); print the new sha
  rollback <base> <scope>...    restore in-scope paths to <base>; delete in-scope files that did not exist there

A scope is a repo-relative file path, or a directory prefix ending in "/". Paths with spaces are fine.
Python bytecode caches and .summon/ are never counted as changes: agents create them, nobody authors them.
"""
import os, subprocess, sys, tempfile


def git(*args, env=None, check=True):
    r = subprocess.run(["git", "-c", "core.safecrlf=false", *args], capture_output=True, text=True,
                       encoding="utf-8", env=env)
    if check and r.returncode != 0:
        sys.exit(f"git {' '.join(args)} failed: {r.stderr.strip()}")
    return r


def head():
    r = git("rev-parse", "-q", "--verify", "HEAD", check=False)
    return r.stdout.strip() if r.returncode == 0 else None


def changed():
    tracked = git("diff", "--no-renames", "--name-only", "-z", "HEAD") if head() else git("ls-files", "-z")
    untracked = git("ls-files", "-z", "-o", "--exclude-standard")
    paths = set(filter(None, (tracked.stdout + untracked.stdout).split("\0")))
    skip = lambda p: p.startswith(".summon/") or p.endswith(".pyc") or "__pycache__/" in f"/{p}"
    return sorted(p for p in paths if not skip(p))


def in_scope(path, scopes):
    return any(path.startswith(s) if s.endswith("/") else path == s or path.startswith(s + "/") for s in scopes)


def main(argv):
    if len(argv) < 3 or argv[0] != "-C":
        sys.exit(__doc__)
    os.chdir(argv[1])
    cmd, args = argv[2], argv[3:]

    if cmd == "init":
        print("existing" if git("rev-parse", "--git-dir", check=False).returncode == 0 else (git("init", "-q"), "initialized")[1])
        ex = git("rev-parse", "--git-path", "info/exclude").stdout.strip()
        os.makedirs(os.path.dirname(ex) or ".", exist_ok=True)
        lines = open(ex, encoding="utf-8").read().splitlines() if os.path.exists(ex) else []
        if ".summon/" not in lines:
            with open(ex, "a", encoding="utf-8") as f:
                f.write("\n.summon/\n" if lines and lines[-1] else ".summon/\n")
    elif cmd == "check-clean":
        rc, n = 0, len(changed())
        if n:
            print(f"dirty: {n} files"); rc = 1
        branch = git("symbolic-ref", "--short", "-q", "HEAD", check=False).stdout.strip()
        if branch in ("main", "master"):
            print(f"protected-branch: {branch}"); rc = 1
        return rc
    elif cmd == "base":
        print(head() or "empty")
    elif cmd == "out-of-scope":
        for p in changed():
            if not in_scope(p, args):
                print(p)
    elif cmd == "accept":
        msg, scopes = args[0], args[1:]
        paths = [p for p in changed() if in_scope(p, scopes)]
        if not paths:
            print("nothing to commit", file=sys.stderr); return 2
        # Build the commit in a private index seeded from HEAD, so only these paths land (whatever else is
        # staged) and renames, `git mv` and deletions all behave the same.
        parent = head()
        fd, idx = tempfile.mkstemp(); os.close(fd); os.remove(idx)
        env = {**os.environ, "GIT_INDEX_FILE": idx}
        try:
            git("read-tree", parent, env=env) if parent else git("read-tree", "--empty", env=env)
            git("update-index", "--add", "--remove", "--", *paths, env=env)
            tree = git("write-tree", env=env).stdout.strip()
            new = git("commit-tree", tree, *(["-p", parent] if parent else []), "-m", msg).stdout.strip()
            git("update-ref", "-m", f"summon: {msg}", "HEAD", new, *([parent] if parent else []))
        finally:
            if os.path.exists(idx):
                os.remove(idx)
        git("reset", "-q", "--", *paths, check=False)  # sync the real index for these paths to the new HEAD
        print(new)
    elif cmd == "rollback":
        base, scopes = args[0], args[1:]
        for p in (p for p in changed() if in_scope(p, scopes)):
            if base != "empty" and git("cat-file", "-e", f"{base}:{p}", check=False).returncode == 0:
                git("checkout", "-q", base, "--", p)
                git("reset", "-q", "--", p, check=False)
            else:
                git("rm", "-q", "--cached", "--ignore-unmatch", "--", p)
                if os.path.lexists(p):
                    os.remove(p)
    else:
        sys.exit(f"unknown command: {cmd}\n{__doc__}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
