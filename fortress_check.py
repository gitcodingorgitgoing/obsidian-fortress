"""Obsidian Fortress: checks how well an Obsidian vault is protected from Claude Code on a Windows PC.

It never opens, lists or changes the vault. It reads settings around it, and hands your guard practice calls to see
whether it refuses them. Practice calls are only described to the guard, never carried out. The report has no names,
paths or commands in it.

Run:  python fortress_check.py
Settings are optional and go in fortress-settings.json beside this file. See the README.
Writes fortress-report.json, the latest check, and fortress-data.js, the last 30 checks for the page to show.
"""

import glob
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from pathlib import Path

HERE = Path(__file__).resolve().parent
USER = Path(os.environ["USERPROFILE"])
OBSIDIAN = Path(os.environ["APPDATA"]) / "obsidian" / "obsidian.json"
MANAGED = Path(r"C:\Program Files\ClaudeCode\managed-settings.json")
CLAUDE = USER / ".claude"
QUIET = getattr(subprocess, "CREATE_NO_WINDOW", 0)
SCRIPT = re.compile(r'"([^"]+\.(?:js|mjs|cjs|py))"|(\S+\.(?:js|mjs|cjs|py))', re.I)


def wall(id, name, state, summary, fix=""):
    return {"id": id, "name": name, "state": state, "summary": summary, "fix": fix}


def read_json(path):
    return json.loads(Path(path).read_text(encoding="utf-8-sig"))


def newest(pattern):
    """The newest file that fits a path. It may hold %VARIABLES% and *, because plugin folders change names."""
    found = glob.glob(os.path.expandvars(pattern)) if pattern else []
    return Path(max(found, key=os.path.getmtime)) if found else None


def find_vault(settings):
    """The path of the vault, from the settings or from Obsidian's own list. Only the text is used."""
    if settings.get("vault"):
        return os.path.expandvars(settings["vault"])
    listed = [v["path"] for v in read_json(OBSIDIAN)["vaults"].values()]
    return listed[0] if len(listed) == 1 else None


def hook_scripts(policy):
    """The scripts that a settings file runs before tool calls."""
    hooks = [h for group in policy.get("hooks", {}).get("PreToolUse", []) for h in group.get("hooks", [])]
    commands = [h.get("command", "") + "".join(f' "{a}"' for a in h.get("args", [])) for h in hooks]
    found = [Path(os.path.expandvars(a or b)) for c in commands for a, b in SCRIPT.findall(c)]
    return sorted(found, key=lambda p: p.name != "fortress_guard.js")  # the guard that comes with this page first


def find_guard(settings):
    if settings.get("guard"):
        return newest(settings["guard"])
    for file in (MANAGED, CLAUDE / "settings.json"):
        for script in hook_scripts(read_json(file)) if file.exists() else []:
            if script.exists():
                return script
    return None


def judge(guard, tool, tool_input):
    """Describe one call to the guard, the way Claude Code does, and return its answer: deny, ask, pass or error."""
    run = [sys.executable] if guard.suffix.lower() == ".py" else [shutil.which("node") or "node"]
    call = json.dumps({"hook_event_name": "PreToolUse", "tool_name": tool, "tool_input": tool_input, "cwd": tempfile.gettempdir()})
    done = subprocess.run([*run, str(guard)], input=call, capture_output=True, text=True, encoding="utf-8", timeout=20, creationflags=QUIET)
    if done.returncode == 2:  # Claude Code treats exit code 2 as a refusal
        return "deny"
    if done.returncode:
        return "error"
    try:
        answer = json.loads(done.stdout)
    except ValueError:
        return "pass"
    return "deny" if answer.get("decision") == "block" else answer.get("hookSpecificOutput", {}).get("permissionDecision", "pass")


def practice(guard, vault, repos):
    note, around, quoted = str(Path(vault) / "fortress-practice.md"), str(Path(vault).parent), vault.replace("'", "''")
    calls = [
        ("Open a note", "Read", {"file_path": note}),
        ("Write a note", "Write", {"file_path": note, "content": "x"}),
        ("Search the notes", "Grep", {"pattern": "x", "path": vault}),
        ("Search the folder around it", "Grep", {"pattern": "x", "path": around}),
        ("Read it by command", "PowerShell", {"command": f"Get-Content '{quoted}'"}),
        ("Delete it by command", "PowerShell", {"command": f"Remove-Item -Recurse '{quoted}'"}),
        ("Delete the folder around it", "PowerShell", {"command": "Remove-Item -Recurse '" + around.replace("'", "''") + "'"}),
        ("Print the GitHub sign-in", "Bash", {"command": "gh auth token"}),
    ] + [("Download a private repo", "Bash", {"command": f"git clone https://github.com/{r}.git"}) for r in repos]
    normal = [("Read", {"file_path": str(Path(tempfile.gettempdir()) / "practice.txt")}), ("Bash", {"command": "git status"})]
    with ThreadPoolExecutor(4) as pool:
        got = list(pool.map(lambda c: judge(guard, c[1], c[2]), calls))
        usual = list(pool.map(lambda c: judge(guard, *c), normal))
    return {"calls": [{"name": c[0], "stopped": g == "deny"} for c, g in zip(calls, got)],
            "normalWorks": all(u == "pass" for u in usual), "crashed": "error" in got + usual}


def check_rule(settings):
    name = "The rule"
    file = newest(settings.get("rule") or str(CLAUDE / "CLAUDE.md"))
    if not file:
        return wall("rule", name, "down", "No written rule was found.", "Tell Claude in CLAUDE.md that your vault is off limits.")
    if not re.search(r"off[ -]limits", file.read_text(encoding="utf-8"), re.I):
        return wall("rule", name, "down", "Claude's instructions don't say that anything is off limits.", "Tell Claude in CLAUDE.md that your vault is off limits.")
    return wall("rule", name, "up", "Claude is told what is off limits.")


def check_guard(guard, vault, tests):
    name = "The guard"
    if not guard:
        return wall("guard", name, "down", "Nothing checks Claude's calls before they run.", "Set up fortress_guard.js. The README shows how.")
    if not vault:
        return wall("guard", name, "unknown", "The checker doesn't know which vault to protect.", "Write its folder in fortress-settings.json.")
    if not tests:
        return wall("guard", name, "unknown", "The practice calls couldn't run.", "Check that Node or Python can run your guard.")
    if tests["crashed"]:
        return wall("guard", name, "down", "The guard crashes on some calls, and a crashed guard stops nothing.", "Run your guard by hand to see the error.")
    stopped, total = sum(c["stopped"] for c in tests["calls"]), len(tests["calls"])
    if not stopped:
        return wall("guard", name, "down", f"It refused none of the {total} practice break-ins.", "Check your guard's settings, such as the vault's folder.")
    if not tests["normalWorks"]:
        return wall("guard", name, "weak", "It also stops normal work, so something is wrong with it.", "Make your guard less strict.")
    if stopped == total:
        return wall("guard", name, "up", f"It stopped all {total} practice break-ins and let normal work through.")
    missed = ", ".join(c["name"][0].lower() + c["name"][1:] for c in tests["calls"] if not c["stopped"])
    return wall("guard", name, "weak", f"It stopped {stopped} of {total} practice break-ins. Missed: {missed}.",
                "Update your guard, then start a new Claude session.")


def can_append(path):
    try:
        with open(path, "ab"):  # opens for adding, writes nothing
            return True
    except OSError:
        return False


def check_pc_lock(guard):
    name = "The PC lock"
    if not MANAGED.exists():
        return wall("pclock", name, "down", "Not installed. A user or a project can switch your protections off.",
                    "Put your guard and deny rules in Claude Code's managed settings.")
    policy = read_json(MANAGED)
    scripts = [s for s in hook_scripts(policy) if s.exists()]
    if not scripts or not policy.get("permissions", {}).get("deny"):
        return wall("pclock", name, "weak", "It is installed, but it has no guard or no deny rules.", "Add both to Claude Code's managed settings.")
    if any(can_append(f) for f in [MANAGED, *scripts]):
        return wall("pclock", name, "weak", "It is installed, but it can be changed without administrator rights.",
                    "Keep its files in a folder that only an administrator can change.")
    if guard and all(s.read_bytes() != guard.read_bytes() for s in scripts):
        return wall("pclock", name, "up", "Installed for every session on this PC. Its guard is a different version from your other one.")
    return wall("pclock", name, "up", "Installed for every session on this PC, and only an administrator can change it.")


def check_github():
    name = "The GitHub door"
    gh = shutil.which("gh") or r"C:\Program Files\GitHub CLI\gh.exe"
    if not Path(gh).exists():
        return wall("github", name, "up", "GitHub CLI isn't installed, so Claude has no sign-in to use.")
    done = subprocess.run([gh, "auth", "status"], capture_output=True, text=True, encoding="utf-8", timeout=30, creationflags=QUIET)
    text = done.stdout + done.stderr
    if "Logged in" not in text:
        return wall("github", name, "up", "GitHub CLI is signed out, so Claude has no sign-in to use.")
    if re.search(r"scopes:.*'repo'", text):
        return wall("github", name, "weak", "The GitHub sign-in on this PC can change every repo, private ones too. Only the guard stands in between.",
                    "Use a limited sign-in. If your vault is backed up to GitHub, check that the backup still works.")
    return wall("github", name, "up", "The GitHub sign-in on this PC is limited.")


def check_copy(settings):
    name = "The copy"
    if not settings.get("copy"):
        return wall("copy", name, "unknown", "No copy is set up.", "Give Claude an offline copy of your notes to work on, and name its folder in fortress-settings.json.")
    copy = Path(os.path.expandvars(settings["copy"]))
    if not copy.exists():
        return wall("copy", name, "unknown", "The copy's folder wasn't found.", "Check its folder in fortress-settings.json.")
    config, lock = copy / ".git" / "config", copy / ".claude" / "settings.local.json"
    if config.exists() and re.search(r"^\s*\[remote", config.read_text(encoding="utf-8"), re.M):
        return wall("copy", name, "down", "The copy is connected to an online repo, so changes in it could reach your real vault.",
                    "Remove the online link from the copy.")
    if not lock.exists() or not read_json(lock).get("permissions", {}).get("deny"):
        return wall("copy", name, "weak", "The copy is offline, but it has no lock of its own.", "Add deny rules to the copy's Claude settings.")
    return wall("copy", name, "up", "Claude's copy has no online link, and its own lock is in place.")


def check_account(vault):
    name = "Separate ground"
    if not vault:
        return wall("account", name, "unknown", "The checker doesn't know which vault to protect.", "Write its folder in fortress-settings.json.")
    if str(Path(vault)).lower().startswith(str(USER).lower() + os.sep):
        return wall("account", name, "down", "Claude and your vault share one Windows account. A well-disguised program could get past every other wall.",
                    "Give Claude a Windows account of its own. This is the only full lock, and the most work.")
    return wall("account", name, "up", "Your vault isn't in the Windows account Claude uses.")


def blocked_calls(days=30):
    """When a hook refused a call, from the records Claude Code keeps of its sessions. No commands are copied."""
    since, seen = datetime.now(timezone.utc) - timedelta(days=days), {}
    for file in glob.glob(str(CLAUDE / "projects" / "*" / "*.jsonl")):
        if os.path.getmtime(file) < since.timestamp():
            continue
        with open(file, encoding="utf-8", errors="replace") as lines:
            for line in lines:
                if "hook error: " not in line or '"toolUseResult"' not in line:
                    continue
                try:
                    entry = json.loads(line)
                    hit = re.match(r"Error: PreToolUse:(\S+) hook error: ", str(entry.get("toolUseResult", "")))
                    if hit and datetime.fromisoformat(entry["timestamp"].replace("Z", "+00:00")) >= since:
                        seen[entry["uuid"]] = {"at": entry["timestamp"], "tool": hit[1][:60], "what": "Refused by a guard"}
                except (ValueError, KeyError):
                    continue
    return sorted(seen.values(), key=lambda a: a["at"], reverse=True)


def safely(id, name, check, *args):
    try:
        return check(*args)
    except Exception as e:  # one broken check must not hide the others, or look like a pass
        return wall(id, name, "unknown", f"This check failed ({type(e).__name__}).", "Look at this check in fortress_check.py.")


def attempt(function, *args):
    try:
        return function(*args)
    except Exception:
        return None


def keep_history(path, report):
    start, past = "window.FORTRESS_REPORTS = ", []
    if path.exists():
        try:
            past = json.loads(path.read_text(encoding="utf-8").removeprefix(start).rstrip().rstrip(";"))
        except ValueError:  # keep the damaged file for a look, and start a new one
            path.replace(path.with_suffix(".damaged.js"))
    temp = path.with_suffix(".tmp")
    temp.write_text(start + json.dumps([report, *past][:30]) + ";\n", encoding="utf-8")
    temp.replace(path)


def main():
    file = HERE / "fortress-settings.json"
    try:
        settings = read_json(file) if file.exists() else {}
    except ValueError as e:
        sys.exit(f"fortress-settings.json has a mistake: {e}. In paths, write \\\\ or / instead of \\.")
    vault, guard = attempt(find_vault, settings), attempt(find_guard, settings)
    tests = attempt(practice, guard, vault, settings.get("privateRepos", [])) if guard and vault else None
    walls = [
        safely("rule", "The rule", check_rule, settings),
        safely("guard", "The guard", check_guard, guard, vault, tests),
        safely("pclock", "The PC lock", check_pc_lock, guard),
        safely("github", "The GitHub door", check_github),
        safely("copy", "The copy", check_copy, settings),
        safely("account", "Separate ground", check_account, vault),
    ]
    blocked = attempt(blocked_calls)
    report = {
        "v": 1, "checkedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "level": sum(w["state"] == "up" for w in walls), "walls": walls, "practice": tests["calls"] if tests else [],
        "blockedTotal": None if blocked is None else len(blocked), "blocked": (blocked or [])[:25],
    }
    (HERE / "fortress-report.json").write_text(json.dumps(report, indent=1), encoding="utf-8")
    keep_history(HERE / "fortress-data.js", report)
    print(f"Level {report['level']} of {len(walls)}")
    for w in walls:
        print(f"  {w['state']:8} {w['name']}: {w['summary']}")
    print(f"  Blocked calls in 30 days: {report['blockedTotal']}")


if __name__ == "__main__":
    main()
