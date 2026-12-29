<p align="center"><img src="icon.png" width="140" alt="Obsidian Fortress icon: a chipped stone fortress guarding a purple crystal"></p>

# Obsidian Fortress

[![Buy Me A Coffee](https://img.shields.io/badge/Buy_Me_A_Coffee-FFDD00?style=for-the-badge&logo=buy-me-a-coffee&logoColor=black)](https://buymeacoffee.com/spiderdum9d)

**See how well your Obsidian vault is protected from Claude Code.**

Obsidian Fortress shows each protection as a wall in a stone fortress. Your level is the number of walls standing, out of 6.

It never opens your vault. It reads the settings around it, and describes practice break-ins to your guard to see whether it refuses them. The break-ins are never carried out.

![Obsidian Fortress at level 4 of 6: a stone fortress with four walls standing, one cracked and one down, and the list of walls below it](images/fortress.png)

*Made-up results.*

## It checks protections. It doesn't add them

You need a guard of your own: a [Claude Code hook](https://code.claude.com/docs/en/hooks) that runs before each tool call (`PreToolUse`) and refuses the ones that reach for your vault. Without one, the page tells you that nothing is stopping Claude.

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

You need Windows, [Python](https://www.python.org) 3.11 or later, and [Node](https://nodejs.org) if your guard is written in JavaScript.

1. Click **Code**, then **Download ZIP**, and unzip it.
2. Double-click `Run fortress check.cmd`. Windows may warn you about a downloaded `.cmd` file. You can open it in Notepad first to see what it does.
3. Open `obsidianfortress.html`.

For a new check, run the `.cmd` file again and go back to the page. It updates by itself. The page never runs a check on its own, and warns you when the last one is more than 7 days old.

## Settings (optional)

The checker finds these by itself when it can. To set them, copy `fortress-settings.example.json`, name the copy `fortress-settings.json`, and keep only the lines you need.

| Setting | What it is | Without it |
| --- | --- | --- |
| `vault` | Your vault's folder | The vault in Obsidian's list, if there is only one |
| `guard` | Your hook's script, `.js` or `.py` | The first hook script in Claude Code's managed or user settings |
| `rule` | The file with your rule. It must contain the words "off limits" | `CLAUDE.md` in your `.claude` folder |
| `copy` | The folder of Claude's copy of your notes | That wall is "not known" |
| `privateRepos` | Private GitHub repos your guard should protect | They aren't tested |

Paths can use `%USERPROFILE%` and `*`. Write `/` or `\\` in them, not a single `\`.

## Asking Claude

Pick a question or write your own, then click **Copy for Claude**. It copies your question with the latest check, ready to paste into a Claude chat.

## Good to know

- **This is the first version.** It has been used on one PC.
- **A full level isn't a promise.** It means every check passed at that moment. The practice break-ins cover common cases, not every possible one.
- **Blocked calls** counts every call that any of your Claude Code hooks refused in the last 30 days, not only the ones about your vault.
- **The Claude GitHub App** can't be checked from your PC. You tick that box yourself, and it doesn't change your level.
- **Privacy:** the page and the checker send your results nowhere. Reports hold no file names, folder paths, commands or repo names, but they do show which protections are weak, so don't share them.

## Windows shortcut with the icon (optional)

Double-click `Make Obsidian Fortress shortcut.cmd`. It creates an **Obsidian Fortress** shortcut in the same folder, which you can move to your desktop. Nothing is installed. If you move the folder, run it again.

## Tests

`python test_fortress_check.py` tries every wall on made-up folders and guards. It needs Node.

This project is not affiliated with Obsidian or Anthropic.

## License

[MIT](LICENSE)
