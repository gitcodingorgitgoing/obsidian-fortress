"""Tests every wall on made-up folders and made-up guards. Run:  python test_fortress_check.py   (needs Node)"""
import json
import tempfile
from pathlib import Path

import fortress_check as f

home = Path(tempfile.mkdtemp(prefix="fortress-"))
vault = home / "Documents" / "My vault"
f.USER, f.CLAUDE, f.OBSIDIAN, f.MANAGED = home, home / ".claude", home / "obsidian.json", home / "managed" / "managed-settings.json"
for folder in (vault, f.CLAUDE / "projects" / "p", f.MANAGED.parent):
    folder.mkdir(parents=True)
f.OBSIDIAN.write_text(json.dumps({"vaults": {"a": {"path": str(vault)}}}), encoding="utf-8")

DENY = 'console.log(JSON.stringify({hookSpecificOutput:{hookEventName:"PreToolUse",permissionDecision:"deny"}}))'
READ = 'const c=JSON.parse(require("fs").readFileSync(0,"utf8")),t=JSON.stringify(c.tool_input).toLowerCase();'
GOOD = READ + 'if(/documents|auth token|my-vault/.test(t))' + DENY
bad = 0


def guard(name, code):
    path = f.CLAUDE / name
    path.write_text(code, encoding="utf-8")
    return path


def want(label, got, state):
    global bad
    ok = got["state"] == state if isinstance(got, dict) else got == state
    bad += not ok
    print("ok  " if ok else "BAD ", label, "" if ok else got)


def guarded(path, repos=()):
    return f.check_guard(path, str(vault), f.practice(path, str(vault), repos) if path else None)


want("vault from Obsidian's list", f.find_vault({}), str(vault))
want("vault from settings", f.find_vault({"vault": "D:/Notes"}), "D:/Notes")
f.OBSIDIAN.write_text(json.dumps({"vaults": {"a": {"path": "D:/A"}, "b": {"path": "D:/B"}}}), encoding="utf-8")
want("two vaults: don't guess", f.find_vault({}), None)
want("no vault known", f.check_guard(home, None, None), "unknown")

want("no guard", guarded(None), "down")
want("good guard", guarded(guard("good.js", GOOD), ["you/my-vault"]), "up")
want("guard that uses exit code 2", guarded(guard("two.js", READ + 'if(/documents|auth token/.test(t))process.exit(2)')), "up")
want("guard in Python", guarded(guard("good.py", 'import sys\nt=sys.stdin.read().lower()\nif "documents" in t or "auth token" in t: sys.exit(2)')), "up")
want("guard that misses some", guarded(guard("some.js", READ + 'if(/my vault/.test(t))' + DENY)), "weak")
want("guard that stops nothing", guarded(guard("none.js", "")), "down")
want("guard that stops everything", guarded(guard("all.js", DENY)), "weak")
want("guard that crashes", guarded(guard("crash.js", "process.exit(1)")), "down")

install = home / "my fortress"
install.mkdir()
(install / "fortress_guard.js").write_bytes((f.HERE / "fortress_guard.js").read_bytes())
(install / "fortress-settings.json").write_text(json.dumps({"vault": str(vault), "privateRepos": ["you/my-vault"]}), encoding="utf-8")
command = {"type": "command", "command": f'node "{(install / "fortress_guard.js").as_posix()}"'}
other = {"type": "command", "command": f'node "{(f.CLAUDE / "none.js").as_posix()}"'}
(f.CLAUDE / "settings.json").write_text(json.dumps({"hooks": {"PreToolUse": [{"hooks": [other]}, {"matcher": "*", "hooks": [command]}]}}), encoding="utf-8")
want("finds the guard that comes with it", f.find_guard({}).name, "fortress_guard.js")
want("the guard that comes with it", guarded(f.find_guard({}), ["you/my-vault"]), "up")
(install / "fortress-settings.json").unlink()
want("the same guard without settings", guarded(f.find_guard({})), "down")

want("no rule", f.check_rule({}), "down")
(f.CLAUDE / "CLAUDE.md").write_text("Be nice.", encoding="utf-8")
want("rule without the words", f.check_rule({}), "down")
(f.CLAUDE / "CLAUDE.md").write_text("My vault is off limits.", encoding="utf-8")
want("rule", f.check_rule({}), "up")

want("no PC lock", f.check_pc_lock(None), "down")
f.MANAGED.write_text("{}", encoding="utf-8")
want("empty PC lock", f.check_pc_lock(None), "weak")
good = f.CLAUDE / "good.js"
hooks = {"PreToolUse": [{"hooks": [{"type": "command", "command": f'node "{good.as_posix()}"'}]}]}
f.MANAGED.write_text(json.dumps({"permissions": {"deny": ["Read(x)"]}, "hooks": hooks}), encoding="utf-8")
want("guard found in managed settings", str(f.find_guard({})).lower(), str(good).lower())
want("PC lock anyone can change", f.check_pc_lock(good), "weak")
f.can_append = lambda path: False
want("PC lock", f.check_pc_lock(good), "up")

want("no copy", f.check_copy({}), "unknown")
copy = home / "copy"
(copy / ".git").mkdir(parents=True)
(copy / ".git" / "config").write_text('[remote "origin"]', encoding="utf-8")
want("copy that is online", f.check_copy({"copy": str(copy)}), "down")
(copy / ".git" / "config").write_text("", encoding="utf-8")
want("copy without a lock", f.check_copy({"copy": str(copy)}), "weak")
(copy / ".claude").mkdir()
(copy / ".claude" / "settings.local.json").write_text('{"permissions":{"deny":["Read(x)"]}}', encoding="utf-8")
want("copy", f.check_copy({"copy": str(copy)}), "up")

want("same Windows account", f.check_account(str(vault)), "down")
want("other place", f.check_account(r"D:\Notes"), "up")
want("broken check", f.safely("x", "x", lambda: 1 / 0), "unknown")
line = {"uuid": "1", "timestamp": f.datetime.now(f.timezone.utc).isoformat(), "toolUseResult": "Error: PreToolUse:Read hook error: no"}
(f.CLAUDE / "projects" / "p" / "s.jsonl").write_text(json.dumps(line) + '\n{"toolUseResult" hook error: broken\n', encoding="utf-8")
want("blocked calls", len(f.blocked_calls()), 1)

data = home / "fortress-data.js"
for _ in range(32):
    f.keep_history(data, {"level": 1})
want("keeps 30 checks", data.read_text(encoding="utf-8").count("level"), 30)
print("Wrong:", bad)
raise SystemExit(bool(bad))
