"""Self-check for bin/scope.py. Run: python -m unittest discover -s tests   (from the skill folder)"""
import os, shutil, subprocess, sys, tempfile, unittest
from pathlib import Path

SCOPE = str(Path(__file__).resolve().parent.parent / "bin" / "scope.py")


def git(cwd, *args):
    return subprocess.run(["git", "-c", "core.safecrlf=false", "-c", "user.name=t", "-c", "user.email=t@t", *args],
                          cwd=cwd, capture_output=True, text=True, check=True).stdout.strip()


class ScopeTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp()
        self.p = Path(self.tmp) / "proj with space"
        self.p.mkdir()

    def tearDown(self):
        shutil.rmtree(self.tmp, ignore_errors=True)

    def s(self, *args):
        r = subprocess.run([sys.executable, "-I", SCOPE, "-C", str(self.p), *args], capture_output=True, text=True)
        return r.returncode, r.stdout.strip()

    def w(self, rel, text):
        f = self.p / rel
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_text(text)

    def r(self, rel):
        return (self.p / rel).read_text().strip()

    def committed_repo(self):
        self.assertEqual(self.s("init")[1], "initialized")
        git(self.p, "commit", "-q", "--allow-empty", "-m", "root")
        git(self.p, "checkout", "-q", "-b", "work")

    def test_init_and_clean(self):
        self.committed_repo()
        self.assertEqual(self.s("init")[1], "existing")
        self.assertIn(".summon/", (self.p / ".git/info/exclude").read_text().splitlines())
        self.assertEqual(self.s("check-clean")[0], 0)
        self.w(".summon/plan.md", "x")
        self.w("pkg/__pycache__/m.cpython-313.pyc", "b")
        self.assertEqual(self.s("check-clean")[0], 0, ".summon and bytecode are not dirty")
        self.w("untracked file.txt", "u")
        rc, out = self.s("check-clean")
        self.assertEqual((rc, "dirty: 1" in out), (1, True))
        (self.p / "untracked file.txt").unlink()
        git(self.p, "checkout", "-q", "-B", "main")  # -B: main may already exist when init.defaultBranch=main
        rc, out = self.s("check-clean")
        self.assertEqual((rc, "protected-branch: main" in out), (1, True))

    def test_scope_accept_rollback(self):
        self.committed_repo()
        for f in ("a/x.txt", "b/y y.txt", "c.txt"):
            self.w(f, "1")
        git(self.p, "add", "-A"); git(self.p, "commit", "-q", "-m", "base")
        base = self.s("base")[1]
        self.assertEqual(base, git(self.p, "rev-parse", "HEAD"))
        for f in ("a/x.txt", "b/y y.txt", "c.txt"):
            self.w(f, "2")
        self.assertEqual(self.s("out-of-scope", "a/", "b/")[1], "c.txt")
        self.assertEqual(self.s("out-of-scope", "a/x.txt", "b/y y.txt")[1], "c.txt")

        self.s("accept", "t1", "a/")
        self.assertEqual(git(self.p, "show", "--name-only", "--format=", "HEAD"), "a/x.txt")
        self.assertEqual(len(git(self.p, "status", "--porcelain").splitlines()), 2)
        self.assertEqual(self.s("accept", "noop", "a/")[0], 2)

        self.w("b/new.txt", "new")
        self.s("rollback", base, "b/")
        self.assertEqual(self.r("b/y y.txt"), "1")
        self.assertFalse((self.p / "b/new.txt").exists())
        self.assertEqual((self.r("c.txt"), self.r("a/x.txt")), ("2", "2"))

    def test_renames(self):
        self.committed_repo()
        self.w("a/x.txt", "1")
        git(self.p, "add", "-A"); git(self.p, "commit", "-q", "-m", "base")
        base = self.s("base")[1]
        git(self.p, "mv", "a/x.txt", "a/renamed.txt")
        self.assertEqual(self.s("out-of-scope", "b/")[1].split(), ["a/renamed.txt", "a/x.txt"])
        self.s("rollback", base, "a/")
        self.assertTrue((self.p / "a/x.txt").exists() and not (self.p / "a/renamed.txt").exists())
        self.assertEqual(git(self.p, "status", "--porcelain", "--", "a/"), "")
        git(self.p, "mv", "a/x.txt", "a/renamed.txt")
        self.w("other.txt", "o"); git(self.p, "add", "other.txt")
        self.s("accept", "mv", "a/")
        self.assertTrue(git(self.p, "show", "-M", "--name-status", "--format=", "HEAD").startswith("R"))
        self.assertEqual(git(self.p, "status", "--porcelain"), "A  other.txt", "unrelated staged file untouched")

    def test_empty_repo_accept(self):
        self.s("init")
        self.w("new.txt", "n")
        self.assertEqual(self.s("base")[1], "empty")
        self.s("accept", "first", "new.txt")
        self.assertEqual(git(self.p, "show", "--name-only", "--format=", "HEAD"), "new.txt")


if __name__ == "__main__":
    unittest.main()
