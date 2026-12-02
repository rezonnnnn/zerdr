# Zerdr

A threads layout for Herdr. Every tab is a thread. A left sidebar lists threads by machine and project, the agents working right now get their own cards, and a slim header names the thread you are in. A mesh gradient at the top of the sidebar reflects how all your threads are doing at a glance: drifting while anything works, still and dimmed when nothing does, amber when a thread needs you. The terminal sits alone in a rounded card on black.

![Zerdr](preview.png)

## What you see

Left to right: a 272 px sidebar (`chrome` `#141416`, not draggable), then the work column on `canvas` black. No system title bar.

**Sidebar, top to bottom**

| Block | Size | Shows |
|---|---|---|
| Header (`zerdr-viz`) | 60 px, window drag | Mesh gradient: five soft blobs (blue, indigo, teal, violet, black at 55%) drifting over `#2a5fb0`, with grain on top. 2 px chrome bands fade it into the sidebar from 18 px down. One 28 px round frosted toggle (chrome at 60%, 1 px `#FFFFFF1F` ring, `panel-left` icon), vertically centred, 16 px from the right |
| Threads (`zerdr-sidebar`) | starts at 200 px, min 60 | A 30 px search field (`#FFFFFF06` fill, 1 px `#FFFFFF0F` ring that brightens on hover, radius 7), then New project (folder-plus) and New thread (square-pen) as 28 px ghost buttons (bare `dim` icon, fill on hover). Then the threads not working, in groups: machine ("This computer" first, then remotes by name) › project › thread rows. Everything sits on one grid: a thread's title starts where its project's name does (28 px in), and every marker, logo and count shares one 16 px right column, Working cards included. Machine headers (and Archived) are section headers: 12 px medium `idle` name and count, the fold chevron on hover (and while folded); click folds the machine. Project headers are 28 px: folder icon, 13 px medium `muted` name, count in `idle`. On hover the icon turns into the fold chevron and the count gives way to a New thread here button; a folded project keeps the chevron and shows the needs-you marker when a thread inside needs you. Each row is 50 px, two lines: the title (13 px medium; `muted`, `foreground` when unread or shown) and the state marker (see Status markers) on the right; below it, the git branch (12 px branch icon, 12 px `idle`) on the left, then the time worked (12 px `idle`) and the agent harness's logo on the right (its name as the tooltip, or the name when it has no logo). Unread (a new ask, or finished and not opened) is a 6 px `accent` dot in the indent, never a bolder title, so nothing reflows when it is read. Machine and project are not repeated on the row; the headers say them. The marker is full strength until you open the thread, then fades over 1.2 s to 50% and stays. Archived threads go in a folded "Archived" section at the bottom |
| Working (`zerdr-agents` part `list`) | starts at 150 px, min 60, sizes itself to its rows | A hairline (`#FFFFFF0F`, inset 16 px), then a "Working N" section header, then one card per thread with a busy agent. Each card is a thread row (50 px, on the same grid): title and the spinner on top; below, where it runs on the left (12 px `monitor` icon for this computer, `server` for a remote, then `machine / project` in 12 px `idle` (this computer is "Local", as in the header's breadcrumb) with the slash in `input`; a remote machine's name truncates first and its project caps at 120 px; "Local" never truncates, so there the project does), time worked and the harness logo on the right. Working has no machine or project headers, so the card names them; the branch moves to the card's tooltip (the header's branch chip shows it for the open thread). Working cards recede: the title is `dim`, while the spinner stays full `working` teal; the shown thread's title is `foreground`. Sub-agents are listed under their thread, their marker on the title's edge, on an elbow connector |
| Fill | flex | empty |
| Footer (`zerdr-agents` part `footer`) | 53 px | A hairline, then one line of 28 px pills that fill on hover: status dot with halo plus "N working", an amber "N needs you →" pill that jumps to that thread (only when there is one), then the settings ghost button. Short labels so all three fit 272 px |

**Work column**

- **Header (`zerdr-header`), 60 px, window drag:** a breadcrumb `machine / project / thread` (thread title semibold `foreground`, the rest `dim`), then a branch chip (branch icon + branch, or the worktree folder name), centred on the title. On the right are five 28 px round icon buttons (Files, Changes, Split, Archive, Commands), a divider, and the window buttons (minimise, maximise, close) where the system draws none.
- **Body:** padding 8 / 12 px, gap 12 px. The active tab's panes are drawn as cards: radius 12, 1 px `#ffffff14` border, `#ffffff3d` when focused, 8 px gap, framed even when alone. Terminal padding is 14 / 12 px.
- **Right panel, 340 px (280–900), hidden by default:** a stack with Files (`zerdr-files`: a lazy file browser with read-only previews and rendered Markdown) and Changes (`zerdr-changes`: git diff with stage and commit). Both are drawn as the same card as the panes (radius 12, `#ffffff14` border). The Files path field shows the path's tail at rest (`…\code\project`) and the full path while you edit it; a status line shows only when the folder is pinned or the path is wrong.

**Look:** base theme `ink`, with these overrides: `chrome #141416`, `canvas #000000`, `raised #151a21`, `selected #1d242d`, `border #23262c`, `foreground #eeeeef`, `muted #b4b7bd`, `dim #8a8f98`, `accent #3b82f6`, `working #14b8a6`, `blocked #f5b83d`, `done #22c55e`, `idle #6e6e73`. The UI font is Inter (bundled in `mods/zerdr-sidebar/fonts/`, SIL OFL).

## How it behaves

- **Status markers** are the same in every list, rail and footer, and shape always backs colour: working = teal braille spinner (10 frames, 80 ms; no frame fills a dot column, so it never reads as a kebab menu); waiting on sub-agents or background shells = the same spinner; needs you = amber dot in a soft amber halo; done = `circle-check` in `done`; idle = 9 px hollow ring. Teal means working and nothing else; accent blue marks selection and open panels.
- **Gradient header** follows all your threads together. While any thread works the blobs drift at full strength; when none does they hold still at 35% (1.2 s fade); an amber layer fades in (1.2 s) when any thread needs you. It uses native loops and transitions only, no timers.
- **Sidebar toggle** (button or `Ctrl+Shift+B`) collapses the sidebar to a 44 px rail (76 px on macOS) that keeps the toggle and the status markers. The content slides out its full width to the left (180 ms), the sidebar resizes once (so the terminal reflows once), and on expand the content slides back in (200 ms). Both directions ease out, so the panel moves on the first frame of the keypress (an ease-in exit reads as input lag), and nothing fades: the content moves as one solid piece. The offset sits on an inner element: Herdr ignores `left` on a mod's root. The last width is remembered.
- **Search** filters both lists: the sidebar shares the query as `threads.q` and the Working list applies it too.
- **Thread rows and cards:** hover fills a row `#FFFFFF08`; the shown thread fills `#FFFFFF0F` with a 1 px `#FFFFFF0A` inner ring (neutral, not the blue-grey `selected`). Click focuses the thread. Hovering a thread row lays Rename (F2) and Archive (22 px ghost buttons) over its right end on a gradient of the row's own fill, so the title tucks under and never re-truncates; Working cards have no hover actions (archive a working thread from the header). Archive settles the tab, and opening an archived thread brings it back (Unarchive on hover too). `Ctrl+Tab` / `Ctrl+Shift+Tab` and `Alt+]` / `Alt+[` step through threads (skipping folded machines and projects). New rows slide in from above, and the selected row gets a short 2 px accent stamp on its left edge.
- **Time worked** adds up each thread's working runs (stored per machine in the mod's localStorage and shared as `threads.worked`). A thread that has never worked shows no time; its tooltip says "Not started".
- **New thread** (`Ctrl+Shift+T` or square-pen) opens a 540×400 dialog in the sidebar's system. Left, an "Agent" rail (detected installed agents on the highlighted project's machine; the label adds "on <machine>" for a remote one) with its key hints at the bottom. Right, the shared search field (matches name, alias or folder; matched letters underlined) over projects grouped by machine like the sidebar (machine header with count), newest first; an unopened project's folder icon is faint, the project you're in is tagged "here", and the list ends in "New project…" ("Create “x”…" for an unmatched search, which opens New project with that name). Focus has one signal: the side with the keyboard fills its row `#FFFFFF0F`, rings it and stamps its left edge in `accent` (the search field rings in accent too); the other side keeps its choice as a plain `#FFFFFF0A` fill. The footer says where the thread starts (machine / project / new worktree, then the folder, "Opens its space" for an unopened project), then the worktree switch (`Alt+W`, open projects only, via the shipped `worktree` mod) and Start in <project> with its ↵ key. Tab / Shift+Tab switch sides, arrows pick, Enter starts, Esc clears then closes. The agent you last started with is the default. Start (like Create and Commit) is the one primary style: solid `solid` fill, radius 8.
- **New project** (folder-plus) opens a 340×236 dialog on `chrome`, as New thread: a name and/or a folder (on the focused terminal's machine unless one is picked), then Create (`space.new`). It takes `props.name` to pre-fill the name. The project is saved (shared `projects`), so it stays listed after its space closes.
- **Header buttons:** Files and Changes toggle the right panel and its tab, Split splits the pane, Archive settles the thread, and Commands opens the palette. Clicking the thread title renames it.

## Built from

- `layouts/Zerdr.json`: root row → `sidebar` column [`viz` block (`zerdr-viz`, 60 px) · `threads` (`zerdr-sidebar`, 200 px) · `agents` (`zerdr-agents` `{part:"list"}`, 150 px) · `sidebar-fill` (weight 1) · `sidebar-foot` (`zerdr-agents` `{part:"footer"}`, 53 px)], `work` column [`header` (`zerdr-header`, 60 px) · `work-body` row [`main` (active tab, pane cards) · `panel` column (hidden) → `panel-body` stack [`files` (`zerdr-files`) · `changes` (`zerdr-changes`)]]].
- Overlays: `zerdr-new-thread`, `zerdr-new-project`, plus the shipped `worktree`.
- `keys.json` (section `layout:Zerdr`): `ctrl-shift-t` `mod.open:zerdr-new-thread`, `ctrl-shift-b` `zerdr-viz.toggle`, `ctrl-tab`/`alt-]` `zerdr-sidebar.next`, `ctrl-shift-tab`/`alt-[` `zerdr-sidebar.prev`.
- Shipped Herdr icons used by path: `mods/workspace-chrome/*.svg` (archive, check, chevrons, circle-check, folder, folder-plus, panel-left, search, settings, square-pen, x), `mods/pane/close.svg`, `mods/tabs/win-min.svg`, `win-max.svg`, `win-restore.svg`, `win-close.svg`. No mod may name an icon outside this list: anything else renders blank on a stock install.
- Commands: `layout.resize`, `layout.show`/`hide`/`select`, `tab.select`/`rename`/`settle`/`unsettle`, `tab.new`, `space.new`, `space.select`, `agent.focus`, `terminal.peek`, `pane.split`, `app.palette`, `app.settings`, `window.*`.
- Shared keys: `sidebar.width`, `sidebar.collapsed`, `sidebar.phase` (the same ones `workspace-chrome` uses), `threads.worked`, `threads.q` (the search query, cleared on start), `threads.bg` (background shells per agent terminal), `projects`.
- `press.js` is the same file in four mods (press feedback for buttons), because mods can't import from each other.

## Watch out

- **Programs it runs**, all where the thread is (on its machine):
  - `zerdr-sidebar` runs `hc read` on agent terminals to spot background shells.
  - `zerdr-files` runs `git rev-parse` / `git status` (`--no-optional-locks`, fsmonitor off) and `sh` or PowerShell to list folders.
  - `zerdr-changes` runs `git status` / `diff`, plus `git add` / `rm` / `commit` when you stage or commit.
  - Clicking a web link in a Markdown preview opens it in your browser (`rundll32` / `open` / `xdg-open`).
  - Nothing else leaves the machine; no mod makes network requests.
- The sidebar is not draggable (`resizable: false`). Width changes go through the toggle, which resizes to 44/76 px and back to the remembered width.
- The gradient's fade is drawn as 2 px chrome bands, not an image, because Herdr keeps image aspect ratios. The bands use the theme's `chrome`, so change the colour there and the fade follows.
- The header height (60) matches `zerdr-header`'s height, so the toggle centres on the header's icon row. Change both together.
- The hover-actions gradient is painted (`window.paint_path`), and paint ignores rounded clipping, so its layer is inset 4 px inside the row's 8 px corners. Its colours (`HOVER_FILL`, `SEL_FILL` in `zerdr-sidebar`) are the hover and selection fills flattened over `chrome #141416`: change `chrome` and recompute them, or the gradient shows as a patch.
- `ROW_PX` (zerdr-sidebar), `CARD_PX` (zerdr-agents) and the shared grid constants (`INDENT`, the fills) are kept in step by hand, as `Slide` and `Glide` are.
- `projects.seed.js` (in `zerdr-new-thread`) is empty. Add `{ name, folder }` entries there to pre-fill projects on first run.

## Done when

- `herdr-app check` passes for each of the eight `mods/zerdr-*` folders.
- `herdr-app do layout.switch '{"name":"Zerdr"}'` succeeds and `herdr-app status` shows `"layout": "Zerdr"` with no errors.
- A `herdr-app shot` matches `preview.png`: a 60 px gradient header with the toggle level with the header's icon buttons, threads grouped by machine and project in two-line rows (marker top right; branch, time and logo below), working cards in the same two-line layout (machine / project in place of the branch), a one-line footer with nothing clipped at 272 px, and the terminal in a rounded card.
- `herdr-app do mod.open '{"name":"zerdr-new-thread"}'` lists `zerdr-new-thread` under `overlays`.
- `herdr-app do zerdr-viz.toggle` collapses the sidebar to the rail, and running it again restores the width.
