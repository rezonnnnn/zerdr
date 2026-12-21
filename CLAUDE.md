# Zerdr

A threads layout for Herdr: `layouts/Zerdr.json` places eight mods (`mods/zerdr-*`, plain ES modules Herdr loads as they are) and `keys.json` adds its keys. No build, no test suite: `herdr-app check mods/<mod>` is the gate, and [docs/maintaining.md](docs/maintaining.md) has the full loop. This repo is public: examples use generic names only.

## Documentation

Docs start at `docs/README.md`. Most changes do not need a doc change; agents can read the code.

- `README.md` (users: install, machine names, keys) and `RECIPE.md` (the build brief herdr.dev shows: every block, behaviour and design trap) are the two docs Herdr's sharing convention expects. A change to the look or behaviour updates `RECIPE.md` in the same commit, and `preview.png` when the look changed.
- `docs/` is for maintainers: the working loop and the traps between files that the source cannot show. Before adding a paragraph, ask what a maintainer would get wrong without it. If reading the relevant code answers the question, leave it out.
- Leave out feature lists, field and method lists, control-flow narration, file catalogs and change summaries; the code and git history already record them.
- A local reason the code cannot show goes in a short comment beside the code. Use a doc when the reasoning crosses mods. Link to the source instead of copying it.
- When a documented decision or constraint changes, rewrite or remove the affected text; do not append a second account. A new page needs a distinct, durable reason to exist.
- No doc linter ships with this repo: after a doc change, check that every link and named path resolves.
