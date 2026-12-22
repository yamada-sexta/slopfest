# Nightjar

Eight bells before the last tram. You have a blank ticket, a dark lantern,
and a letter for the canal keeper. This is a tiny, original terminal story
about finding your way home and deciding what to do on the way.

Needs Node.js 20 or newer. No installation, network, account, or terminal
color support needed. From the repository root:

```sh
node nightjar/cli.mjs
```

Type a menu number, an action ID shown in brackets, or a destination such as
`archive`. The map shows every connection; there are no hidden exits.
Each **move, errand, wait, and boarding costs one bell**. You must board by
bell eight; boarding *on* the eighth bell works. Trying an unavailable action
costs nothing. The deadline counts actions, not wall-clock time.

Only a stamped ticket is required to ride. Get it stamped at the archive,
then board at the platform. Lighting the lantern and delivering the letter
are optional errands, with three different ride endings to discover. The
letter needs lantern light. Missing the tram gives a fourth ending; you can
still undo and try a different last action.

| Free command | What it does |
| --- | --- |
| `look` or an empty line | Describe your location and list available actions. |
| `map` | Show all paths, costs, and errand requirements. |
| `inventory` | Check your ticket, lantern, and letter or paper star. |
| `hint` | Find the richest ending still reachable and suggest its next action. |
| `undo` | Return to before the last action, including after an ending. |
| `restart` | Start a fresh evening. |
| `save FILE` | Save your route to a new file; never overwrite one. |
| `load FILE` | Replay a valid save; a failed load preserves your current evening. |
| `help` | Show controls and command-line options. |
| `quit` or `q` | Leave without automatically saving. End of input also exits. |

Hints prefer delivering the letter and riding, then riding with a lit lantern,
then riding with just the ticket. They choose the fewest remaining actions
for that ending, breaking ties in menu order. They reveal only the next action
in the terminal. If no ride is possible, they suggest undoing rather than
sending you down a doomed route. Hints are optional and contain story spoilers.

## Route saves and scripted play

Make an ignored folder for your own saves, then use `save .local/evening.json`
during play. The filename after `save` or `load` is the entire rest of the
line, including spaces; do not add shell quotes inside the game.

```sh
mkdir -p .local
node nightjar/cli.mjs --load .local/evening.json
node nightjar/cli.mjs --load .local/evening.json --json
```

A version 1 save stores just the format, version, and action IDs. It contains
no filenames, machine details, timestamps, or player names. Loading replays
and validates the entire route instead of trusting arbitrary state fields.
Undo and restart remain available after loading. Saves are not automatically
written on exit. Keep personal saves outside Git; `.local/` is ignored.

For noninteractive use, `--replay` accepts comma-separated action IDs and
prints the story at every bell. `--json` prints only the final state.
`--save FILE` exports the replay's route and refuses to replace an existing
file. These operations validate the whole route before printing a transcript
or writing a save. Use `--replay ''` for the beginning. All routes end within
eight actions. An action after an ending is invalid.

<details>
<summary>Two routes home (spoilers)</summary>

A simple ride, leaving the optional errands for another evening:

```sh
node nightjar/cli.mjs --replay go:archive,stamp,go:square,go:platform,board
```

The evening with every errand, exactly at the final bell:

```sh
node nightjar/cli.mjs --replay go:archive,stamp,go:workshop,light,go:canal,deliver,go:platform,board --json --save .local/constellation.json
```

</details>

Exit codes: **0** for successful play, EOF, or a valid replay (including a
missed tram); **1** for invalid options, invalid replay/save input, or file
errors at startup/export. Interactive mistakes print a message and keep the
game running. `--replay` and `--load` are mutually exclusive; `--json` requires
one of them; `--save` requires `--replay`. `--help` works on its own.

## How it works and verification

`core.mjs` is an immutable, deterministic story engine. The public state carries
its action history; only states produced by the engine can be stepped or
saved. Undo rebuilds the previous route. Hints use breadth-first search over
location, inventory, time, and ending, merging equivalent futures. The longest
route is eight actions, so every search is bounded and exact. The core exposes
the full suggested route for inspection; the terminal displays its next step.
There are 159 reachable states and 508 legal transitions, counting endings
and merging different histories with the same current state.

```sh
node --test nightjar/test/*.test.mjs
npm test
npm run build
```

Seven tests compare every reachable state and transition with an independent
rules model. A backward dynamic program checks every hint's best achievable
ending, shortest length, and tie choice against the forward search. Tests also
cover last-bell boarding, terminal undo, immutable states, versioned save
round-trips, malformed input, actual CLI transcripts and JSON, interactive
commands, failed loads, EOF, and refused overwrites. A real terminal playthrough
checks prompts, the map, the final-bell ending, and an undo into a missed tram.

This is a terminal project. It adds no browser assets or dependencies and does
not enter the GitHub Pages bundle.
