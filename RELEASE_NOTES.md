# Slopfest 0.10.0 — A forest inside a word

Twenty-five browser experiments now live in the cabinet. This checkpoint brings
Manyfold and Decant to the browser and adds exact terminal investigations of
balance scales, parse forests, and avalanches.

- **Manyfold** is a browser grammar workbench. Edit a grammar and word, count every
  derivation, navigate exact tree indices, or census the entire forest. Forced
  spans, production uses, inside counts, bracket trees, and SVG/JSON downloads
  share the CLI engine. Counts and indices stay exact beyond JavaScript's safe
  integer range. Draft errors preserve the loaded forest. Run
  `node manyfold/cli.mjs --help` from the source archive for the CLI.
- **Decant** is a browser pouring table with undo, reset, four presets, custom
  starting fills and goals, one-step hints, and remaining-route SVGs. Compare
  fewest pours with least transferred water. Its exact solver distinguishes
  impossible goals and preserves all played moves while displaying the latest
  20. The CLI can print both objective routes together.
- **Telltale**, in the source archive, tracks one heavy or light coin from scale
  observations. Ask for the best next weighing or a complete adaptive strategy
  with minimum worst-case remaining depth. Text, JSON, question cards, and full
  SVG strategy trees are included. Run `node telltale/cli.mjs --help`.
- **Crumble's terminal ledger**, in the source archive, accepts custom beds and
  ordered grain drops. Each avalanche settles before the next; its ledger counts
  topplings, affected cells, escape, and remaining grains. The final combined
  input is checked under FIFO and LIFO schedules. Run `node crumble/cli.mjs --help`.

Extract `slopfest-site.zip` and serve its contents over HTTP:

```sh
python3 -m http.server --bind 127.0.0.1
```

Open the server's printed address and choose an experiment. Relative URLs support
local serving and GitHub Pages project paths. The ZIP contains only 120 approved
browser assets. The source archive contains instructions, tests, and terminal
projects, which require Node.js 20 or newer. The CUDA experiment lists its separate
hardware requirements. No dependencies were added for these experiments.

All 408 Node tests pass. Independent physical, exhaustive-tree, and combination
oracles check the pouring, scale, sandpile, and grammar algorithms. Programmatic
DOM checks exercise the new browser controls, huge exact indices, native and
semantic validation, preserved drafts, empty and impossible results, and exact
SVG/JSON download bytes. Exported diagrams were rendered and inspected.

Browser preview is unavailable. Rendered layouts and responsive behavior for
Manyfold and Decant remain unverified, alongside the previously documented
Riffraff, Turnleaf, and Twigfall layout gaps and native clipboard integration.
