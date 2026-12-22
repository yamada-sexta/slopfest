import {readFileSync, writeFileSync} from 'node:fs';
import {createInterface} from 'node:readline';
import {start, step, replay, undo, save, restore, choices, hint, look, inventory, event, MAP} from './core.mjs';

const HELP = `Nightjar — eight bells before the last tram
Usage: node nightjar/cli.mjs [options]
  (no options)       Play in the terminal; no dependencies or network
  --replay IDS       Comma-separated action IDs; use '' for the beginning
  --load FILE        Continue a version 1 route save
  --json             Print final state only; requires --replay or --load
  --save FILE        Save a replay's final route; refuses to overwrite
  --help             Show this help on its own

During play: type a menu number, an action ID, or a destination (e.g. archive).
look / map / inventory / hint / undo / restart / help / quit cost no bells.
save FILE and load FILE also cost nothing. Saving refuses to overwrite.
Only listed actions use time. The tram leaves at bell eight; boarding on the
last bell works. A stamped ticket is required; the lantern and letter are
optional errands. A hint aims for the richest ending still reachable, then
the shortest route, breaking ties in menu order. Undo also works after endings.

Scripted example (one ending; spoilers):
  node nightjar/cli.mjs --replay go:archive,stamp,go:square,go:platform,board
Exit codes: 0 play/replay/EOF, 1 invalid option, route/save input, or file error.
A missed tram is a story ending, not a process error. EOF never auto-saves.`;

function options(args) {
  const found = new Map();
  for (let i = 0; i < args.length; i++) {
    const flag = args[i];
    if (!['--replay', '--load', '--save', '--json'].includes(flag)) throw new Error(`Unknown option ${flag}. Use --help.`);
    if (found.has(flag)) throw new Error(`Duplicate option ${flag}.`);
    if (flag === '--json') { found.set(flag, true); continue; }
    const value = args[++i];
    if (value === undefined || value.startsWith('--') || (!value && flag !== '--replay')) throw new Error(`${flag} needs a value.`);
    found.set(flag, value);
  }
  if (found.has('--replay') && found.has('--load')) throw new Error('Choose --replay or --load.');
  if (found.has('--json') && !found.has('--replay') && !found.has('--load')) throw new Error('--json needs --replay or --load.');
  if (found.has('--save') && !found.has('--replay')) throw new Error('--save needs --replay; use save FILE during play.');
  return found;
}
function writeSave(path, state) {
  writeFileSync(path, save(state), {flag: 'wx'});
}
function readSave(path) {
  return restore(readFileSync(path, 'utf8'));
}
async function play(initial) {
  let state = initial;
  const terminal = !!process.stdin.isTTY && !!process.stdout.isTTY;
  const input = createInterface({input: process.stdin, crlfDelay: Infinity});
  console.log('Eight bells. A blank ticket. A letter for the canal keeper.\nType map for every path, or help for commands. You can always undo.');
  console.log(look(state));
  const prompt = () => { if (terminal) process.stdout.write('\nnightjar> '); };
  prompt();
  try {
    for await (const raw of input) {
      const command = raw.trim();
      try {
        if (command === 'quit' || command === 'q') break;
        if (!command || command === 'look') console.log(look(state));
        else if (command === 'help') console.log(HELP);
        else if (command === 'map') console.log(MAP);
        else if (command === 'inventory') console.log(inventory(state));
        else if (command === 'hint') console.log(hint(state)?.message ?? 'This evening has ended. Undo or restart to explore another.');
        else if (command === 'undo') {
          const message = state.bell ? 'You turn back one bell.' : 'You are already at the beginning.';
          state = undo(state); console.log(message + '\n' + look(state));
        }
        else if (command === 'restart') { state = start(); console.log('Another evening begins.\n' + look(state)); }
        else if (command.startsWith('save ')) {
          const path = command.slice(5).trim();
          writeSave(path, state); console.log('Route saved.');
        } else if (command.startsWith('load ')) {
          const next = readSave(command.slice(5).trim());
          state = next; console.log('Route restored.\n' + look(state));
        } else {
          const menu = choices(state);
          const action = /^[1-9]\d*$/.test(command) ? menu[Number(command) - 1]?.id
            : menu.find(choice => choice.id === `go:${command}`)?.id ?? command;
          const next = step(state, action);
          state = next;
          console.log(event(action) + '\n\n' + look(state));
        }
      } catch (error) { console.log(`Could not do that: ${error.message}`); }
      prompt();
    }
  } finally { input.close(); }
  console.log('\nGood night. Your route was not automatically saved.');
}

try {
  const args = process.argv.slice(2);
  if (args.length === 1 && args[0] === '--help') console.log(HELP);
  else {
    const flags = options(args);
    let state = start();
    if (flags.has('--load')) state = readSave(flags.get('--load'));
    if (flags.has('--replay')) {
      const ids = flags.get('--replay') === '' ? [] : flags.get('--replay').split(',');
      // Validate the whole route before writing any output or save.
      state = replay(ids);
      if (flags.has('--save')) writeSave(flags.get('--save'), state);
      if (!flags.has('--json')) {
        console.log(look(start()));
        let frame = start();
        for (const action of ids) {
          frame = step(frame, action);
          console.log(`\n${event(action)}\n\n${look(frame)}`);
        }
      }
    }
    if (flags.has('--json')) console.log(JSON.stringify(state, null, 2));
    else if (!flags.has('--replay')) await play(state);
  }
} catch (error) { console.error(error.message); process.exitCode = 1; }
