# Zerdr

**A threads layout for [Herdr](https://herdr.dev).** Every tab is a thread, and the sidebar shows every thread on every machine as the same small card, so you can see at a glance what is working, what needs you and what is done.

![Zerdr: an agent stops to ask a question, the header turns amber, "1 needs you" jumps to its thread, and the answer sends it back to work](demo.webp)

## What you get

- **One card per thread, everywhere.** Each card has three lines: the project, then its git branch after a branch icon (and the folder, when the thread runs in a subfolder); the title; the machine and the agent's logo. The top-right corner says what matters now: how long a thread has been waiting for you, "Done", how long the agent has been working, or when the thread was last active. Threads that need you come first, the rest are grouped under their machine, and working threads sit in their own Working list at the bottom. Long lists scroll separately, so neither pushes the other out.
- **One marker per state.** Teal spinner = working, amber dot = needs you, green check = done. A thread you haven't opened yet gets a small blue dot, not a bolder title, so nothing shifts when you read it.
- **Tiles you can tell apart.** A project gets a dark tile with its initial, in a colour fixed by its name, so it looks the same in every list. A machine gets a tile in its own colour (see [Name your machines](#name-your-machines)).
- **A header that reports in.** The gradient at the top drifts while anything works, holds still when nothing does and turns amber when something needs you. The footer's "1 needs you →" takes you straight to that thread.
- **A quiet work area.** The terminal sits alone in a rounded card under a `machine / project / thread` breadcrumb with a branch chip. Files, Changes, Split, Archive and Commands sit at the top right.
- **New thread in two keystrokes.** `Ctrl+Shift+T` lets you pick an agent and a project on any machine. In a git project, each new thread gets its own worktree, so threads never edit the same files, on a branch named after the thread's title; `Alt+W` turns that off. New project opens a space from a name or a folder.
- **Everything lines up.** Card text starts at one edge, and every marker, logo and count shares one right-hand column. Machine headers stay quiet until you hover them, and they fold. The sidebar collapses to a rail of status markers.

## Install

Ask your Herdr agent to add `herdr.dev/layouts/rezonnnnn/zerdr`.

By hand:

1. Copy `layouts/Zerdr.json` and `layouts/Zerdr.png` into `~/.config/herdr-app/layouts/`, and every `mods/zerdr-*` folder into `~/.config/herdr-app/mods/` (`$HERDR_APP_HOME` instead of `~/.config/herdr-app` if you set it).
2. Merge the `layout:Zerdr` section of `keys.json` into your `keys.json`.
3. Run `herdr-app do layout.switch '{"name":"Zerdr"}'`, or pick Zerdr in Settings. `Ctrl+Shift+L` cycles back to your other layouts.

## Name your machines

Without any setup, this machine shows as "This computer" and each remote shows its `hc` label. To give every machine one name and colour in every window, add `~/.claude/setup/machines.json` on each machine, keyed by hostname as `hostname` prints it, without any domain part (case doesn't matter):

```json
{
  "my-laptop": { "name": "Laptop", "color": "#0F4C5C" },
  "build-01": { "name": "Build server", "color": "#4B5320" }
}
```

Pick a dark colour for each machine. A bare string (`"my-laptop": "Laptop"`) sets only the name. Zerdr re-reads the file every 5 minutes. Only the display changes: `hc` commands keep using the machine ids.

## Keys (in this layout)

| Key | Does |
|---|---|
| `Ctrl+Shift+T` | New thread: pick an agent and a project (`Alt+W` = own git worktree on / off) |
| `Ctrl+Shift+B` | Collapse / expand the sidebar |
| `Ctrl+Tab` / `Ctrl+Shift+Tab` (`Alt+]` / `Alt+[`) | Next / previous thread |
| `F2` | Rename thread (Herdr's own key) |

## What it runs

No mod makes a network request of its own. The mods run local programs only where the thread is (on a remote thread, `hc` reaches it over Herdr's own machine link):

- `zerdr-sidebar`: `hc read` on agent terminals, to count background shells; `hostname` and `hc machine ls`, plus a read of `machines.json`, to name machines.
- `zerdr-files`: read-only `git` plus `sh` or PowerShell, to list folders.
- `zerdr-changes`: `git status`/`diff`, plus `add`/`rm`/`commit` when you ask.

Web links in Markdown previews open in your browser. [RECIPE.md](RECIPE.md) has the full build brief; [docs](docs/README.md) covers working on Zerdr itself.

## Credits

- [Inter](https://rsms.me/inter/) by Rasmus Andersson, SIL Open Font License 1.1 (see `mods/zerdr-sidebar/fonts/LICENSE-Inter.txt`).

## License

MIT for the layout and mods. Inter keeps its own licence.
