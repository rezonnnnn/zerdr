---
use-when: Zerdr: running it from this repo, checking a change before a PR, shipping, or changing a value another mod copies
updated: 2026-12-23
sources: layouts/Zerdr.json, keys.json, mods/zerdr-sidebar/main.js, mods/zerdr-agents/main.js, mods/zerdr-header/main.js, mods/zerdr-new-thread/main.js
---
# Maintaining Zerdr

Back to the [docs index](README.md). What each block looks like and does is in [RECIPE.md](../RECIPE.md); its "Watch out" section has the design traps (header height, icon list). This page covers the working loop and the traps between files.

## Run it from the repo

Herdr loads mods from `~/.config/herdr-app/mods/` and layouts from `~/.config/herdr-app/layouts/` (or `$HERDR_APP_HOME`). To see edits live, point those at the repo instead of copying:

1. Link each mod folder: `~/.config/herdr-app/mods/zerdr-<name>` → `<repo>/mods/zerdr-<name>` (a directory junction on Windows, a symlink elsewhere). Git leaves folders alone, so these survive checkouts.
2. Link the layout file: `~/.config/herdr-app/layouts/Zerdr.json` → `<repo>/layouts/Zerdr.json`. On Windows use a hard link (`mklink /H`), which needs no admin rights. Git replaces the file on checkout, merge and rebase, which breaks a hard link, and Herdr then keeps showing the old layout. Re-create the link from local `post-checkout`, `post-merge` and `post-rewrite` hooks in `.git/hooks/` (not tracked; each one deletes the Herdr copy and re-links it to `$(git rev-parse --show-toplevel)/layouts/Zerdr.json`). `git worktree add` runs `post-checkout` too, so each hook must first exit in a linked worktree (`--absolute-git-dir` differs from `--path-format=absolute --git-common-dir`), or a new thread's worktree takes over the live layout. The window always runs the main checkout: a change made in a worktree shows there only after it is merged or checked out.
3. Merge the `layout:Zerdr` section of `keys.json` into Herdr's `keys.json` by hand, once the mods it names are linked.

Herdr hot-reloads the layout file but does not see mod saves through a junction. To load a mod edit, switch to another layout and back (`herdr-app do layout.switch`); switching Zerdr to itself is not enough. Until then the window runs the new layout with the old mods.

Herdr also saves every `layout.resize` by node id, and a saved size beats the file. When a block stops sizing itself, give it a new id (as `threads` became `thread-list`), or the size an old mod saved stays stuck.

## Check a change

There is no build and no test suite. A change is ready when:

- `herdr-app check mods/zerdr-<name>` prints `check passed` for every mod you touched (all eight before a release). A `WARN ... stranded script tasks` line comes from the check's own reload and is not a failure.
- `herdr-app do layout.switch '{"name":"Zerdr"}'` succeeds and `herdr-app status` shows `"layout": "Zerdr"` and `"errors": []`.
- A `herdr-app shot` still matches `preview.png`, or you replace `preview.png` (and `demo.webp`, `layouts/Zerdr.png` when the look changed). The full visual list is RECIPE's "Done when".

## Ship

Changes go to `main` through a pull request. The repo is public and herdr.dev lists it from the `herdr-layout` topic plus `RECIPE.md` and `preview.png`, so keep all three. Write examples with generic names (`api`, `web`, `my-laptop`): no real hostnames, home paths, people or private project names in code, comments or docs.

## Traps between files

Mods cannot import from each other, so these copies are kept in step by hand. Change one, change all:

| What | Where |
|---|---|
| `press.js` (button press feedback) | identical in `zerdr-agents`, `zerdr-header`, `zerdr-sidebar`, `zerdr-viz` |
| `machineName` | `zerdr-sidebar`, `zerdr-agents`, `zerdr-header`, `zerdr-new-thread` |
| `machineColor`, `crumbs`, `nameCap`, `midCap` (the card's project line), `INDENT` (35) | `zerdr-sidebar`, `zerdr-agents` |
| `Slide`, `Glide`, `Reveal`, `FADE_PX`, `edge` (row motion, scroll into view, the bottom fade) | `zerdr-sidebar`, `zerdr-agents` |
| Card height | `ROW_PX` in `zerdr-sidebar` = `CARD_PX` in `zerdr-agents` (66) |
| The new worktree's branch shape, `thread-<date>-<time>` | `addWorktree` in `zerdr-new-thread` makes it, `TEMP_BRANCH` in `zerdr-sidebar` matches it to rename it; out of step, branches silently keep the timestamp |
| Shared-state keys (`threads.q`, `threads.px`, `threads.bg`, `threads.inside`, `threads.worked`, `projects`, `zerdr.machineNames`) | the mod that writes the key and every mod that reads it; `grep` the key name |
| Key bindings | `keys.json`, the tooltips that name them (`zerdr-sidebar`, `zerdr-viz`), and the README's Keys table |
