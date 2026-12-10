# Manyfold

One word, many trees. A browser workbench and CLI for ambiguous grammars:
count every way a word can be derived, inspect the span chart, and select a
tree by its exact index without enumerating the forest.

## In the browser

Run `npm start` from the repository root with Node.js 20 or newer, then open
**http://localhost:4173/manyfold/**. The published gallery also links to Manyfold.
It needs no accounts, packages, or external services.

The opening grammar, `S -> SS | a`, parses `aaaaaa` in 42 ways. **First**,
**Previous**, **Next**, and **Last** navigate the exact tree indices. Type a
nonnegative decimal index and press **Choose tree**, or Enter. Indices start at
zero and remain exact even beyond the safe range of a JavaScript Number. Try
**Forty letters** and **Last** to select index `680425371729975800389`.

**The whole forest** switches to the span census. Gold marks labeled spans
that appear in every tree. Open **Exact span frequencies** or **Production
uses** for complete tables with exact fractions; the diagram keeps up to 64
rows and labels any omitted gap. **One tree** returns to the selected tree
without changing its index. Both modes have SVG and JSON downloads.

Edit the grammar, start symbol, and word, then press **Analyze word**. Drafts
stay editable while the last loaded result remains visible. Invalid grammar
or index input preserves that result. Drawing modes, navigation, and downloads
refer to the loaded forest; a typed index takes effect only when chosen. A
successful analysis selects index zero and retains the drawing mode. Presets
replace the form and loaded result. **Two explanations** demonstrates competing
nonterminal labels; **No parse** demonstrates a valid grammar with zero trees.

With zero trees, index controls and SVG downloads are disabled; JSON still
contains the complete analysis. Empty words and unproductive recursive grammars
have this same state. **Inside span counts** can show partial parses even when
no complete parse exists. Scroll inside large drawings or tables to inspect
them. Buttons and forms work with keyboard focus and Enter. Everything stays
in the tab; reloading restores the opening example.

## On the command line

Use Node.js 20 or newer, without dependencies, from the repository root:

```sh
node manyfold/cli.mjs
node manyfold/cli.mjs --word aaaa --tree 4 --chart
node manyfold/cli.mjs --word aaaaaa --tree 21 --json
node manyfold/cli.mjs --help
```

The default grammar is `S -> SS | a`. A single `a` has one tree; `aaaa` has
five, and the default six-letter word has 42. The different trees group the
same letters in different ways. Index zero is the first tree, so `--tree 4`
selects the fifth of the five four-letter trees.

## A small grammar

Every rule has one uppercase head. Each alternative is either **two uppercase
symbols** or **one lowercase terminal**. `|` separates alternatives, `->`
separates the head from its bodies, and `#` starts a comment. Blank lines and
spaces around alternatives are allowed. Symbols are single ASCII letters;
`AB` is two symbols, not a multi-letter name. There is no whitespace inside a
body and no quoting or escapes.

```sh
mkdir -p .local
cat > .local/fork.cfg <<'GRAMMAR'
# Two explanations for the same word
S -> AB | BA
A -> a
B -> a
GRAMMAR
node manyfold/cli.mjs --program .local/fork.cfg --word aa --chart
node manyfold/cli.mjs --program .local/fork.cfg --word aa --tree 1
```

Here `aa` has two trees: `(S (A a) (B a))` and `(S (B a) (A a))`. Tree nodes
retain their nonterminal labels, even when they produce identical letters.
Duplicate alternatives for the same head are errors, rather than extra copies
of an identical derivation. Rules for a head may appear on several lines;
all referenced uppercase symbols must have a definition.

`--start T` chooses another defined start symbol, default `S`. Source is limited
to 4,096 characters and 128 alternatives. Unused definitions are allowed.
Words contain 0–40 lowercase letters. A letter missing from the grammar yields
zero derivations, rather than a source error.

There are **no unary rules or empty alternatives**. Every binary rule splits a
nonempty span into two strictly shorter nonempty spans. This guarantees a finite
forest even with recursive rules such as `S -> SS`. Recursion without a terminal
base case simply produces no trees. The empty word has no derivation.

## Count first, choose later

The chart stores an exact BigInt count for each nonterminal and half-open span
`[from,to)`, with zero-based character offsets. For each binary alternative and
split position, multiply the left and right counts, then sum the products.
JSON counts are decimal strings, so consumers never lose precision.

Tree order is deterministic:

1. Alternatives in source order, including repeated-head lines.
2. Split positions from left to right.
3. Left-subtree index, then right-subtree index: the right index varies fastest.

To choose a tree, skip entire alternative/split blocks by their counts, then
use exact quotient and remainder to select the two subtrees. This builds only
the selected tree. The chart does not retain a list of all trees.

For forty `a` letters, the default grammar has
`680425371729975800390` derivations. Both its count and final index exceed the
safe integer range of a JavaScript Number. CLI `--tree` accepts a nonnegative
decimal integer without leading zeroes; indices are never converted to Number.
A valid index must be smaller than the count. The first tree is a right comb,
and the final tree is a left comb. Maximum tree size is 79 nonterminal nodes.

## Keep a tree

```sh
mkdir -p .local
node manyfold/cli.mjs --word aaaaaa --tree 21 --svg .local/manyfold.svg
node manyfold/cli.mjs --word aaaa --tree 4 --json --svg .local/fifth.svg
```

Circles carry nonterminal labels; orange letters are the terminals. Every node
and leaf is shown. Leaf positions follow word order. Deep trees make tall,
zoomable drawings. Headers record the word, total count, and zero-based index.
Exports refuse to overwrite existing files. An export error prints no success
receipt. Generated grammar drafts and diagrams belong outside Git.

Exit status zero means a selected tree exists, one means invalid input or I/O,
and two means the word has no derivation. A no-derivation result prints a zero
count and has `selected: null` in JSON. It writes no SVG and leaves an existing
export path untouched. `--tree` syntax is always checked; when the forest is
empty, a syntactically valid index is ignored because no tree can be selected.
`--chart` prints every nonzero span count. JSON always includes that complete
chart, with or without the text flag.

## What the whole forest agrees on

```sh
node manyfold/cli.mjs --word aaaa --profile
node manyfold/cli.mjs --word aaaaaa --profile --json
node manyfold/cli.mjs --word aaaaaa --profile --svg .local/forest.svg
```

Create `.local` first when exporting there. `--profile` replaces `--tree` and
counts every complete derivation equally. Each row identifies a nonterminal
and span, the number of complete trees containing that node, its exact share
as a reduced fraction, and whether it is **forced**: present in every tree.
A forced labeled span can still have several possible subtrees. The census
sums over the whole forest; it does not use the currently selected tree.

For `aaaa` under the default grammar, there are five trees. The root and four
single-letter leaves are forced. Each two-letter span appears in two trees,
so its share is `2/5`. With `S -> AB | BA`, `A -> a`, `B -> a`, the word `aa`
has two trees and only the root is a forced **labeled** span: each leaf can
have label A or B.

The production table counts uses across all complete trees and gives the
average uses per tree as a reduced fraction. It is a count, not a probability:
`S -> SS` has average `3/1` uses in the four-letter example, and `S -> a` has
`4/1`. Unused rules get `0/1`. An empty forest has no participating nodes;
rule averages are null in JSON, because there is no tree to average over.
It still exits two and writes no SVG.

The engine reuses its inside chart and sends context counts from longer spans
to shorter spans. A node's inside count times its outside context count is the
number of complete trees containing it. Rules and spans that cannot participate
in a complete start-symbol derivation have zero uses, even if their inside
counts are nonzero. `--chart` may be combined with `--profile` to print that
original inside chart after the census.

A census SVG draws bars over word positions, with gold marking forced nodes.
Shade and displayed percentages are approximate; hovering a bar shows exact
counts and fractions. The SVG displays at most 64 nodes, keeping the first 32
and last 32 in chart order with an explicit omission gap. Its totals describe
the full census. Text and JSON retain every participating node and every rule.
Large censuses make tall drawings. Export protection and error handling work
as they do for selected-tree SVGs.

## Engine and verification

`compile(source, {start: 'S'})` returns a frozen program. Call
`analyze(program, word)` for a frozen receipt with `start`, `rules`, `word`,
`count`, and nonzero `cells`. Cells have `symbol`, `from`, `to`, and decimal
`count`, ordered by span length, starting offset, then symbol.

`select(receipt, index = '0')` accepts a decimal string or BigInt and returns
`start`, `word`, `count`, `index`, and `tree`. Tree nodes have `symbol`, `from`,
`to`, and `children`. Terminal nodes also have `terminal` and an empty children
array; binary nodes have two children. `toSVG(selected)` accepts an original
selected receipt. Programs, analysis receipts, and trees must come from their
respective engines; JSON copies are data, not authenticated receipts. Everything
is deeply frozen, and grammar source is never evaluated as JavaScript.

`profile(analysisReceipt)` returns a frozen `{start, word, count, nodes,
productions}`. Nodes have `symbol`, `from`, `to`, `trees`, exact `share`, and
`forced`. They retain chart order, excluding spans with no complete-tree use.
Productions retain source order and have `head`, `body`, `uses`, and `mean`.
All counts and fractions are strings; an empty-forest `mean` is null.
`profileToSVG(profileReceipt, {maxRows: 64})` accepts original profile receipts
and row limits 2–128, splitting any retained rows between the start and end
with an explicit gap. It rejects empty forests. CLI profile JSON has `analysis`
and `profile` fields; ordinary JSON keeps `analysis` and `selected`.

```sh
node --test manyfold/test/*.test.mjs
npm test
npm run build
```

Seven tests compare every chart cell and every tree on 508 small fixture words
with a separate literal forest enumerator. A binomial-formula oracle checks the
single-letter grammar through length 40, including exact enormous ranks and both
extreme tree shapes. Tests also cover source order, alternate starts, comments,
unproductive recursion, limits and errors, provenance and freezing, SVG node
counts and leaf coordinates, actual CLI files/JSON/text, empty forests, and
exclusive export failures.

Seven further tests compare span frequencies and production means on 508 small
fixture words with walks of every actual tree. Checks cover forced spans versus
unique subtrees, unreachable inside cells, unused rules, alternate starts,
forty-letter exact counts and occurrence conservation, empty forests, frozen
receipts, exact SVG geometry and omission gaps, real CLI census exports, and
preservation of selected-tree behavior.

For a browser smoke check, select the last opening tree, step back, and return
to the first. Choose index 21, switch to the census and back, then try the
forty-letter preset with its enormous last index. Test custom starts, invalid
grammar/index drafts, all presets, empty words, and both JSON/SVG downloads.
Verify wide and narrow layouts when a browser preview is available.

The Pages manifest includes only the HTML, CSS, app, and shared grammar engine.
The CLI, tests, grammar drafts, and generated diagrams stay outside the bundle.
No dependencies are added.
