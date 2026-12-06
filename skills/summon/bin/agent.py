"""Drive summoned agents in herdr tabs, using roster.toml. Run: python -I agent.py <cmd> ...

  spawn    <Name> <spec> <project>     open a background tab "<Name> · <model>" and start the agent there
  dispatch <Name> <text>               submit a prompt and return once the agent has started on it
  wait     <Name>... [--any] [--timeout S]
                                       block until all (or, with --any, the first) of them finish; one STATE line each
  send     <Name> <text> [timeout_s]   dispatch + wait for one agent
  close    <Name>                      close the agent's tab
  smoke    <spec>                      check a roster entry end to end in a throwaway folder: PASS/FAIL line

spec = a tier from roster.toml (free|light|normal|heavy|max) or harness:model.
Works from any shell or harness that can run python. Output stays short to keep the caller's context small.
"""
import json, os, shutil, subprocess, sys, tempfile, time, tomllib
from pathlib import Path

ROSTER = tomllib.loads((Path(__file__).resolve().parent.parent / "roster.toml").read_text(encoding="utf-8"))
DONE = ("idle", "done", "blocked")


def herdr(*args):
    p = subprocess.run(["herdr", *args], capture_output=True, text=True, encoding="utf-8", errors="replace")
    out = (p.stdout or p.stderr).split("Are you an AI?")[0].strip()
    try:
        return json.loads(out)
    except json.JSONDecodeError:
        return {"text": out}


def agent(name):
    return herdr("agent", "get", name).get("result", {}).get("agent")


def visible(name, n=10):
    t = herdr("agent", "read", name, "--source", "visible", "--lines", "40").get("text", "")
    return "\n".join([l for l in t.splitlines() if l.strip()][-n:])


def resolve(spec):
    if spec in ROSTER["tiers"]:
        t = ROSTER["tiers"][spec]
        return t["harness"], t["model"]
    harness, _, model = spec.partition(":")
    if harness not in ROSTER["harness"] or not model:
        sys.exit(f"ERROR unknown spec {spec!r}: use a tier ({', '.join(ROSTER['tiers'])}) or harness:model")
    return harness, model


def workspace():
    # The calling session's own workspace (herdr sets HERDR_WORKSPACE_ID in its panes), so summons open next to
    # it even if the user is looking at another workspace. Outside herdr: the focused one.
    ws = os.environ.get("SUMMON_WORKSPACE") or os.environ.get("HERDR_WORKSPACE_ID")
    if ws:
        return ws
    panes = herdr("pane", "list").get("result", {}).get("panes", [])
    if not panes:
        sys.exit("ERROR no herdr panes found: is herdr running?")
    return next((p for p in panes if p.get("focused")), panes[0])["workspace_id"]


def winpath(p):
    """Absolute native path. On Windows: accepts /c/... (Git Bash) paths and expands 8.3 short names
    (e.g. C:\Users\LONGNA~1), because agy's trusted-folder check compares the exact text."""
    if os.name != "nt":
        return str(Path(p).resolve())
    if p.startswith("/") and len(p) > 2 and p[2] == "/":
        p = f"{p[1]}:{p[2:]}"
    p = str(Path(p).resolve())
    import ctypes
    buf = ctypes.create_unicode_buffer(32768)
    return buf.value if ctypes.windll.kernel32.GetLongPathNameW(p, buf, len(buf)) else p


def spawn(label, spec, project):
    name = label.lower()  # herdr agent ids must be lowercase; the tab label keeps the display name
    if (a := agent(name)):
        print(f"READY {name} tab={a['tab_id']} (reused)")
        return 0
    harness, model = resolve(spec)
    h = ROSTER["harness"][harness]
    win = winpath(project)
    fill = lambda s: s.replace("{model}", model).replace("{project_json}", json.dumps(win)[1:-1])
    # One tab per summon, opened in the background so the user's focus stays where it is.
    tab = ["tab", "create", "--workspace", workspace(), "--cwd", win, "--label", f"{label} · {model}", "--no-focus"]
    for e in h.get("env", []):
        tab += ["--env", fill(e)]
    out = herdr(*tab)
    created = out.get("result", {})
    pane = created.get("root_pane", {}).get("pane_id")
    if not pane:
        err = out.get("error", {})
        hint = " (open herdr first, then retry)" if err.get("code") == "server_not_running" else ""
        print(f"ERROR tab create failed: {err.get('message') or out}{hint}")
        return 1
    r = herdr("agent", "start", name, "--kind", h["kind"], "--pane", pane, "--timeout", "120000", "--", *map(fill, h["args"]))
    if "error" in r:
        print(f"ERROR start {name}: {r['error'].get('message')}\n{visible(name)}")
        herdr("tab", "close", created["tab"]["tab_id"])
        return 1
    print(f"READY {name} tab={created['tab']['tab_id']} harness={harness} model={model}")
    return 0


def dispatch(name, text):
    # Wait only until the agent is seen working (or already finished), so a later `wait` can't mistake the
    # pre-prompt idle state for completion.
    r = herdr("agent", "prompt", name, text, "--wait", "--until", "working", "--until", "done", "--until", "blocked",
              "--timeout", "60000")
    state = r.get("result", {}).get("agent", {}).get("agent_status") or r.get("error", {}).get("code", "unknown")
    if state in ("agent_prompt_stalled", "timeout", "blocked"):  # slow start, or a stale 'blocked' right after submit
        time.sleep(10)
        state = (agent(name) or {}).get("agent_status", state)
    ok = state in ("working", "done", "idle")
    print(f"SENT {name}" if ok else f"ERROR dispatch {name}: {state}\n{visible(name)}")
    return 0 if ok else 1


def wait(*args):
    names, any_, timeout = [], False, 1800.0
    it = iter(args)
    for a in it:
        if a == "--any":
            any_ = True
        elif a == "--timeout":
            timeout = float(next(it))
        else:
            names.append(a.lower())
    pending, end = set(names), time.monotonic() + timeout
    while pending and time.monotonic() < end:
        for name in sorted(pending):
            state = (agent(name) or {}).get("agent_status", "missing")
            if state in DONE or state == "missing":
                pending.discard(name)
                print(f"STATE {name} {state}")
                if state not in ("idle", "done"):
                    print(visible(name))
        if any_ and len(pending) < len(names):
            break
        if pending:
            time.sleep(5)  # local herdr calls only; costs the caller nothing
    for name in sorted(pending):
        print(f"STATE {name} {'still-working' if any_ else 'timeout'}")
    return 0


def send(name, text, timeout_s=1800):
    return dispatch(name, text) or wait(name, "--timeout", str(timeout_s))


def close(name):
    if (a := agent(name)):
        herdr("tab", "close", a["tab_id"])
    print(f"CLOSED {name}")
    return 0


def smoke(spec):
    d = tempfile.mkdtemp(prefix="summon-smoke-")
    name, start = f"smoke-{os.getpid()}", time.monotonic()
    try:
        if spawn(name, spec, d):
            return 1
        send(name, "Create a file named ok.txt containing exactly OK. Then run a shell command that prints it. "
                   "Then create .summon/reports/smoke.md containing the line: status: done. Reply DONE.", 300)
        ok = Path(d, "ok.txt").exists() and Path(d, "ok.txt").read_text().strip() == "OK"
        rep = Path(d, ".summon/reports/smoke.md").exists()
        footer = " ".join(visible(name, 3).split())[:160]
        print(f"{'PASS' if ok and rep else 'FAIL'} {spec} {int(time.monotonic() - start)}s"
              f"{'' if ok else ' (ok.txt missing/wrong)'}{'' if rep else ' (report missing)'} | {footer}")
        return 0 if ok and rep else 1
    finally:
        close(name)
        time.sleep(2)
        shutil.rmtree(d, ignore_errors=True)


if __name__ == "__main__":
    cmd, *args = sys.argv[1:] or ["help"]
    if cmd in ("dispatch", "send", "close") and args:
        args[0] = args[0].lower()
    fn = {"spawn": spawn, "dispatch": dispatch, "wait": wait, "send": send, "close": close, "smoke": smoke}.get(cmd)
    sys.exit(fn(*args) if fn else print(__doc__))
