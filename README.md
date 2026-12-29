<p align="center"><img src="icon.png" width="140" alt="Obsidian Fortress icon: a chipped stone fortress guarding a purple crystal"></p>

# Obsidian Fortress

[![Buy Me A Coffee](https://img.shields.io/badge/Buy_Me_A_Coffee-FFDD00?style=for-the-badge&logo=buy-me-a-coffee&logoColor=black)](https://buymeacoffee.com/spiderdum9d) [![Sponsor](https://img.shields.io/badge/Sponsor-EA4AAA?style=for-the-badge&logo=githubsponsors&logoColor=white)](https://github.com/sponsors/gitcodingorgitgoing)

**See how well your Obsidian vault is protected from Claude Code.**

Obsidian Fortress shows each protection as a wall in a stone fortress. Your level is the number of walls standing, out of 6.

It never opens your vault. It reads the settings around it, and describes practice break-ins to your guard to see whether it refuses them. The break-ins are never carried out.

![Obsidian Fortress at level 4 of 6: a stone fortress with four walls standing, one cracked and one down, and the list of walls below it](images/fortress.png)

*Made-up results.*

## What's in it

- **The page and the checker** show how protected your vault is.
- **A guard you can use**, `fortress_guard.js`. It is a [Claude Code hook](https://code.claude.com/docs/en/hooks): a small script that Claude Code runs before everything it does. It refuses what reaches for your vault, and lets normal work through. If you already have a guard, the checker can test that one instead.

## The six walls

| Wall | Standing means |
| --- | --- |
| **The rule** | Claude's instructions say what is off limits |
| **The guard** | Your hook refused every practice break-in and let normal work through |
| **The PC lock** | A hook and deny rules are in Claude Code's managed settings, where only an administrator can change them |
| **The GitHub door** | The GitHub sign-in on this PC can't change every repo |
| **The copy** | Claude has an offline copy of your notes to work on, with its own lock |
| **Separate ground** | Your vault isn't in the Windows account Claude uses |

A wall can also be **cracked** (it works in part), **down** or **not known**.

## Quick start

You need Windows, [Python](https://www.python.org) 3.11 or later, and [Node](https://nodejs.org) for the guard.

1. Click **Code**, then **Download ZIP**, and unzip it to a folder that you will keep.
2. Double-click `Run fortress check.cmd`. Windows may warn you about a downloaded `.cmd` file. You can open it in Notepad first to see what it does.
3. Open `obsidianfortress.html`.

For a new check, run the `.cmd` file again and go back to the page. It updates by itself. The page never runs a check on its own, and warns you when the last one is more than 7 days old.

## Set up the guard

Do these steps yourself, not through Claude. The examples use `C:/Tools/obsidian-fortress` as the folder. Use your own, with `/` instead of `\`.

**1. Name your vault.** In that folder, make a file called `fortress-settings.json`:

```json
{
  "vault": "C:/Users/you/Documents/My vault"
}
```

**2. Turn the guard on.** Open `C:\Users\you\.claude\settings.json`, or make it if it isn't there. If it is empty or new, paste this:

```json
{
  "permissions": {
    "deny": [
      "Read(//c/Users/you/Documents/My vault/**)",
      "Edit(//c/Users/you/Documents/My vault/**)"
    ]
  },
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "*",
        "hooks": [
          { "type": "command", "command": "node \"C:/Tools/obsidian-fortress/fortress_guard.js\"" }
        ]
      }
    ]
  }
}
```

If the file already has settings, keep them, and add these parts to the `permissions` and `hooks` you have. The `deny` lines are a second lock for Claude's own file tools. They write the drive as `//c/`.

**3. Close Claude Code and open it again.**

**4. Try it.** Run a new check. **The guard** should be standing. Then ask Claude to read one unimportant note in your vault. It should be refused.

**To turn it off,** remove what you added in step 2.

### What the guard does

| It refuses | It asks you first | It lets through |
| --- | --- | --- |
| Opening, changing, searching or deleting anything in your vault | Changing Claude Code's settings | Everything else, including notes in other folders |
| Searching or deleting a folder around it, such as all of `Documents` | Commands that are hidden, encoded, or too long to check in time | |
| Running a script that names your vault | Writing a script that names your vault | |
| Printing your GitHub sign-in, and reaching for repos in `privateRepos` | Everything, if its own settings are missing or broken | |

**What it can't stop:** a program that hides your vault's path well, and sessions where the hook isn't on. It covers one vault. Claude having its own Windows account is the only full lock. Keep a backup too.

### Lock it for the whole PC (optional)

A project or a user can change their own settings. To prevent that, copy `fortress_guard.js` and `fortress-settings.json` to `C:\Program Files\ClaudeCode`, and put the text from step 2 in a file there called `managed-settings.json`, with the guard's new path. Windows asks for administrator rights. That is **the PC lock** on the page.

## Settings

The checker finds most of these by itself. To set one, add it to `fortress-settings.json`. `fortress-settings.example.json` shows them all.

| Setting | What it is | Without it |
| --- | --- | --- |
| `vault` | Your vault's folder. The guard needs this one | The checker uses the vault in Obsidian's list, if there is only one |
| `guard` | Another guard to test, `.js` or `.py` | The hook script in Claude Code's managed or user settings |
| `rule` | The file with your rule. It must contain the words "off limits" | `CLAUDE.md` in your `.claude` folder |
| `copy` | The folder of Claude's copy of your notes | That wall is "not known" |
| `privateRepos` | Private GitHub repos your guard should protect | They aren't protected or tested |

Paths can use `%USERPROFILE%` and `*`. Write `/` or `\\` in them, not a single `\`.

## Asking Claude

Pick a question or write your own, then click **Copy for Claude**. It copies your question with the latest check, ready to paste into a Claude chat.

## Good to know

- **This is the first version.** The page has been used on one PC. The guard has passed its tests on made-up vaults, but it hasn't had long daily use yet.
- **A full level isn't a promise.** It means every check passed at that moment. The practice break-ins cover common cases, not every possible one.
- **Blocked calls** counts every call that any of your Claude Code hooks refused in the last 30 days, not only the ones about your vault.
- **The Claude GitHub App** can't be checked from your PC. You tick that box yourself, and it doesn't change your level.
- **Privacy:** the page and the checker send your results nowhere. Reports hold no file names, folder paths, commands or repo names, but they do show which protections are weak, so don't share them.

## Windows shortcut with the icon (optional)

Double-click `Make Obsidian Fortress shortcut.cmd`. It creates an **Obsidian Fortress** shortcut in the same folder, which you can move to your desktop. Nothing is installed. If you move the folder, run it again.

## Tests

`python test_fortress_check.py` tries every wall, and `node test_fortress_guard.js` tries the guard. Both use made-up folders and vaults.

This project is not affiliated with Obsidian or Anthropic.

## License

[MIT](LICENSE)
