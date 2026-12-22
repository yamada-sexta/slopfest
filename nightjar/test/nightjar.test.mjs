import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, readFileSync, writeFileSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {start, step, replay, undo, save, restore, choices, hint, look, inventory, event, PLACES, ENDINGS, MAP} from '../core.mjs';

const golden = ['go:archive', 'stamp', 'go:workshop', 'light', 'go:canal', 'deliver', 'go:platform', 'board'];
const alone = ['go:archive', 'stamp', 'go:square', 'go:platform', 'board'];
const company = ['go:archive', 'stamp', 'go:workshop', 'light', 'go:square', 'go:platform', 'board'];
const cli = (...args) => spawnSync(process.execPath, ['nightjar/cli.mjs', ...args], {encoding: 'utf8', timeout: 10000});
const id = state => [state.place, state.bell, state.stamped, state.lit, state.delivered, state.ending].join('/');

// Independent model, deliberately written as plain rules rather than using
// engine choices, map exports, advance, or ending quality for expected values.
const roads = {
  square: ['archive', 'workshop', 'canal', 'platform'], archive: ['square', 'workshop'],
  workshop: ['square', 'archive', 'canal'], canal: ['square', 'workshop', 'platform'], platform: ['square', 'canal'],
};
function modelActions(s) {
  if (s.ending) return [];
  return [...roads[s.place].map(p => `go:${p}`),
    ...(s.place === 'archive' && !s.stamped ? ['stamp'] : []),
    ...(s.place === 'workshop' && !s.lit ? ['light'] : []),
    ...(s.place === 'canal' && s.lit && !s.delivered ? ['deliver'] : []),
    ...(s.place === 'platform' && s.stamped ? ['board'] : []), 'wait'];
}
function model(s, action) {
  const next = {...s, bell: s.bell + 1, actions: [...s.actions, action]};
  switch (action) {
    case 'stamp': next.stamped = true; break;
    case 'light': next.lit = true; break;
    case 'deliver': next.delivered = true; break;
    case 'board': next.ending = next.delivered ? 'constellation' : next.lit ? 'company' : 'alone'; break;
    case 'wait': break;
    default: next.place = action.substring(3);
  }
  if (next.bell >= 8 && !next.ending) next.ending = 'missed';
  return next;
}
function graph() {
  const all = [start()], seen = new Set([id(all[0])]);
  for (let i = 0; i < all.length; i++) {
    const state = all[i];
    for (const action of modelActions(state)) {
      const next = step(state, action);
      if (!seen.has(id(next))) { seen.add(id(next)); all.push(next); }
    }
  }
  return all;
}

// Work backward over the entire bounded story graph. This differs from the
// hint's forward BFS and checks every reachable inventory/location/time state.
function oracle(states) {
  const value = new Map(), quality = {missed: 0, alone: 1, company: 2, constellation: 3};
  for (const s of [...states].sort((a, b) => b.bell - a.bell)) {
    if (s.ending) { value.set(id(s), {quality: quality[s.ending], route: [], ending: s.ending}); continue; }
    let best;
    for (const action of modelActions(s)) {
      const future = value.get(id(model(s, action)));
      assert.ok(future);
      const route = [action, ...future.route];
      if (!best || future.quality > best.quality || (future.quality === best.quality && route.length < best.route.length)) {
        best = {...future, route};
      }
    }
    value.set(id(s), best);
  }
  return value;
}

test('eight bells, three rides, and a missed tram; final-bell boarding succeeds', () => {
  assert.equal(replay(alone).ending, 'alone');
  assert.equal(replay(company).ending, 'company');
  assert.equal(replay(golden).ending, 'constellation');
  assert.equal(replay(golden).bell, 8);
  const last = replay([...alone.slice(0, -1), 'wait', 'wait', 'wait']);
  assert.equal(last.bell, 7);
  assert.equal(step(last, 'board').ending, 'alone');
  assert.equal(step(last, 'wait').ending, 'missed');
  assert.equal(replay(Array(8).fill('wait')).ending, 'missed');
  assert.match(look(replay(golden)), /whole city looks like it is coming with you/);
  assert.match(inventory(replay(golden)), /paper star/);
  assert.equal(undo(replay(golden)).ending, null);
  assert.equal(step(undo(replay(golden)), 'wait').ending, 'missed');
});

test('every reachable state follows the independent map, inventory, deadline, and menu rules', () => {
  const states = graph();
  assert.equal(states.length, 159);
  let transitions = 0;
  for (const s of states) {
    const menu = choices(s).map(a => a.id);
    assert.deepEqual(menu, modelActions(s));
    assert.ok(s.bell >= 0 && s.bell <= 8);
    assert.equal(s.actions.length, s.bell);
    assert.deepEqual(replay(s.actions), s);
    for (const action of menu) {
      transitions++;
      const next = step(s, action);
      assert.deepEqual(next, model(s, action));
      assert.equal(typeof event(action), 'string');
    }
    if (s.ending) { assert.deepEqual(choices(s), []); assert.equal(hint(s), null); }
    else assert.match(look(s), /Each listed action costs one bell/);
    assert.match(look(s), new RegExp(`bell ${s.bell} of 8`));
  }
  assert.equal(transitions, 508);
  for (const [place, data] of Object.entries(PLACES)) assert.deepEqual(data.exits, roads[place]);
  assert.match(MAP, /Only the stamped ticket is required/);
  assert.deepEqual(Object.keys(ENDINGS).sort(), ['alone', 'company', 'constellation', 'missed']);
});

test('hints find the richest reachable ending, then shortest route, with menu-order ties', () => {
  const states = graph(), expected = oracle(states);
  for (const state of states.filter(s => !s.ending)) {
    const wanted = expected.get(id(state)), actual = hint(state);
    assert.equal(actual.ending, wanted.ending, id(state));
    assert.deepEqual(actual.route, wanted.quality ? wanted.route : [], id(state));
    if (actual.route.length) {
      const finish = actual.route.reduce(step, state);
      assert.equal(finish.ending, wanted.ending);
      assert.match(actual.message, /Next:/);
    } else assert.match(actual.message, /Undo/);
  }
  assert.deepEqual(hint(start()).route, golden);
  assert.equal(hint(step(start(), 'wait')).ending, 'company');
  assert.equal(hint(replay(['wait', 'wait', 'wait', 'wait', 'wait', 'wait', 'wait'])).ending, 'missed');
});

test('unavailable actions consume nothing; forged states and malformed routes are rejected', () => {
  const state = start(), before = save(state);
  for (const bad of ['board', 'deliver', 'stamp', 'light', 'go:moon', 'GO:archive', '', null, undefined, 3, {}]) assert.throws(() => step(state, bad));
  assert.equal(save(state), before);
  assert.throws(() => step(replay(golden), 'wait'), /ended/);
  for (const bad of [null, {}, {actions: []}, {...state}]) {
    for (const fn of [choices, hint, look, inventory, undo, save]) assert.throws(() => fn(bad), /Nightjar state/);
    assert.throws(() => step(bad, 'wait'), /Nightjar state/);
  }
  for (const bad of [null, {}, 'wait', Array(9).fill('wait'), [1], new Array(2), ['go:canal', 'deliver'], [...golden, 'wait']]) assert.throws(() => replay(bad));
  assert.throws(() => { state.bell = 7; }, TypeError);
  assert.throws(() => { state.actions.push('wait'); }, TypeError);
  assert.throws(() => { choices(state)[0].id = 'wait'; }, TypeError);
  assert.throws(() => { hint(state).route.pop(); }, TypeError);
  const route = [...golden], result = replay(route); route[0] = 'wait';
  assert.equal(result.actions[0], 'go:archive');
  assert.deepEqual(undo(start()), start());
});

test('versioned saves contain only action history, replay all states, and reject tampering', () => {
  for (const state of graph()) {
    assert.deepEqual(restore(save(state)), state);
    assert.deepEqual(Object.keys(JSON.parse(save(state))).sort(), ['actions', 'format', 'version']);
  }
  for (const bad of ['', 'null', '3', '[]', '{}', '{', 'x'.repeat(8193), null,
    '{"format":"nightjar","version":2,"actions":[]}',
    '{"format":"nightjar","version":1,"actions":["board"]}',
    '{"format":"nightjar","version":1,"actions":[],"bell":7}',
    '{"format":"other","version":1,"actions":[]}']) assert.throws(() => restore(bad));
});

test('CLI replays whole stories, prints JSON, validates before writing, and refuses overwrites', () => {
  const dir = mkdtempSync(join(tmpdir(), 'nightjar-test-'));
  try {
    const file = join(dir, 'a route.json');
    let result = cli('--replay', golden.join(','), '--json', '--save', file);
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(JSON.parse(result.stdout), replay(golden));
    assert.deepEqual(restore(readFileSync(file, 'utf8')), replay(golden));
    assert.equal(cli('--load', file, '--json').stdout, result.stdout);
    result = cli('--replay', alone.join(','));
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /THUNK/); assert.match(result.stdout, /A seat in the dark/);
    assert.equal(cli('--replay', Array(8).fill('wait').join(','), '--json').status, 0);
    assert.equal(cli('--replay', '', '--json').status, 0);
    const prior = readFileSync(file, 'utf8');
    assert.equal(cli('--replay', '', '--save', file).status, 1);
    assert.equal(readFileSync(file, 'utf8'), prior);
    const absent = join(dir, 'absent.json');
    result = cli('--replay', [...golden, 'wait'].join(','), '--save', absent);
    assert.equal(result.status, 1); assert.equal(result.stdout, '');
    assert.throws(() => readFileSync(absent));
    writeFileSync(file, '{}');
    assert.equal(cli('--load', file, '--json').status, 1);
    for (const args of [['--unknown'], ['--help', '--json'], ['--json'], ['--load'], ['--save', absent], ['--replay'], ['--replay', '', '--load', file], ['--json', '--json'], ['--replay', 'board']]) assert.equal(cli(...args).status, 1, args.join(' '));
    assert.match(cli('--help').stdout, /eight bells/i);
  } finally { rmSync(dir, {recursive: true, force: true}); }
});

test('interactive commands, numeric and named moves, EOF, undo, and failed loads preserve play', () => {
  const dir = mkdtempSync(join(tmpdir(), 'nightjar-play-'));
  try {
    const file = join(dir, 'route with spaces.json');
    const missing = join(dir, 'missing.json');
    const input = ['map', 'hint', 'undo', 'inventory', 'help', 'board', '1', 'stamp', `save ${file}`, 'canal', `load ${file}`, `load ${missing}`, 'inventory', 'undo', 'stamp', 'workshop', 'light', 'canal', 'deliver', 'platform', 'board', 'hint', 'undo', 'board', 'restart', 'look', 'quit', 'wait'].join('\n') + '\n';
    const result = spawnSync(process.execPath, ['nightjar/cli.mjs'], {input, encoding: 'utf8', timeout: 10000});
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /You are already at the beginning/);
    assert.match(result.stdout, /No bell used/);
    assert.match(result.stdout, /Route restored/);
    assert.match(result.stdout, /Could not do that:.*missing\.json/);
    assert.equal((result.stdout.match(/A constellation of windows/g) ?? []).length, 3); // initial hint plus two boardings
    assert.match(result.stdout, /Another evening begins/);
    assert.match(result.stdout, /Good night/);
    assert.deepEqual(restore(readFileSync(file, 'utf8')).actions, ['go:archive', 'stamp']);
    const eof = spawnSync(process.execPath, ['nightjar/cli.mjs'], {input: '', encoding: 'utf8', timeout: 10000});
    assert.equal(eof.status, 0); assert.match(eof.stdout, /not automatically saved/);
    assert.match(result.stdout, /bell 8 of 8/);
  } finally { rmSync(dir, {recursive: true, force: true}); }
});
