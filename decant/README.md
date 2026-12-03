# Decant

A browser table and CLI for closed three-jug pouring. Start with a little water,
pour until a jug is empty or another is full, and ask for an exact split. Decant finds a shortest
route or exhausts every reachable distribution and reports that none exists.
An SVG keeps the route as a stack of little glass diagrams.
Choose between fewest pours and least total transferred water, or compare both.

## At the browser table

Run `npm start` from the repository root with Node.js 20 or newer, then open
**http://localhost:4173/decant/**. The published gallery also links to Decant.
The static table needs no accounts or dependency installation.

Select a nonempty jug, then a destination with room. The pour always finishes
when the source empties or the destination fills. Select the source again to
cancel. Buttons work with Tab and Enter as well as clicks. The large number is
the current volume; capacity and goal are written below it. Dashed gold marks
show goal levels, and all jugs use the same water-height scale.

The default **half-and-half** table asks for `4,4,0` in `8,5,3` jugs. **Undo pour**
restores the previous fill. **Reset attempt** restores the loaded starting fill
and clears the counters. **Show next pour** reveals one optimal move from the
current fill; **Pour the hint** executes just that move. Every applied pour,
undo, reset, or objective change hides the old hint.

**Planning objective** chooses fewest pours or least transferred water. It keeps
your current fill, past pours, and handled-water counter. The remaining plan
optimizes future moves from here; it does not claim that earlier manual moves
were optimal. Try **Two ways to split**, then switch objectives to see the
three-pour/four-pour tradeoff described below. **Odd goal, even jugs** is an
unreachable target; the disabled hint and export controls reflect that result.
**A head start** demonstrates a partially filled starting set.

The custom form accepts three capacities, starting fills, and goal fills. Apply
it to start a new attempt. All fields are checked before replacing the table;
invalid drafts remain editable while the loaded attempt stays intact. Playing,
undoing, resetting, or changing the objective preserves unapplied drafts. A
preset or a valid application replaces them. A different-total goal is allowed
and clearly reported as unreachable, without adding drains or refills.

**Reveal the remaining route** shows the selected optimal plan from the current
fill. **Save remaining route SVG** downloads that same plan, including a
zero-pour diagram when the goal is already present. It is not a history of past
manual pours. **Every distribution reachable from here** lists the complete
atlas; its depths always count minimum pours under either objective.

The history displays the latest 20 pours with an explicit count when older ones
are omitted; undo retains the whole attempt. The goal is not a terminal state:
you can keep experimenting, then undo or reset. All state stays in the tab;
reloading opens the default table again.

## On the command line

Use Node.js 20 or newer, with no dependencies, from the repository root:

```sh
node decant/cli.mjs
node decant/cli.mjs --atlas
node decant/cli.mjs --caps 6,4,2 --goal 3,3,0 --atlas
node decant/cli.mjs --caps 10,7,3 --start 6,4,0 --goal 5,5,0
```

## Keep all the water

There are exactly three jugs, numbered 1, 2, and 3. A pour continues until its
source empties or its destination fills. There are no partial pours, refills,
drains, spills, or other ways to change the total. Capacities and water volumes
are whole units; a unit can stand for any consistent measure.

The default capacities are `8,5,3`, starting at `8,0,0`, with a requested goal of
`4,4,0`. There are 16 reachable distributions, and the first shortest route has
seven pours:

| Step | Pour | Volumes in jugs 1, 2, 3 |
| --- | --- | --- |
| Start | — | `8,0,0` |
| 1 | 1 to 2, five units | `3,5,0` |
| 2 | 2 to 3, three units | `3,2,3` |
| 3 | 3 to 1, three units | `6,2,0` |
| 4 | 2 to 3, two units | `6,0,2` |
| 5 | 1 to 2, five units | `1,5,2` |
| 6 | 2 to 3, one unit | `1,4,3` |
| 7 | 3 to 1, three units | `4,4,0` |

`--caps A,B,C` accepts capacities from 1 through 24. `--start A,B,C` accepts
volumes from zero through each jug's capacity. Without `--start`, only the first
jug is full. `--goal A,B,C` requests the **whole distribution**, rather than a
volume in whichever jug happens to reach it. Its default remains `4,4,0`, so
custom capacities usually need a custom goal too. Use commas without spaces
or leading zeros. Empty and completely full starting sets are allowed.

A goal already present needs zero pours. A goal inside the capacity limits but
with a different total is valid input and unreachable. With capacities `6,4,2`
and the default full first jug, every reachable volume is even: the requested
`3,3,0` split is also unreachable, despite conserving the total.

## Read the whole atlas

Breadth-first search explores all reachable volume triples and records the first
shortest route to each. Equal-length ties try 1 to 2, 1 to 3, 2 to 1, 2 to 3,
3 to 1, then 3 to 2. Empty-source and full-destination pours are omitted.

The atlas is complete even if the goal is found early. Reaching a goal does not
prevent further exploration. `--atlas` prints every reachable distribution and
its minimum pour count from the supplied start, in discovery order. It can be
combined with other options. `--json` emits the exact full receipt instead of
text, including the reachable graph.

Exit zero means the goal is reachable. Exit two means the complete reachable
set does not contain it; a different-total goal also exits two. Exit one means
invalid input or failed I/O. There are no incomplete-search or timeout results:
the supported integer capacities bound the entire state space.

## Fewer pours or less handling?

`--strategy pours` is the default: minimize the number of pours, retaining the
jug-order tie rule above. `--strategy water` minimizes the **sum of transferred
amounts**, then the number of pours, then the same jug order. A unit counts again
every time it moves between jugs; this measures handling, not water consumed.
The conserved total never changes under either strategy.

```sh
node decant/cli.mjs --caps 4,3,1 --goal 2,2,0 --compare
node decant/cli.mjs --caps 4,3,1 --goal 2,2,0 --strategy water --json
```

Starting with four units in the first jug gives a small tradeoff:

| Objective | Jug pairs poured | Pours | Total transferred |
| --- | --- | --- | --- |
| Fewest pours | `1 to 2`, `2 to 3`, `3 to 1` | 3 | 5 units |
| Least transfer | `1 to 3`, `3 to 2`, `1 to 3`, `3 to 2` | 4 | 4 units |

The second route carries one unit at a time through the smallest jug. It takes
an extra pour while reducing the total amount handled. On the default 8/5/3
split, both objectives choose seven pours and 22 transferred units.

The water planner uses Dijkstra's algorithm on the complete graph, with each
edge's actual transferred amount as its positive cost. Tie labels retain pour
count and the action sequence. Both strategies explore the same reachable
distributions. Atlas `depth` **always means fewest pours**; a least-transfer
route can use more moves than that depth.

`--compare` prints the two complete routes in pours/water order. With `--json`,
it returns `{comparison: [poursReceipt, waterReceipt]}`; each receipt includes
its own strategy, cost, frames, and complete graph. `--atlas` prints the common
minimum-pour atlas once. Exit two still means an unreachable goal. Comparison
cannot be combined with `--strategy` or `--svg`: choose a strategy explicitly
to export one route. These conflicts are rejected before writing a file.

## Keep the glass

Choose unused filenames in ignored scratch space:

```sh
mkdir -p .local
node decant/cli.mjs --svg .local/split-water.svg
node decant/cli.mjs --caps 24,23,1 --goal 12,12,0 --svg .local/long-pour.svg
node decant/cli.mjs --caps 4,3,1 --goal 2,2,0 --strategy water --svg .local/less-handling.svg
```

Each frame shows all three jugs. Water heights use one shared scale, so a unit
has the same height in every jug; jug capacities differ visually. Labels show
volume / capacity. The final frame has golden outlines. Each pour is labeled
with its source, destination, and transferred amount.
The header and footer identify the selected objective and its transferred total.

SVGs show at most 12 route frames, retaining the first six and last six with an
explicit omitted-frame count for longer routes. Full moves and frames always
remain available in JSON. A zero-pour result shows the starting distribution as
the goal. SVG writes refuse to replace existing files. All input is validated
before any export; unreachable goals write nothing, including when the named
file already exists. There are no implicit file writes or network services.

## The small engine

`make(capacities = [8,5,3], volumes)` creates a frozen state. Omit volumes for a
full first jug. `pour(state, source, target)` returns a new state without changing
its source. Jug numbers are one-based. A no-op pour, identical jug pair, invalid
jug, sparse tuple, or out-of-range amount is an error.

`plan(state = make(), goal = [4,4,0], {strategy: 'pours'})` returns a frozen receipt with:

- `capacities`, `start`, `goal`, `total`, and `reachable`.
- `strategy`: `pours` or `water`; `transferred`: the sum of route amounts, or
  null if unreachable. A zero-pour route transfers zero units.
- `states`: reachable `{volumes, depth}` records in breadth-first order, with
  minimum-pour depths regardless of the chosen strategy.
- `edges`: `{from, to, source, target, amount}` records for every legal pour.
  `from` and `to` are **zero-based indices** into `states`; jug numbers are one-based.
- `moves`: an optimal array of `{source, target, amount}` for the selected
  strategy, or null if unreachable.
- `frames`: volume triples along the route, including its start and goal; empty
  if unreachable. A zero-pour route has one frame.

`toSVG(receipt, {maxFrames: 12})` accepts a diagram limit from 2 through 32 and
requires a reachable plan. States and plans must be engine-created objects. To
replay serialized data, call `make` and `plan` again with the recorded strategy. All exposed arrays and
records are frozen, including nested volume triples.

## Verify

```sh
node --test decant/test/*.test.mjs
npm test
npm run build
```

Thirteen tests compare all 19,683 small-capacity goal queries with an independent
unit-by-unit pouring model for capacities 1 through 6, including shortest ties
and impossibility. They also
check complete graphs for all 19,683 small starting distributions. Further tests
cover conserved totals, full-pour boundaries, empty and full sets, maximum
capacities, sparse or malformed inputs, immutability, honest SVG gaps, exact CLI
receipts, exit codes, custom starts, and exclusive or suppressed exports.
Weighted checks compare all 2,744 small-capacity goals and every reachable goal
from 729 small starting distributions with independent dynamic programming over
bounded path lengths. They verify cost, pour-count and jug-order ties, the
three-pour/four-pour tradeoff, unchanged atlas depths, zero and unreachable costs,
frozen receipts, labeled SVGs, real CLI comparison output, and rejected exports.

For a browser smoke check, pour jug 1 into 2 on the default table and confirm
`3,5,0`, then undo. Follow hints to the goal under both objectives. On **Two ways
to split**, fewest-pour hints take three moves and least-transfer hints take
four. Test the impossible preset, an invalid custom draft, empty and full starts,
reset, history overflow, and a remaining-route download after a manual pour.
Check narrow and wide layouts when a browser preview is available.

The Pages manifest includes the HTML, CSS, app, and shared engine. The CLI,
tests, and generated diagrams stay out of the bundle. No dependencies are added.
