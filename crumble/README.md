# Crumble

A local sandpile toy: four grains are too many for one cell. A topple sends one
grain north, east, south, and west. Grains crossing the square's edges leave
forever. Watch avalanches, inspect their work, and compare different legal
orders of falling. It is a discrete mathematical model, rather than a physical
sand simulation.

## Play

Run `npm start` from the repository root with Node.js 20 or newer, then visit
**http://localhost:4173/crumble/**. No packages, accounts, or network services
are needed. A static server can serve the same files.

The opening postcard is already settled. Tap a cell, choose a drop of 1, 4, 32,
or 256 grains, and press **Drop grains**. **One wave** fires all cells that were
ready at the start of that wave. Newly received grains wait until the next wave.
A tall cell can fire several times in one wave. **Run avalanche** animates 160
waves per second, **Pause** stops it, and **Settle now** finishes immediately.

Three original pours are included: a 4,096-grain mountain, two 2,048-grain heaps,
and a 25 × 25 carpet of three grains per cell with one extra in the center.
**Replay pour** starts the selected original pour from its unsettled beginning.
Changing postcards or **Restore settled pour** discards extra drops and restores
the settled original. The drawing layer and drop size stay as chosen. Reloading
starts fresh; nothing is stored or uploaded.

The **grains** layer shows heights 0–3; coral means a cell is ready to topple.
The **work** layer is an odometer: each cell counts every individual topple since
the original pour. Its colors follow a logarithmic scale normalized to the current
busiest cell. A cell's exact height and toppling count appear beside the board.
The counters below conserve grains: poured in = still here + escaped at edges.

**Try both orders** starts twice from the entire recorded input, including extra
drops, and stabilizes the oldest ready cell first and the newest ready cell first.
It compares every final height, every odometer entry, and the escape totals. The
current picture stays in place, even when it is still falling. Queue visits can
differ because one visit can fire a tall cell several times; the individual
number of topplings at each cell agrees.

**Save SVG** pauses and exports the current drawing layer, even an unsettled
board, with the grain totals and toppling count. The selection box is omitted.
Focus the board for arrow-key selection, **Home** to choose the center,
**Enter** to drop, and **Space** to run or pause. Selection pauses an avalanche;
hiding the tab pauses it too. The board has open boundaries and never wraps.

## Terminal avalanche ledger

Run the same engine without a browser, with Node.js 20 or newer and no packages:

```sh
node crumble/cli.mjs
node crumble/cli.mjs --size 5 --bed 3 --drop 3,3,1
node crumble/cli.mjs --drop 5,8,500 --drop 11,8,500 --order lifo --json
node crumble/cli.mjs --svg crumble-work.svg --layer work
node crumble/cli.mjs --help
```

The default is a 15 × 15 empty board with 256 grains dropped at the center.
`--size` accepts odd sides from 5 to 41. `--bed` starts every cell at height 0–3.
Repeat `--drop X,Y,N` to add N grains at column X, row Y, in arrival order;
coordinates are **1-based from the top-left**, including edge cells. If no drop
is given, the default center drop still applies. The bed and all drops together
must fit the engine's 8,192-grain cumulative input budget.

Each drop settles completely before the next. Its ledger row counts individual
**topplings**, distinct **cells that toppled** at least once, grains **escaped in
that avalanche**, and total **grains here afterward**. A cell that merely receives
a grain does not count as toppled. A quiet drop has zero work and zero escape.
For the 5 × 5 bed-of-three example above, one extra grain triggers 35 topplings
across all 25 cells, loses 20 grains, and leaves 56.

The final board prints as heights, top row first. JSON includes ordinary numeric
arrays for `cells`, cumulative `input`, and cumulative `odometer`, plus every
ledger row and the combined-input comparison. `lab.mjs` exports
`experiment({size, bed, drops, order})`; passing `drops: []` there inspects the
stable bed alone. It validates the full drop list before doing any avalanches
and owns its result arrays. It does not modify caller drop objects.

`--order fifo|lifo` chooses the ready-cell queue for each avalanche. The final
comparison independently settles the combined input in both orders. Final
heights, per-cell odometers, and escape totals agree, including with the
sequential experiment. Intermediate avalanche sizes can change when arrival
order changes. Queue visits are implementation work, **not elapsed time or
parallel waves**: one visit can batch several individual topplings.

`--svg FILE` saves the final grain map; `--layer work` saves the cumulative
odometer instead. Both use the browser's SVG drawing code and report final
conservation totals. Existing files are never overwritten. JSON and SVG can be
requested together; a failed export produces no success receipt. `--layer`
requires `--svg`. Exit status is 0 on success or 1 on invalid input/export errors.
Generated diagrams belong outside Git. This terminal addition adds no Pages
assets or dependencies.

## Engine and verification

`core.mjs` exports immutable-state operations: `create`, `pour`, `wave`, `settle`,
`inspect`, `compareOrders`, `specimen`, pointer mapping, and SVG serialization.
Every state owns its cell heights, cumulative input, and odometer arrays. The
input records where all grains entered; it is not a list of prior frames.
The engine supports odd boards from 5 × 5 to 41 × 41 and at most 8,192 cumulative
poured grains. Exceeding the budget preserves the picture; restore a pour to
start fresh. Tall-cell firings are batched, while the queue keeps at most one
pending entry per cell.

Termination has a concrete bound. Give cell `(x,y)`, with coordinates 1 through
`n`, weight `x(n+1-x) + y(n+1-y)`. Every interior topple decreases the weighted
sum of heights by four; boundary topples decrease it by at least four. The
nonnegative sum therefore bounds the total topplings. With the supported grain
and board limits, counts stay safely inside unsigned 32-bit arrays.

Run `node --test crumble/test/*.test.mjs` from the repository root. Tests compare
both bulk queues against a separate random one-topple-at-a-time interpreter;
compare parallel waves, FIFO, and LIFO on all postcards; check exact known
results, conservation, decreasing potential, interleaved drops, independent state
ownership, all cell centers, exported geometry/colors, invalid states, and the
largest supported pour. `npm test` runs the whole cabinet; `npm run build` includes
only allowlisted static assets.

The terminal ledger tests compare 144 multi-drop experiments with a separate
single-topple interpreter, both queues, and reversed arrival order. They verify
each avalanche's work and loss, local grain balance at every cell, the largest
input, empty/default experiments, ownership, invalid drafts, real CLI output,
exact SVG bytes for both layers, and refused overwrites.
