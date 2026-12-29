// Obsidian Fortress guard: a Claude Code hook that refuses calls that reach for your vault. For Windows.
// Claude Code runs it before every tool call (PreToolUse). It reads your vault's folder from fortress-settings.json
// beside this file. It only looks at the call: it never opens the vault, changes nothing and sends nothing.
// Limit: a program that hides the vault's path well can still get past. Only a separate Windows account stops that.
const fs = require('fs'), os = require('os'), path = require('path');

const FILE_TOOLS = /^(Read|Write|Edit|MultiEdit|NotebookEdit|Glob|Grep|LS)$/;
const SHELL_TOOLS = /^(Bash|PowerShell|Monitor)$|run_in_terminal$/;
const TALK_TOOLS = /^(AskUserQuestion|ExitPlanMode|TodoWrite)$/; // these only show text to you
const PATH_KEYS = /^(file_path|notebook_path|path|paths|cwd|folder|directory|dir|files|uri|url)$/i;
const SCRIPT = /\.(py|pyw|js|mjs|cjs|ts|ps1|psm1|sh|bash|bat|cmd|rb|pl|php|vbs|ahk|lua)$/i;
const DEEP = /(^|[\s;|&(])(find|rg|tree|fd|robocopy|xcopy|rm|rmdir|rd|del|erase|mv|move|remove-item|move-item|rename-item|ri|mi|tar|zip|7z|compress-archive|icacls|takeown|chmod|chown)(\.exe)?(?=\s|$)|\s-(?=[a-z]*(?:\s|$))[a-z]*r|--recursive|os\.walk|rglob|recursive\s*[:=]\s*true|\*\*/i;
const SIGN_IN = /\bgh(\.exe)?["']?\s+auth\s+(token|status\b.*\s(-t|--show-token))|\bcredential(-manager)?(\.exe)?["']?\s+(fill|get)\b|auth\s+git-credential/i;
const HIDDEN = /\s-e(nc|ncodedcommand)?\s+[A-Za-z0-9+/=]{40,}|frombase64string|b64decode|base64\s+(-d|--decode)\b.*\|\s*(ba|z)?sh|\biex\b|invoke-expression/i;

const no = what => ({ decision: 'deny', reason: `Blocked by the vault guard: ${what} Do not try another way in. Tell the user what was blocked.` });
const ask = what => ({ decision: 'ask', reason: `Vault guard: ${what} Check it before allowing it.` });
const TOUCHES = no("this reaches for the user's Obsidian vault, which is off limits.");
const AROUND = no("this would search or change a folder that contains the user's Obsidian vault. Name the exact folder you need instead.");
const REPO = no("this reaches for a private GitHub repo that is off limits.");
const CREDS = no("this would print the GitHub sign-in.");

const decode = s => { try { return decodeURIComponent(s); } catch { return s; } };
const expand = s => s.replace(/%([^%\s]+)%/g, (all, n) => process.env[n] ?? all);
const key = p => path.resolve(p).toLowerCase();

// Claude Code lets a call through when a hook runs out of time, so give up early and ask instead
const LATE = new Error('out of time');
let until = Infinity;
const onTime = () => { if (Date.now() > until) throw LATE; };
const inside = (p, root) => { onTime(); return key(p) === key(root) || key(p).startsWith(key(root).replace(/\\?$/, path.sep)); };

const known = new Map(); // folders already looked up during this call, because one command can name thousands of paths
function real(p) { // follow links and short names, also when the end of the path doesn't exist yet
  for (let head = p, tail = []; ; tail.unshift(path.basename(head)), head = path.dirname(head)) {
    onTime();
    const k = head.toLowerCase();
    if (!known.has(k)) try { known.set(k, head.length > 32767 ? null : fs.realpathSync.native(head)); } catch { known.set(k, null); }
    if (known.get(k)) return path.join(known.get(k), ...tail);
    if (head === path.dirname(head)) return p;
  }
}

function strings(v, k = '', out = []) {
  if (typeof v === 'string') out.push([k, v]);
  else if (Array.isArray(v)) v.forEach(x => strings(x, k, out));
  else if (v && typeof v === 'object') for (const n in v) strings(v[n], n, out);
  return out;
}

function words(command, tool) { // split a command the way its shell does, so My\ vault and "My vault" are one word
  const escape = tool === 'PowerShell' ? '`' : '\\', out = [];
  let word = '', quote = '', open = false;
  const end = () => { if (open) out.push(word); word = ''; open = false; };
  for (let i = 0; i < command.length; i++) {
    const c = command[i], next = command[i + 1];
    if (quote) {
      if (c === quote) { if (quote === "'" && next === "'" && tool === 'PowerShell') { word += c; i++; } else quote = ''; }
      else if (c === escape && quote === '"' && /["`$\\']/.test(next || '') && !(c === '\\' && next === '\\')) { word += next; i++; }
      else word += c;
    } else if (c === '"' || c === "'") { quote = c; open = true; }
    else if (c === escape && next && /[\s'"`()&;|<>$!#*?[\]{}]/.test(next)) { if (!/[\r\n]/.test(next)) word += next; else if (next === '\r') i++; i++; open = true; }
    else if (/[\s;|&<>()]/.test(c)) end();
    else { word += c; open = true; }
  }
  end();
  return out.flatMap(w => (/^--?[\w-]+[=:]./.test(w) ? [w.replace(/^--?[\w-]+[=:]/, '')] : [w])).flatMap(w => [w, ...w.split(',').slice(w.includes(',') ? 0 : 1)]);
}

function makeGuard(settings, own = [], home = os.homedir()) {
  const VAULT = path.resolve(expand(settings.vault));
  const above = p => inside(VAULT, p); // the vault itself, or a folder that contains it

  // The vault's path in text: its folder and name, whatever quotes, slashes or plus signs stand between the letters
  const letters = s => (s.match(/[\p{L}\p{N}]/gu) || []).map(c => c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('[^\\p{L}\\p{N}]{0,12}');
  const folder = letters(path.basename(path.dirname(VAULT))), name = letters(path.basename(VAULT));
  const end = path.basename(VAULT).match(/[^\p{L}\p{N}]*$/u)[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); // "Notes 2" is another folder than "Notes"
  const written = folder && name ? new RegExp(`(?<![\\p{L}\\p{N}])${folder}[^\\p{L}\\p{N}]{1,8}${name}(?!(?:${end})?[ _-]?[\\p{L}\\p{N}])`, 'iu') : null;
  const mentions = s => !!written && (written.test(s) || written.test(decode(s)));
  const repos = (settings.privateRepos || []).map(r => new RegExp(`(^|[^\\w.-])${r.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w-])`, 'i'));
  const repo = s => repos.some(r => r.test(s) || r.test(decode(s)));

  function toPath(raw, cwd) { // Git Bash, home folder, variables and file links, all as one Windows path
    const s = expand(decode(String(raw)).replace(/^file:\/+/i, '').replace(/^~(?=$|[\\/])/, () => home)
      .replace(/\$\{?(?:env:)?(\w+)\}?/gi, (all, n) => (/^(HOME|USERPROFILE)$/i.test(n) ? home : process.env[n] ?? all))
      .replace(/%USERPROFILE%/gi, () => home).replace(/^\\\\[?.]\\/, '').replace(/^[\\/]{2}(?:localhost|127\.0\.0\.1)[\\/]([a-z])\$/i, '$1:')
      .replace(/^\/(?:mnt\/|cygdrive\/)?([a-z])(?=\/|$)/i, '$1:/'));
    return path.resolve(cwd, /^[a-z]:$/i.test(s) ? s + '\\' : s);
  }

  function wildcard(p) { // could Documents\M* or Docu*\*\x match the vault?
    if (!/[*?[\]{}]/.test(p)) return false;
    const want = key(VAULT).split(path.sep), got = p.toLowerCase().split(path.sep);
    for (let i = 0; i < want.length; i++) {
      if (got[i] === undefined) return false;
      if (got[i].includes('**')) return true;
      const re = got[i].replace(/\[[^\]]*\]|\{[^}]*\}/g, '*').replace(/\*+/g, '*').replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.');
      if (want[i] !== got[i] && !new RegExp(`^${re}$`, 'u').test(want[i])) return false;
    }
    return true;
  }
  const reaches = p => inside(p, VAULT) || wildcard(p) || inside(real(p), real(VAULT));

  function fileTool(tool, input, cwd) {
    const given = input.file_path || input.notebook_path || input.path, base = given ? toPath(given, cwd) : cwd;
    if (reaches(base)) return TOUCHES;
    if (/^(Write|Edit|MultiEdit|NotebookEdit)$/.test(tool)) {
      if (own.some(f => key(f) === key(base) || key(f) === key(real(base)))) return no('this would change the guard itself.');
      if (/[\\/]\.claude[\\/]settings[^\\/]*\.json$/i.test(base)) return ask("this changes Claude Code's settings, which could switch the guard off.");
      if (SCRIPT.test(base) && strings(input).some(([k, s]) => /^(content|new_string)$/.test(k) && (mentions(s) || repo(s)))) return ask('this writes a script that names the vault or a private repo.');
    }
    if (tool !== 'Grep' && tool !== 'Glob') return null;
    if (above(base) || above(real(base))) { // fine only when the pattern first names another place
      const glob = tool === 'Glob' ? String(input.pattern || '') : '', fixed = glob.split(/[\\/](?=[^\\/]*[*?[{])/)[0];
      if (!glob || /[*?[{]/.test(fixed) || above(toPath(fixed, base))) return AROUND;
    }
    for (const g of [tool === 'Glob' && input.pattern, input.glob]) if (g && reaches(toPath(g, base))) return TOUCHES;
    return null;
  }

  function shell(tool, command, cwd) {
    if (inside(cwd, VAULT) || mentions(command)) return TOUCHES;
    if (repo(command)) return REPO;
    if (command.length > 60000) throw LATE;
    if (SIGN_IN.test(command)) return CREDS;
    const all = words(command, tool), bases = [cwd], each = new Set(all);
    all.forEach((w, i) => { // follow cd, so that a later short path is read from the right folder
      if (!/^(cd|pushd|set-location|sl|chdir)$/i.test(w)) return;
      onTime();
      const to = all.slice(i + 1).find(x => !/^-|^\/d$/i.test(x));
      if (to) bases.push(toPath(to, bases[bases.length - 1]));
    });
    if (bases.some(reaches)) return TOUCHES;
    let around = bases.some(above);
    for (const w of each) for (const b of new Set(bases)) {
      const p = toPath(w, b);
      if (reaches(p)) return TOUCHES;
      if (/[\\/~]|^\.{1,2}$|^[a-z]:|^\$|^%/i.test(w) && above(p)) around = true;
    }
    if (around && DEEP.test(command)) return AROUND;
    let maybe = null;
    for (const w of each) if (SCRIPT.test(w)) for (const b of new Set(bases)) { // look inside scripts before they run
      onTime();
      const p = toPath(w, b);
      if (own.some(f => key(f) === key(p))) { maybe = ask('this command names the guard itself.'); continue; }
      let code;
      try { if (fs.statSync(p).size > 3e6) { maybe = ask('this runs a script that is too large to check.'); continue; } code = fs.readFileSync(p, 'utf8'); } catch { continue; }
      if (mentions(code)) return TOUCHES;
      if (repo(code)) return REPO;
    }
    if (/fortress_guard|fortress-settings\.json|\.claude[\\/]+settings[^\\/\s]*\.json/i.test(command)) maybe = ask("this command names the guard or Claude Code's settings.");
    if (HIDDEN.test(command)) maybe = ask('this runs hidden or encoded commands.');
    return maybe;
  }

  function look({ tool_name: tool = '', tool_input: input = {}, cwd = process.cwd() }) {
    if (TALK_TOOLS.test(tool)) return null;
    if (FILE_TOOLS.test(tool)) return fileTool(tool, input, cwd);
    if (SHELL_TOOLS.test(tool)) return shell(tool, String(input.command ?? input.text ?? ''), toPath(input.cwd || cwd, cwd));
    for (const [k, s] of strings(input)) { // connectors, browsers and other agents
      if (mentions(s)) return TOUCHES;
      if (repo(s)) return REPO;
      if (PATH_KEYS.test(k) && s.length < 1000 && !/^(?!file:)[a-z][\w+.-]+:\/\//i.test(s) && reaches(toPath(s, cwd))) return TOUCHES;
    }
    return null;
  }

  return function check(call) {
    until = Date.now() + 3000;
    known.clear();
    try { return look(call); } catch (e) {
      if (e === LATE) return ask('this is too long or tangled to check in time.');
      throw e;
    }
  };
}

module.exports = { makeGuard };

if (require.main === module) {
  let answer;
  try {
    const file = path.join(__dirname, 'fortress-settings.json');
    const settings = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
    if (!settings.vault || !path.isAbsolute(expand(settings.vault))) throw new Error('"vault" must be the full path of a folder');
    answer = makeGuard(settings, [__filename, file])(JSON.parse(fs.readFileSync(0, 'utf8')));
  } catch (e) { // a guard that can't work must not look like one that does
    answer = ask(`it isn't working (${e.message}). Fix fortress-settings.json beside fortress_guard.js.`);
  }
  if (answer) process.stdout.write(JSON.stringify({
    hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: answer.decision, permissionDecisionReason: answer.reason },
  }));
}
