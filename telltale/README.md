# Telltale

A balance-scale detective toy. Exactly one numbered coin is odd: it is either
heavier or lighter than the others. Record what the scale said, inspect the
remaining coin-and-weight states, and ask for the best next question.

Use Node.js 20 or newer, without packages, from the repository root:

```sh
node telltale/cli.mjs
node telltale/cli.mjs --coins 3 --weigh 1:2:L
node telltale/cli.mjs --coins 3 --weigh 1:2:L --weigh 1:3:B
node telltale/cli.mjs --help
```

The last example identifies **coin 2 as light**. First, coin 1 outweighs coin 2:
either 1 is heavy or 2 is light. Coin 3 is therefore normal. If 1 balances 3,
coin 1 is normal too, leaving only the light coin 2 explanation.

## Ask the scale

`--coins N` accepts 3–9, default six. IDs are 1 through N. Repeat
`--weigh LEFT:RIGHT:RESULT` in chronological order. Separate IDs with commas:

```sh
node telltale/cli.mjs --coins 6 --weigh 1,2:3,4:B --json
```

Both pans must contain the same positive number of distinct coins. No coin can
appear twice or on both sides. Pan ordering within a list does not matter.

| Result | Meaning |
| --- | --- |
| `L` | The left pan is heavier. |
| `B` | The pans balance. |
| `R` | The right pan is heavier. |

The model assumes an exact scale, identical normal coins, and **exactly one**
odd coin. A balanced comparison can clear both pans, but it does not mean all
coins are normal. Each remaining suspect is a pair, such as `2 light` or
`2 heavy`. A coin is cleared only when neither kind remains possible. Cleared
coins are still available to put on a pan as ballast.

The report lists suspects, cleared coins, and a proposed weighing with all three
possible outcome groups. An empty group is impossible given the existing
observations and model. A single remaining state is identified; there is no
further proposed weighing. Repeated consistent evidence is allowed and does not
invent information. Contradictions identify the first incompatible observation.
At most 32 observations are accepted. Nothing is stored between invocations:
include the whole history each time.

## What “best” means

The engine enumerates every legal equal-pan weighing on these coins. Mirrored
questions are equivalent: the lowest-numbered coin used is always placed on the
left. This halves the search without losing a possible partition.

It ranks questions by:

1. Smallest largest outcome group: minimize the worst remaining suspect count.
2. Smallest sum of squared group sizes.
3. Fewest coins placed on the scale.
4. Lexicographically smallest sorted left pan, then sorted right pan.

The second rule favors a more even split when the worst group is tied. These
are counts of possible states, not a prior probability of heavy versus light.
The three branches always partition the current suspects exactly. On six fresh
coins, the first question weighs `[1, 2]` against `[3, 4]`, splitting the 12
suspects into groups of four.

This optimizes **the next question**, not the depth of an entire adaptive
strategy. It makes no globally shortest decision-tree claim. Each recommended
question narrows every possible branch; feed back the observed result until a
single state remains. All supported hidden states are exercised in the tests.

## Plan the whole investigation

```sh
node telltale/cli.mjs --coins 4 --plan
node telltale/cli.mjs --coins 9 --plan --json
node telltale/cli.mjs --coins 3 --weigh 1:2:L --plan
node telltale/cli.mjs --coins 9 --plan --svg .local/telltale-plan.svg
```

Create `.local` first when exporting there. `--plan` finds a complete adaptive
strategy from the current suspects. At each question, use its numbered pans,
then follow `L`, `B`, or `R`. Every reachable leaf identifies both the coin and
whether it is heavy or light. Impossible outcomes are shown explicitly. Earlier
observations remain assumptions; the displayed depth counts **more** weighings.
A solved starting state has depth zero and one identified leaf.

The strategy's maximum path length is the smallest possible among all adaptive
plans using legal equal-pan weighings on these coins. The search starts with the
counting bound: d weighings have at most `3^d` outcome paths. It tests increasing
depth budgets using exact hypothesis subsets, rejecting questions with any group
that cannot fit into the remaining depth. All nonempty branches must admit a
complete subplan. A question that leaves every suspect in one group provides no
information and can be skipped. Subset/depth memoization avoids repeating work.

The counting bound alone is not always achievable. Four fresh coins have eight
heavy/light states, so two weighings have enough abstract paths. But weighing
one against one leaves four suspects after balance; weighing two against two
leaves four after either imbalance. One further weighing has only three results,
so both first-question shapes fail. The exact optimum is three weighings.
Three fresh coins need two; five through nine fresh coins need three.

Among feasible questions at a tested depth, the engine uses the next-question
ranking described above. This is deterministic, but it **does not minimize
average path length**, total coins handled, or the number of question nodes.
Subplans fit their inherited budgets; they are not each separately optimized.
The root plan's worst-case depth is exact. The existing default mode continues
to optimize just the next question.

Text and JSON contain the entire tree. With `--plan`, `--svg` exports the entire
indented tree with labeled result branches, including impossible ones. No rows
are omitted. Larger plans make tall, zoomable drawings. The same exclusive-write
and error behavior applies to both kinds of SVG export.

## Keep a question card

```sh
mkdir -p .local
node telltale/cli.mjs --coins 9 --svg .local/telltale.svg
node telltale/cli.mjs --coins 3 --weigh 1:2:L --json --svg .local/ballast.svg
```

The SVG labels both pans and the left-heavy, balanced, and right-heavy groups.
`+` means heavy and `−` means light; labels accompany the colors. Solved cards
name the identified coin. Existing files are never overwritten. JSON and SVG
can be requested together; an export failure prints no success receipt.
Exit status is zero for either an open or solved valid analysis, or one for
invalid input, contradictions, and I/O errors. Keep generated cards out of Git.

## Engine and verification

`core.mjs` exports `analyze(coins = 6, history = [])` and `toSVG(receipt)`.
Each observation is `{left: [1], right: [2], result: 'L'}`. The deeply frozen
receipt contains `coins`, normalized `history` with remaining counts,
`candidates`, `normal`, `status`, `considered`, and `next`. An open `next` gives
`left`, `right`, `branches`, `worst`, and `squares`. A solved `next` is null and
`considered` is zero. Analysis copies caller arrays without freezing or mutating
them. SVG accepts only original engine receipts.

`plan(analysisReceipt)` and `planToSVG(planReceipt)` accept original receipts
from their respective engines. Plan receipts are deeply frozen and include
`coins`, `history`, initial `candidates`, `informationBound`, `depth`, `optimal`,
question-node count `weighings`, identified-leaf count `identified`, impossible
leaf count `impossible`, and `tree`. Every tree node has `id`, `status`,
`remaining`, and its actual subtree `depth`. A `weigh` node adds `left`, `right`,
and three `branches`, each `{result, tree}`. An `identified` node adds `suspect`.
An `impossible` node has zero remaining states. IDs follow preorder, visiting
L, B, then R. `informationBound` is the root's counting bound, which can be
strictly smaller than `depth`. A JSON copy is data, not an authenticated receipt.

```sh
node --test telltale/test/*.test.mjs
npm test
npm run build
```

Seven tests use an independent oracle that weighs full integer masses and a
separate combination-based question enumerator. They verify all 321 first
observations on 3–6 coins, every optimization tie rule, all 84 adaptive hidden
states on 3–9 coins, strict branch narrowing, normal ballast, mirrored and
repeated evidence, contradiction location, malformed input, ownership and
freezing, real CLI receipts, SVG labels and exact bytes, and exclusive exports.

Six more tests verify complete physical branching and all 84 hidden routes,
then check all 321 first-observation cases on 3–6 coins. The 308 valid cases have
plans whose depths agree with an independent combination-based feasibility
search; the other 13 observations contradict the model. They check the
four-coin counting-bound gap, ballast, zero-depth plans, repeated evidence,
immutable/authenticated receipts, all SVG rows, actual CLI trees and exports,
exclusive writes, failed exports, and preservation of default analysis.

This terminal project adds no dependencies or browser assets. Its CLI, tests,
and generated cards stay outside the allowlisted Pages bundle.
