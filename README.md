# Slopfest

A cabinet of small, curious programs. Each directory is its own experiment.
The browser experiments need no accounts, API keys, or dependency installation.
Terminal projects list their runtimes. CUDA name game requires an NVIDIA GPU,
the CUDA toolkit, and a compatible C++ compiler.

Run `npm start` with Node.js 20 or newer, then open **http://localhost:4173**.
Run `npm test` to check the puzzle engine, the languages, the reversible ink rules,
the scheduler explorer, the rhythm and WAV engine, the light-routing puzzles,
the wave tank, the loop tracer, the reversible byte language, the clock meadow,
the universal word ribbon, the sandpile, the map walker, the window puzzle, the
two-row tapestry, the wagon-shunting puzzle, the paper-folding model, the dice
forge, the billiards tracer, the domino index, the combinator reducer, the
synchronizing machine lab, the branch-cutting game, the coin-pattern races,
the perfect-shuffle deck lab, the queue language, the pouring lab,
the balance-scale lab, the ambiguous-grammar forest, the stable-pairing lab,
the eight-bell terminal adventure, the local server, and the release builder.
You can also use
`python3 -m http.server 4173 --bind 127.0.0.1`.

| Project | What lives inside |
| --- | --- |
| [Afterimage](afterimage/) | A puzzle game about borrowing help from your past. Five rooms, three ghosts, and a guided first rewind. |
| [Sprig](sprig/) | A tiny rewrite language that grows vector drawings. Follow the pen, scrub through strokes and buds, and save unfinished SVGs. Five specimens and a command line tool. |
| [Unspill](unspill/) | A reversible ink machine. Scatter a picture, paint a new one, then recover every pixel by running time backward. |
| [Threadjar](threadjar/) | A tiny concurrency language and scheduler. Choose a worker's next turn, find missing marbles, and explore every possible ending. |
| [Orbitone](orbitone/) | Three rhythm rings with different lengths. Place pulses by hand, share arrangements as links, and save eight bars as a stereo WAV. |
| [Lumenpost](lumenpost/) | A mirror puzzle about delivering light to postage stamps. Five postcards, two lamps, undo, and hints that find a shortest route. |
| [Ripplefax](ripplefax/) | A wave tank for ripples, barriers, slits, and interference. Three scenes, keyboard painting, opposite sources, and PNG export. |
| [Looploom](looploom/) | A tile loom of closed threads. Turn corners to merge or split loops, walk them stitch by stitch across seams, and save the cloth as SVG. |
| [Counterspell](counterspell/) | A reversible byte language with a browser workbench and CLI. Watch the bits, step either way, generate an inverse spell, and recover every starting byte. |
| [Chorusfield](chorusfield/) | A meadow of little clocks. Nudge a light, change who it hears, and watch one chorus or two separate choirs find their timing. SVG stills included. |
| [Wordloop](wordloop/) | Every possible short word exactly once on a circular ribbon. Walk a lap, find a word, inspect the join, and save the ring as SVG. |
| [Crumble](crumble/) | A browser sandpile and terminal avalanche ledger. Drop grains, follow waves, tally each avalanche, inspect the odometer, compare legal firing orders, and save SVG postcards. |
| [Detour](detour/) | A map language with a browser workbench and CLI. Follow the cursor, inspect its byte pocket, step backward, prove repeating routes, and save SVG footprints at any point. |
| [Knockturn](knockturn/) | Put a little building to sleep. Six cross-toggle window puzzles, undo, provably shortest hints, quiet-plan overlays, and SVG postcards. |
| [Backstitch](backstitch/) | A reversible tapestry with a browser loom and CLI. Weave, forget the drawing, and bring every bit home from two live rows. Custom seeds, 256 rules, and SVG cloths. |
| [Pocketyard](pocketyard/) | A tiny wagon-shunting puzzle. Play six dispatches or make your own, deal exact-distance scrambles, share puzzle links, undo, ask for shortest hints, and save SVG postcards. |
| [Turnleaf](turnleaf/) | A browser paper-folding table and CLI. Fold left or right, undo, replay a fold word, follow a numbered panel through its layers and faces, and save a highlighted SVG. |
| [Slydice](slydice/) | Dice that refuse to line up. Pick the first die, roll against its counterpick, and compare the tally to an exact pairing grid. The CLI forges trios and accepts custom faces. SVG export included. |
| [Bankshot](bankshot/) | Choose a starting point on a pocket atlas and follow its exact billiards path. Custom tables and velocities, keyboard exploration, a CLI, and SVG exports. |
| [Domino Index](domino-index/) | Make a board with holes, count its domino tilings, and browse by number. A browser catalog and CLI share exact counts, including enormous indices. |
| [Starling](starling/) | Compile lambda expressions to S, K, and I, then compare reducing from the outside or inside. A terminal lab with lexical scope, exact traces, and independent execution limits. |
| [Rendezvous](rendezvous/) | Press buttons until every possible starting state meets. A browser machine with shortest remaining hints, custom wiring, undo, SVG traces, and an exact CLI solver. |
| [Twigfall](twigfall/) | Cut a branch and everything above it falls. Play the gardener or pass turns with a friend, grow custom groves, undo turns, reveal winning cuts, and save SVGs. An exact CLI analyzer is included. |
| [Coinwake](coinwake/) | Which coin word arrives first? A terminal lab with exact odds, waiting times, deadline forecasts, overlapping matches, biased coins, and a search for the best counterpick. |
| [Riffraff](riffraff/) | A browser shuffle table and CLI. Interleave a deck, plan a shortest two-card reveal, undo, replay, share tables and goals as links, inspect cycle periods, and save SVG traces. |
| [Tailspin](tailspin/) | A tiny queue language: read a letter, cut a prefix, append a rule. Trace one seed or census every short starting word, group shared loops, and save SVG strips and atlases. |
| [Decant](decant/) | A browser pouring table and CLI. Try custom splits, undo pours, ask for hints under either objective, inspect reachable fills, and save remaining routes as SVGs. |
| [Telltale](telltale/) | One coin is heavy or light. Record scale observations, choose the best next weighing or an exact minimum worst-case plan, and save question cards or complete strategy trees as SVGs. |
| [Manyfold](manyfold/) | A browser grammar workbench and CLI. Choose exact tree indices or census a whole parse forest: find forced spans, measure rule use, and save trees, maps, or JSON. |
| [Favor](favor/) | Same ranks, different offers. Trace proposals, census stable pairings, or repair any assignment with the fewest partner exchanges. SVG maps and complete repair routes included. |
| [Nightjar](nightjar/) | Eight bells before the last tram. A terminal story with a visible map, three ways home, undo, portable route saves, and hints that salvage the richest reachable ending. |
| [CUDA name game](cuda-name-game/) | A 20-variant CUDA naming/flag investigation on Ampere and Turing, with FP32 tasks and FP16/BF16/INT8/INT4 GEMMs. Repeated timings, correctness oracles, and a reproducible PTXAS disassembly/debugger proof of the name check. |

## A living playground

The recurring evening session is configured in the desktop app, outside Git. Its
brief: build or improve one complete experiment, verify it, update this catalog and
the [journal](JOURNAL.md), commit the relevant files, and push verified work. It can
also publish to GitHub Pages and make versioned releases at meaningful milestones.
See [AGENTS.md](AGENTS.md) for the portable creative brief and commit rules.

New experiments get their own top-level folder and README. Machine settings,
credentials, scratch work, generated exports, and dependencies stay out of Git.

## Build, Pages, and releases

`npm run build` copies only the browser assets explicitly listed in
`site.manifest.json` into ignored `dist/`. Add a new project's browser assets to
that list when it joins the gallery. Relative URLs support both root hosting and
GitHub Pages project paths. The builder rejects hidden paths and symlinks.

Every push to `main` and every pull request runs the tests and builds the cabinet.
For Pages, select **GitHub Actions** as the repository's Pages source, then set the
repository Actions variable **PAGES_ENABLED** to `true`. The workflow deploys only
verified `main` builds. Private repositories need a plan that supports Pages; see
[GitHub's Pages documentation](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages).

For a finished milestone, update the package version, `RELEASE_NOTES.md`, and the
journal. Commit the verified source, then push a matching version tag such as
`v0.1.0`. The release workflow tests and builds again, packages just the browser
assets, and publishes a GitHub release. Release notes and source stay in Git;
generated archives stay in the release, outside the repository.
