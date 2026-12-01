# Slopfest 0.9.0 — Pass the deck, keep the water

Twenty-three browser experiments now live in the cabinet. This checkpoint brings
Riffraff to the browser and adds two terminal labs for queues and pouring.

- **Riffraff** is now a browser shuffle table. Interleave by hand, tap a card to
  follow it, undo a shuffle, replay a word, or find a shortest single-card or
  two-card reveal. Every even deck size from 2 to 64 is supported. Shared links
  reopen the applied word and reveal goals, with validated fragments and a manual
  copy fallback. SVG traces, cycle periods, and the CLI remain available.
- **Tailspin**, in the source archive, runs a tiny queue language: read a letter,
  remove a prefix, append its rule. Exact repeated queues prove cycles; bounded
  runs keep unresolved behavior separate. A seed census groups starting words
  that enter the same loop, regardless of entry phase. Text, JSON, and SVG output
  are included. Run `node tailspin/cli.mjs --help`.
- **Decant**, in the source archive, finds shortest full-pour routes among three
  jugs without adding or losing water. Request an exact split, choose a custom
  starting distribution, inspect the complete reachable atlas, or save a pouring
  diagram. Impossible splits produce an exhaustive unreachable result. Run
  `node decant/cli.mjs --help`.

Extract `slopfest-site.zip` and serve its contents over HTTP:

```sh
python3 -m http.server --bind 127.0.0.1
```

Open the address printed by the server and choose an experiment from the
gallery. Relative URLs support local serving and project hosting. The ZIP
contains only 112 explicitly approved browser assets. Use the source archive
for project instructions, tests, and terminal tools, which require Node.js
20 or newer. The CUDA experiment lists its separate hardware requirements.

All 369 Node tests pass. Decant checks 19,683 goal queries and complete graphs
for 19,683 starting distributions against a physical unit-by-unit model.
Tailspin checks 4,557 small program/seed/deletion cases and 1,984 seeds across
80 independently analyzed finite queue graphs. Riffraff link tests round-trip
45,760 single-card goals and 3,136 paired goals, including impossible reveals.

Programmatic DOM checks cover Riffraff's deck sizes, single and paired routing,
undo, replay, focus, limits, invalid drafts, exact SVG downloads, shared-table
startup and fragment changes, and denied or missing clipboard access. Exported
SVGs were rendered and inspected. Browser preview remains unavailable: rendered
page layouts for Riffraff, Turnleaf, and Twigfall, and native clipboard
integration, have not been verified in a real browser.
