# Manyfold

One word, many trees. Manyfold is a small ambiguous-grammar lab: count every
way a word can be derived, inspect the span chart, and select a tree by its
exact index without enumerating the forest. It runs locally with Node.js 20
or newer and no packages.

From the repository root:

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

This terminal project adds no dependencies or browser assets. Its source,
tests, grammar drafts, and generated diagrams stay outside the Pages bundle.
