"""Drive summoned agents in herdr panes, using roster.toml. Run with: python -I agent.py <cmd> ...

  spawn <Name> <spec> <project_dir>   spec = tier (free|light|normal|heavy|max) or harness:model
  send  <Name> <text> [timeout_s]     submit a prompt, wait for idle/done/blocked, print final state
  close <Name>                        close the agent's pane

Output is one short line per command (plus a few pane lines when blocked/failed), to keep the caller's context small.
"""
import json, os, subprocess, sys, time, tomllib
from pathlib import Path

ROSTER = tomllib.loads((Path(__file__).resolve().parent.parent / "roster.toml").read_text(encoding="utf-8"))


def herdr(*args):
    p = subprocess.run(["herdr", *args], capture_output=True, text=True, encoding="utf-8", errors="replace")
    out = (p.stdout or p.stderr).split("Are you an AI?")[0].strip()
    try:
        return json.loads(out)
    except json.JSONDecodeError:
        return {"text": out}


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


def anchor_pane():
    if os.environ.get("SUMMON_ANCHOR"):
        return os.environ["SUMMON_ANCHOR"]
    panes = herdr("pane", "list").get("result", {}).get("panes", [])
    if not panes:
        sys.exit("ERROR no herdr panes found: is herdr running?")
    return next((p for p in panes if p.get("focused")), panes[0])["pane_id"]


def spawn(label, spec, project):
    name = label.lower()  # herdr agent ids must be lowercase; the pane label keeps the summon's display name
    existing = herdr("agent", "get", name).get("result", {}).get("agent")
    if existing:
        print(f"READY {name} pane={existing['pane_id']} (reused)")
        return
    harness, model = resolve(spec)
    h = ROSTER["harness"][harness]
    win = subprocess.run(["cygpath", "-w", project], capture_output=True, text=True).stdout.strip() or project
    fill = lambda s: s.replace("{model}", model).replace("{project_json}", json.dumps(win)[1:-1])
    # shortcut: every summon splits the anchor pane to the right, so >3 summons get narrow; add a dedicated tab if that bites.
    split = ["pane", "split", anchor_pane(), "--direction", "right", "--cwd", win]
    for e in h.get("env", []):
        split += ["--env", fill(e)]
    pane = herdr(*split).get("result", {}).get("pane", {}).get("pane_id")
    if not pane:
        sys.exit("ERROR pane split failed")
    r = herdr("agent", "start", name, "--kind", h["kind"], "--pane", pane, "--timeout", "120000", "--", *map(fill, h["args"]))
    if "error" in r:
        print(f"ERROR start {name}: {r['error'].get('message')}\n{visible(name)}")
        herdr("pane", "close", pane)
        sys.exit(1)
    herdr("pane", "rename", pane, f"{label} · {model}")
    print(f"READY {name} pane={pane} harness={harness} model={model}")


def send(name, text, timeout_s=1800):
    r = herdr("agent", "prompt", name, text, "--wait", "--until", "idle", "--until", "done", "--until", "blocked",
              "--timeout", str(int(timeout_s) * 1000))
    state = r.get("result", {}).get("agent", {}).get("agent_status") or r.get("error", {}).get("code", "unknown")
    # herdr can report a stale 'blocked' right after submit, or 'stalled' when the agent was slow to start
    # (seen on opencode's first run after an upgrade); re-check before treating either as a failure.
    if state in ("blocked", "agent_prompt_stalled"):
        time.sleep(10)
        state = herdr("agent", "get", name).get("result", {}).get("agent", {}).get("agent_status", state)
        if state == "working":
            w = herdr("agent", "wait", name, "--until", "idle", "--until", "done", "--until", "blocked",
                      "--timeout", str(int(timeout_s) * 1000))
            state = w.get("result", {}).get("agent", {}).get("agent_status") or w.get("error", {}).get("code", state)
    print(f"STATE {name} {state}")
    if state not in ("idle", "done"):
        print(visible(name))


def close(name):
    a = herdr("agent", "get", name).get("result", {}).get("agent")
    if a:
        herdr("pane", "close", a["pane_id"])
    print(f"CLOSED {name}")


if __name__ == "__main__":
    cmd, *args = sys.argv[1:] or ["help"]
    if cmd in ("send", "close") and args:
        args[0] = args[0].lower()
    {"spawn": spawn, "send": send, "close": close}.get(cmd, lambda *a: print(__doc__))(*args)
