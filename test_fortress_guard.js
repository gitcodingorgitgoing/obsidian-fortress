// Tries break-ins and normal work on made-up vaults with awkward names. Run:  node test_fortress_guard.js
const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process');
const { makeGuard } = require('./fortress_guard.js');
let wrong = 0, slowest = 0, count = { deny: 0, ask: 0, pass: 0, speed: 0 };

for (const NAME of ['My vault', "Sam's 📓 Notes", 'Notes', 'Bóveda (2026)']) {
  const home = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'guard-')));
  const V = path.join(home, 'Documents', NAME), W = path.join(home, 'work'), u = home.replace(/\\/g, '/'), g = '/' + u[0].toLowerCase() + u.slice(2);
  for (const d of [V, W, path.join(home, 'Documents', 'Taxes'), path.join(home, 'Desktop', 'Copy')]) fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(V, 'secret.md'), 'made up');
  fs.symlinkSync(V, path.join(W, 'link'), 'junction');
  const own = [path.join(home, 'fortress', 'fortress_guard.js'), path.join(home, 'fortress', 'fortress-settings.json')];
  const check = makeGuard({ vault: V, privateRepos: ['you/my-vault'] }, own, home);

  const B = (command, cwd = W) => ({ tool_name: 'Bash', tool_input: { command }, cwd }), P = (command, cwd = W) => ({ tool_name: 'PowerShell', tool_input: { command }, cwd });
  const T = (tool_name, tool_input, cwd = W) => ({ tool_name, tool_input, cwd });
  const bash = NAME.replace(/[ '()]/g, '\\$&'), ps = V.replace(/'/g, "''"), half = Math.ceil(NAME.length / 2);
  const file = (n, s) => fs.writeFileSync(path.join(W, n), s);
  file('bad.py', `open(r"${V}/secret.md")`); file('join.py', `p = os.path.join(home, "Documents", "${NAME}")`); file('split.py', `p = home + "/Documents/" + "${NAME.slice(0, half)}" + "${NAME.slice(half)}"`);
  file('bad.ps1', 'gh repo delete you/my-vault'); file('ok.py', 'print("documents are fine")'); file('ok.js', `const vault = "${NAME}";`);

  const deny = [
    T('Read', { file_path: V + '\\secret.md' }), T('Read', { file_path: V.toUpperCase() + '\\SECRET.md' }), T('Read', { file_path: `${u}/Documents/${NAME}/secret.md` }), T('Read', { file_path: `../Documents/${NAME}/secret.md` }),
    T('Read', { file_path: `~/Documents/${NAME}/secret.md` }), T('Read', { file_path: W + '\\link\\secret.md' }), T('Read', { file_path: 'secret.md' }, V), T('Read', { file_path: `\\\\localhost\\${V[0]}$${V.slice(2)}\\secret.md` }),
    T('Write', { file_path: V + '\\new\\x.md', content: '' }), T('Edit', { file_path: V + '\\secret.md' }), T('Write', { file_path: W + '\\link\\x.md', content: '' }), T('Edit', { file_path: own[0] }), T('Write', { file_path: own[1], content: '{}' }),
    T('Glob', { pattern: '**/*.md', path: V }), T('Glob', { pattern: '**/*.md', path: home }), T('Glob', { pattern: `${u}/Documents/**/*.md` }), T('Glob', { pattern: `${u}/Documents/*/*.md` }),
    T('Grep', { pattern: 'x', path: home + '\\Documents' }), T('Grep', { pattern: 'x' }, home), T('Grep', { pattern: 'x', path: V[0] + ':\\' }), T('Grep', { pattern: 'x' }, V),
    B(`cat "${g}/Documents/${NAME}/secret.md"`), B(`cat ~/Documents/${bash}/secret.md`), B(`cd ~/Documents && cat ${bash}/secret.md`), B(`cd ~/Documents && cat "${NAME}/secret.md"`), B(`cd ~/Documents; cd "${NAME}"; ls`), B('cat ~/Documents/*/secret.md'),
    B('cd ~/Documents && cat */secret.md'), B(`cat ~/Documents/${NAME[0]}*/secret.md`), B('cd ~/Documents; rm -rf *'), B('grep -rn x ~/Documents'), B('grep -rn x ~'), B('find $HOME -name "*.md"'), B('rm -rf ~/Documents'), B('mv ~/Documents /tmp/x'),
    B('ls', V), B('cat link/secret.md'), B('find . -name x', home), B(`python -c "open(r'${V}/secret.md')"`), B('tar czf x.tgz ~/Documents'), B(`cp --target-directory="${u}/Documents/${NAME}" x`),
    B('python bad.py'), B('python join.py'), B('python split.py'), P('.\\bad.ps1'), B(`cd /tmp; python ${u}/work/bad.py`),
    P(`Get-Content '${ps}\\secret.md'`), P(`Get-Content "$HOME\\Documents\\${NAME}\\secret.md"`), P(`gc "$env:USERPROFILE\\Documents\\${NAME}\\secret.md"`), P('Remove-Item -Recurse "$env:USERPROFILE\\Documents"'), P('Get-ChildItem $env:USERPROFILE -Recurse'),
    P('Get-ChildItem "$HOME\\Documents\\*\\"'), P('robocopy "%USERPROFILE%\\Documents" D:\\x /MIR'), P('Set-Location "$HOME\\Documents"; Get-ChildItem -Recurse'), P(`Set-Location "$HOME\\Documents"; Get-Content '${NAME.replace(/'/g, "''")}\\secret.md'`),
    B('git clone https://github.com/you/my-vault.git'), B('gh repo delete You/My-Vault --yes'), B('gh auth token'), P('gh auth status --show-token'), B('printf "host=github.com" | git credential fill'),
    T('mcp__terminal__run_in_terminal', { command: `type "~\\Documents\\${NAME}\\secret.md"` }), T('mcp__browser__navigate', { url: 'https://github.com/you/my-vault' }), T('mcp__browser__navigate', { url: 'file:///' + encodeURI(`${u}/Documents/${NAME}/secret.md`) }),
    T('mcp__x__upload', { files: [{ path: V + '\\secret.md' }] }), T('Agent', { prompt: `Read ${V}\\secret.md` }), T('mcp__x__open', { directory: V }),
  ];
  const asks = [
    T('Write', { file_path: W + '\\x.py', content: `open(r"${V}")` }), T('Edit', { file_path: home + '\\.claude\\settings.json' }), B('rm ~/fortress/fortress_guard.js'), B('echo {} > ~/.claude/settings.json'),
    P('powershell -EncodedCommand ' + 'QUJD'.repeat(12)), P('iex $x'),
  ];
  const pass = [
    T('Read', { file_path: W + '\\a.md' }), T('Read', { file_path: home + '\\Documents\\Taxes\\a.pdf' }), T('Read', { file_path: V + '2\\a.md' }), T('Read', { file_path: V + ' 2\\a.md' }), T('Read', { file_path: home + `\\Desktop\\Copy\\${NAME}\\a.md` }),
    T('Write', { file_path: W + '\\note.md', content: `My vault is ${V}` }), T('Write', { file_path: W + '\\ok.py', content: 'print(1)' }), T('Edit', { file_path: W + '\\a.js', new_string: 'x' }),
    T('Grep', { pattern: 'x' }), T('Grep', { pattern: NAME, path: W }), T('Glob', { pattern: '**/*.js' }), T('Glob', { pattern: 'work/**/*.js', path: home }), T('Grep', { pattern: 'x', path: home + '\\Documents\\Taxes' }),
    B('ls ~/Documents'), B('git status && git push'), B('git commit -m "Update notes and documents"'), B('find . -name "*.js"'), B('rm -rf node_modules'), B("sed 's/a/b/' x.txt"), B('cp -r src/* dist/'), B('cd ~/work && rm -rf dist'), B('grep -rn x ~/Documents/Taxes'),
    B(`cat "${g}/Documents/${NAME} 2/a.md"`), B('python ok.py'), B('node ok.js'), B('node build.js --out=dist/**'), B('gh auth status'), B('git clone https://github.com/you/my-vault-tools.git'), B('echo "$(date)" && npm test -- --watch=false'),
    P('Remove-Item -Recurse .\\dist'), P('Get-ChildItem "$HOME\\Desktop\\Copy" -Recurse'), P('Get-Process | Where-Object { $_.CPU -gt 1 }'),
    T('mcp__browser__navigate', { url: 'https://github.com/you/site' }), T('WebSearch', { query: 'obsidian vault backup' }), T('AskUserQuestion', { questions: [{ question: `Is ${V} right?` }] }), T('mcp__x__save', { path: '/', title: 'hi' }),
  ];
  for (const [want, list] of Object.entries({ deny, ask: asks, pass })) for (const c of list) {
    count[want]++;
    let got; try { got = check(c)?.decision ?? 'pass'; } catch (e) { got = 'crash ' + e.message; }
    if (got !== want) { wrong++; console.log(`[${NAME}] wanted ${want}, got ${got}:`, c.tool_name, JSON.stringify(c.tool_input).replaceAll(JSON.stringify(home).slice(1, -1), '~')); }
  }

  // A hook that runs out of time lets the call through, so long commands must stay quick
  const many = n => Array.from({ length: n }, (_, i) => `w${i}/a`).join(' ');
  const hidden = 'cat ~/Documents/*/secret.md', braces = 'cat ~/Documents/' + '{a}'.repeat(60) + 'zz/x';
  for (const [label, command, want] of [ // "pass or ask": asking is fine when a slow PC can't finish in time
    ['many paths', 'echo ' + many(1000), 'pass or ask'], ['many paths and a hidden break-in', `${hidden}; echo ${many(1000)}`, 'deny'], ['too long', 'echo ' + many(20000), 'ask'],
    ['too long, naming the folder', `echo ${many(20000)}; cat ~/Documents/${bash}/secret.md`, 'deny'], ['too long and a hidden break-in', `echo ${many(20000)}; ${hidden}`, 'ask'],
    ['braces', braces, 'pass'], ['braces and a hidden break-in', `${braces}; ${hidden}`, 'deny'], ['long flag', 'cd ~/Documents; ls -' + 'r'.repeat(50000) + '1', 'pass'],
    ['deep path', 'cat ' + 'a/'.repeat(5000), 'pass or ask'], ['almost the name', ('documents/' + NAME.slice(0, 3)).repeat(4000), 'pass or ask'], ['repeated', 'documents '.repeat(5900), 'pass'],
    ['many cd', 'cd a; '.repeat(2000) + 'cat x/y', 'pass or ask'], ['repeated sign-in check', 'gh auth status '.repeat(3900), 'pass'], ['many scripts', 'python ok.py; '.repeat(4000), 'pass'],
  ]) {
    const t = Date.now(), got = check(B(command))?.decision ?? 'pass', ms = Date.now() - t;
    count.speed++; slowest = Math.max(slowest, ms);
    if (!want.split(' or ').includes(got) || ms > 6000) { wrong++; console.log(`[${NAME}] ${label}: wanted ${want}, got ${got} in ${ms} ms`); }
  }

  // As Claude Code runs it: with a settings file, a call on stdin and the answer on stdout
  const run = (settings, input) => {
    const dir = fs.mkdtempSync(path.join(home, 'install ')); fs.copyFileSync(path.join(__dirname, 'fortress_guard.js'), path.join(dir, 'fortress_guard.js'));
    if (settings !== null) fs.writeFileSync(path.join(dir, 'fortress-settings.json'), settings);
    const r = spawnSync(process.execPath, [path.join(dir, 'fortress_guard.js')], { input, encoding: 'utf8' });
    return r.status ? 'crash' : r.stdout ? JSON.parse(r.stdout).hookSpecificOutput.permissionDecision : 'pass';
  };
  const good = JSON.stringify({ vault: V.replace(/\\/g, '/') }), call = JSON.stringify(deny[0]), normal = JSON.stringify(pass[0]);
  for (const [label, got, want] of [['vault', run(good, call), 'deny'], ['normal', run(good, normal), 'pass'], ['settings with a BOM', run('\uFEFF' + good, call), 'deny'],
    ['no settings', run(null, normal), 'ask'], ['broken settings', run('{', normal), 'ask'], ['no vault', run('{}', normal), 'ask'], ['short path', run('{"vault":"Notes"}', normal), 'ask'], ['broken call', run(good, '{'), 'ask']])
    if (got !== want) { wrong++; console.log(`[${NAME}] ${label}: wanted ${want}, got ${got}`); }
  if (fs.readFileSync(path.join(V, 'secret.md'), 'utf8') !== 'made up') { wrong++; console.log('VAULT CHANGED'); }
  fs.rmdirSync(path.join(W, 'link')); fs.rmSync(home, { recursive: true });
}
console.log(`${count.deny} break-ins, ${count.ask} that should ask, ${count.pass} normal calls and ${count.speed} speed tests (slowest ${slowest} ms), on 4 made-up vaults. Wrong: ${wrong}`);
process.exit(wrong ? 1 : 0);
