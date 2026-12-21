# Favor

Same ranks, different offers. Favor is a small pairing lab: two equal groups
rank each other, make offers, and settle into pairs. It traces proposals from
either side and checks every complete pairing to find **all stable outcomes**.
Start from any pairing to inspect blocking duos and find a shortest repair by
exchanging assigned partners.
Participants are simply L1, L2, … and R1, R2, … .

Run with Node.js 20 or newer and no packages, from the repository root:

```sh
node favor/cli.mjs
node favor/cli.mjs --propose right --trace
node favor/cli.mjs --all --json
node favor/cli.mjs --help
```

The opening four-person carousel has four stable outcomes:

```text
L1–R1, L2–R2, L3–R3, L4–R4
L1–R2, L2–R3, L3–R4, L4–R1
L1–R3, L2–R4, L3–R1, L4–R2
L1–R4, L2–R1, L3–R2, L4–R3
```

When the left side proposes, it gets the first row; when the right proposes,
it gets the last. In this specimen, every proposer gets its first choice,
while every receiver gets its last. No individual pair appears in all four
outcomes. The rankings have not changed; who gets to make offers matters.

## What counts as stable?

A complete pairing is stable when no **unpaired left/right duo both prefer each
other to their current partners**. Such a duo is a blocking pair. One person's
wish alone does not block an outcome: the other party must agree.

This definition does not maximize total satisfaction, guarantee everyone's
first choice, or choose a single fairest outcome. Favor shows the complete
finite census so you can inspect the differences yourself. Preferences are
strict and complete; ties, missing ranks, unequal groups, and unmatched final
participants are outside this toy's model.

## Give another set of ranks

```sh
mkdir -p .local
cat > .local/ranks.json <<'RANKS'
{
  "left": [[1,2,3], [1,2,3], [2,1,3]],
  "right": [[2,1,3], [1,3,2], [3,2,1]]
}
RANKS
node favor/cli.mjs --preferences .local/ranks.json --trace --all
```

Both arrays have the same length, from **1 through 7**. Row one belongs to
participant one on that side; each row lists **every ID on the other side**,
best first. IDs start at one. Each row must be a permutation of 1 through N.
There are no names, implicit preferences, or random choices.

In the example above, L2 displaces L1 at R1. L1 then proposes to R2. L3 is
rejected at R2 and R1 before pairing with R3. Rejection keeps the receiver's
incumbent; displacement makes the previous holder free to try again.

## Follow the offers

At each step, the lowest-numbered unmatched proposer offers to the highest
ranked receiver it has not tried. Each receiver keeps its best offer so far.
A displaced proposer resumes with the next unseen receiver. Nobody makes the
same offer twice, so at most N² offers occur. The output includes both proposal
runs; `--propose left|right` chooses which **text trace** `--trace` prints.

Trace snapshots always map **left IDs to right IDs**, even when right is the
proposing side. `null` in JSON, or a dash in text, means that left participant
is unpaired at that step. `from`, `to`, `heldBy`, and `displaced` refer to the
proposer/receiver roles of that run: a displaced ID is a proposer, and `heldBy`
is the receiver's retained proposer after the offer. The first trace step is
the first offer; all pairs are empty before it.

For these strict complete preferences, the proposer outcome gives each member
of that side its best partner among the stable outcomes; receivers get their
worst stable partner. Favor independently enumerates the outcomes, rather than
using that property to discard possible pairings. `--all` prints every stable
pairing in lexicographic order of its L-to-R ID vector. At seven participants,
the census checks all 5,040 complete pairings. All counts fit exact integers.

## Exchange your way to stability

```sh
node favor/cli.mjs --repair 2,1,4,3 --trace
node favor/cli.mjs --repair 2,1,4,3 --json
node favor/cli.mjs --repair 2,1,4,3 --svg .local/repair.svg
node favor/cli.mjs --preferences .local/ranks.json --repair 1,2,3 --trace
```

`--repair` supplies a complete L-to-R vector: its first ID is L1's assigned
right partner, and so on. Use every right ID exactly once. The input can be
unstable. For each reported frame, **blocking duos** are the left/right pairs
who would both prefer each other to their currently assigned partners.

One exchange swaps the right partners of any two left participants. The
planner finds the **fewest such exchanges** to reach any stable outcome from
the loaded preference profile. These are arbitrary reassignments: a swap may
make someone worse off, or leave blocking duos until later steps. The path
is not a sequence of voluntary mutually improving offers.

The search retains **every equally near stable destination**, sorted by its
L-to-R vector. To choose one route, exchanges are ordered `(L1,L2)`, `(L1,L3)`,
and so on. Among shortest routes, the lexicographically earliest whole exchange
sequence wins. The chosen destination need not be the first sorted nearest
vector. Breadth-first search completes the first stable layer and does not
expand beyond it. There are at most 5,040 pairings to visit.

In the default `2,1,4,3` example, two stable outcomes are one exchange away:
`2,3,4,1` and `4,1,2,3`. Exchanging the partners of L1 and L3 wins the route
tie and reaches the latter. The given pairing's blocking duos are L2–R4 and
L4–R2. If the starting pairing is already stable, the route has zero exchanges,
one frame, and just that pairing as its nearest destination.

The text summary prints the given and final frames; `--trace` prints every
frame, assignment, and blocking duo. `--all` still adds the full stable census.
`--repair` replaces explicit `--propose`, so those flags cannot be combined.
Repair JSON has `analysis` and `repair` fields; ordinary JSON keeps its existing
census and proposing-side fields. The analysis still includes both proposal
runs. With `--repair`, SVG exports every route frame and every blocking duo,
including zero- and six-exchange cases. No steps are omitted. Create `.local`
first when exporting there; existing files are protected as before.

## Keep the partner map

```sh
node favor/cli.mjs --svg .local/favor.svg
node favor/cli.mjs --preferences .local/ranks.json --json --svg .local/cascade.svg
```

Rows are left IDs and columns are right IDs. An occupied cell means that pair
appears in at least one stable outcome. Its large numbers are the left and
right preference ranks, with one best. The small count says how many stable
outcomes use that pair; hovering gives the full explanation. A dash marks a
pair absent from every stable outcome.

Gold outlines mark the left-proposing result; teal inner outlines mark the
right-proposing result. Both can occur in the same cell. The map always compares
both endpoints, regardless of `--propose`. Its footer names pairs present in
every stable outcome. It includes every cell, with no omission or sampling.

SVG writes refuse to overwrite existing files. Validation and export happen
before printing a success receipt. Exit status is zero for a valid analysis,
or one for invalid input or failed I/O. Keep local preference drafts and
exported diagrams outside Git. Nothing is saved automatically or sent anywhere.

## Engine and verification

`core.mjs` exports `EXAMPLE`, `analyze(preferences = EXAMPLE)`, and `toSVG(receipt)`.
Analysis returns a deeply frozen receipt with `n`, copied `left`/`right` ranks,
`tested`, `leftRun`, `rightRun`, `stable`, `pairCounts`, and `forced`. Matching
arrays always map left IDs to right IDs. A run contains `proposing`, its final
`matching`, and a `trace`. Every trace event has `step`, `from`, `to`, `accepted`,
`displaced`, `heldBy`, and the current `matching` snapshot.

`pairCounts[i][j]` counts stable outcomes using Li+1 and Rj+1. Each row and column
sums to the number of stable outcomes. `forced` lists `{left, right}` pairs
present in every outcome. Results do not mutate or freeze caller inputs.
SVG accepts an original analysis receipt. Ordinary JSON contains both complete
runs and the entire census, plus a `proposing` field recording the CLI choice.
`--trace` and `--all` are text-display options.

`repair(analysisReceipt, pairing)` accepts an original analysis and a complete
permutation of right IDs. Its frozen result contains `n`, `left`, `right`,
`initial`, `minimumSwaps`, `visited`, sorted `nearest` stable outcomes, and
`frames`. Each frame has `step`, `matching`, `swap` (two left IDs, or null at
the start), and sorted `blocking` pairs with `left`/`right` IDs. The last frame
is the chosen stable destination. `visited` counts distinct pairings discovered
through the minimum-distance layer, including its unexpanded boundary; a
zero-exchange search visits one. `repairToSVG(repairReceipt)` accepts an original
route receipt. Caller pairing arrays are copied and remain mutable.

```sh
node --test favor/test/*.test.mjs
npm test
npm run build
```

Tests compare the census to independent base-N assignment enumeration and
blocking-pair checks. They exercise every strict preference profile of sizes
two and three, varied larger profiles through seven, complete event-by-event
proposal traces, proposer best/receiver worst ranks among stable outcomes,
forced pairs and matrix conservation, validation and ownership, all SVG cells,
actual CLI JSON/text/files, and protected export failures.

Seven repair tests check all 1,836 starting pairings across 60 profiles through
size five, 64 larger starts through size seven, and a six-exchange case visiting
all 5,040 states. Independent relative-permutation cycle counts certify minimum
distances, all nearest outcomes, and the full exchange-word tie rule. Additional
checks cover exact blocking duos, stable starts, ownership/provenance, complete
SVG frames, actual CLI JSON/text/exports, and protected failures.

This terminal project adds no dependencies or browser assets. Its CLI, tests,
preference drafts, and generated diagrams stay outside the Pages bundle.
