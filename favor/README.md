# Favor

Same ranks, different offers. Favor is a small pairing lab: two equal groups
rank each other, make offers, and settle into pairs. It traces proposals from
either side and checks every complete pairing to find **all stable outcomes**.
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
SVG accepts an original analysis receipt. JSON always contains both complete
runs and the entire census, plus a `proposing` field recording the CLI choice;
`--trace` and `--all` are text-display options.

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

This terminal project adds no dependencies or browser assets. Its CLI, tests,
preference drafts, and generated diagrams stay outside the Pages bundle.
