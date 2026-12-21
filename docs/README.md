---
use-when: Zerdr: orienting; finding the doc for a change, a failure or a question
updated: 2026-12-21
sources: layouts/Zerdr.json, keys.json
---
# Zerdr docs

Zerdr is a threads layout for Herdr: one layout file (`layouts/Zerdr.json`) places eight mods (`mods/zerdr-*`), and `keys.json` adds the layout's keys. There is no build step: Herdr loads the JSON and the mods' `main.js` as they are. The mods cannot import from each other, so they talk through Herdr's shared state (`threads.*`, `sidebar.*`, `projects`, `zerdr.machineNames`) and keep some code in identical copies.

```
layouts/Zerdr.json ─ sidebar: zerdr-viz · zerdr-sidebar · zerdr-agents (list, footer)
                   └ work:    zerdr-header · active tab · panel [zerdr-files | zerdr-changes]
overlays (keys.json, buttons): zerdr-new-thread · zerdr-new-project
consumers: Herdr users (herdr.dev/layouts listing or a hand copy)
```

## Start here
### Users
- [Install Zerdr, name your machines, learn the keys](../README.md)
### Maintainers
- [See what each block looks like and does, and the design rules behind it](../RECIPE.md)
- [Run Zerdr from this repo, check a change and ship it; traps](maintaining.md)

## Standards
| Domain | Standard followed | Sources | Skipped docs and why |
|---|---|---|---|
| Herdr layout and mods | Herdr's sharing convention: a public repo with the layout and mod folders, `RECIPE.md` (the build brief), `preview.png` and the `herdr-layout` topic | Herdr's own guide (`AGENTS.md` in the Herdr home, section "Layouts and mods other people made"), primary | ADRs, runbook, architecture doc: the design decisions live in `RECIPE.md`, there is nothing to operate, and the layout file is the architecture |
| Maintainer docs | Diátaxis (one type per doc) | diataxis.fr, primary | Tutorial: the README's Install is the only walkthrough a user needs |
