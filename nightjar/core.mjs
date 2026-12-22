// Nightjar is an authored eight-turn story, with an exact route-planning hint.
export const LAST_BELL = 8;
export const PLACES = Object.freeze({
  square: Object.freeze({
    name: 'Clock square',
    description: 'The clock keeps time above empty market stalls. A tram waits beyond the rooftops. Stamp your ticket at the archive, then board at the platform. Lighting your lantern and delivering the letter to THE CANAL KEEPER are optional errands.',
    exits: Object.freeze(['archive', 'workshop', 'canal', 'platform']),
  }),
  archive: Object.freeze({
    name: 'The archive',
    description: 'A clerk is putting the city to bed, one drawer at a time. The ticket stamp is still on the counter. A side door leads straight to the workshop.',
    exits: Object.freeze(['square', 'workshop']),
  }),
  workshop: Object.freeze({
    name: 'The lamplighter’s workshop',
    description: 'A little blue flame waits under a kettle. The lamplighter offers it to your lantern. Through the back gate you can hear the canal.',
    exits: Object.freeze(['square', 'archive', 'canal']),
  }),
  canal: Object.freeze({
    name: 'Canal steps',
    description: 'The keeper is reading a newspaper in the dark, mostly from memory. A letter needs light to be read. The towpath goes directly to the tram platform.',
    exits: Object.freeze(['square', 'workshop', 'platform']),
  }),
  platform: Object.freeze({
    name: 'The last platform',
    description: 'The conductor needs a stamped ticket. A small passenger watches your lantern, hoping for a bright window seat. Boarding takes one bell, including at bell eight.',
    exits: Object.freeze(['square', 'canal']),
  }),
});

export const MAP = `                     ARCHIVE ---- WORKSHOP
                        |        /   |
                        |       /    |
                     CLOCK SQUARE -- CANAL STEPS
                        |              |
                        +-- PLATFORM --+

Connections: square ↔ archive, workshop, canal, platform;
archive ↔ workshop; workshop ↔ canal; canal ↔ platform.
Every move, errand, wait, or boarding uses ONE bell. Look and hints are free.
Stamp at archive; light at workshop; deliver at canal; board at platform.
The letter needs a lit lantern. Only the stamped ticket is required to ride.`;

export const ENDINGS = Object.freeze({
  alone: Object.freeze({
    title: 'A seat in the dark', quality: 1,
    text: 'Your ticket clicks into the conductor’s punch. The tram carries you out of the city. The letter stays in your coat; the dark lantern reflects a window full of stars. You made it. There are other ways to make it, too.',
  }),
  company: Object.freeze({
    title: 'A bright window seat', quality: 2,
    text: 'Your lantern makes a little room of gold inside the tram. The small passenger sits beside you and names the hills as they pass. The letter is still in your coat, but the journey is no longer quite so quiet.',
  }),
  constellation: Object.freeze({
    title: 'A constellation of windows', quality: 3,
    text: 'You hang the keeper’s paper star beside your lantern. Across the canal, a light answers. Then another. The letter was an invitation: keep a window bright for anyone still finding their way home. As the tram leaves, the whole city looks like it is coming with you.',
  }),
  missed: Object.freeze({
    title: 'Tomorrow’s first tram', quality: 0,
    text: 'The eighth bell runs out of breath. Above the roofs, the last tram becomes a line of light and then a memory. The bakery opens early; its steps will do until morning. You can undo a bell, or begin another evening.',
  }),
});

const owned = new WeakSet();
function seal(data) {
  const state = Object.freeze({...data, actions: Object.freeze([...data.actions])});
  owned.add(state);
  return state;
}
function requireState(state) {
  if (!owned.has(state)) throw new Error('Use a Nightjar state from start, step, undo, or restore.');
}
export function start() {
  return seal({place: 'square', bell: 0, stamped: false, lit: false, delivered: false, ending: null, actions: []});
}

function actionsFor(state) {
  if (state.ending) return [];
  const actions = PLACES[state.place].exits.map(place => ({id: `go:${place}`, label: `Walk to ${PLACES[place].name}`}));
  if (state.place === 'archive' && !state.stamped) actions.push({id: 'stamp', label: 'Have your ticket stamped'});
  if (state.place === 'workshop' && !state.lit) actions.push({id: 'light', label: 'Light your lantern'});
  if (state.place === 'canal' && state.lit && !state.delivered) actions.push({id: 'deliver', label: 'Deliver the letter by lantern light'});
  if (state.place === 'platform' && state.stamped) actions.push({id: 'board', label: 'Board the last tram'});
  actions.push({id: 'wait', label: 'Listen to one bell'});
  return actions;
}
export function choices(state) {
  requireState(state);
  return Object.freeze(actionsFor(state).map(action => Object.freeze(action)));
}
function advance(state, action) {
  const next = {...state, bell: state.bell + 1};
  if (action.startsWith('go:')) next.place = action.slice(3);
  if (action === 'stamp') next.stamped = true;
  if (action === 'light') next.lit = true;
  if (action === 'deliver') next.delivered = true;
  // Boarding on bell eight succeeds; other eighth actions miss the tram.
  if (action === 'board') next.ending = next.delivered ? 'constellation' : next.lit ? 'company' : 'alone';
  else if (next.bell === LAST_BELL) next.ending = 'missed';
  return next;
}
export function step(state, action) {
  requireState(state);
  if (state.ending) throw new Error('This evening has ended. Undo or restart to try another path.');
  if (!actionsFor(state).some(choice => choice.id === action)) {
    if (action === 'board') throw new Error('Board at the platform with a stamped ticket. No bell used.');
    if (action === 'deliver') throw new Error('Deliver at the canal with a lit lantern and the letter. No bell used.');
    throw new Error('That action is not available here. Use look to see your choices. No bell used.');
  }
  return seal({...advance(state, action), actions: [...state.actions, action]});
}
export function replay(actions) {
  if (!Array.isArray(actions) || actions.length > LAST_BELL || Array.from(actions).some(action => typeof action !== 'string')) {
    throw new Error('A route must be an array of at most eight action IDs.');
  }
  return actions.reduce((state, action) => step(state, action), start());
}
export function undo(state) {
  requireState(state);
  return replay(state.actions.slice(0, -1));
}
export function save(state) {
  requireState(state);
  return JSON.stringify({format: 'nightjar', version: 1, actions: state.actions}, null, 2) + '\n';
}
export function restore(text) {
  if (typeof text !== 'string' || text.length > 8192) throw new Error('Save text must be at most 8192 characters.');
  let record;
  try { record = JSON.parse(text); } catch { throw new Error('Save text must be valid JSON.'); }
  if (!record || Array.isArray(record) || Object.keys(record).sort().join(',') !== 'actions,format,version' ||
      record.format !== 'nightjar' || record.version !== 1) throw new Error('Expected a Nightjar version 1 route save.');
  return replay(record.actions);
}

// States with the same inventory, location, and time have the same futures.
// Breadth-first order breaks quality ties by shortest route, then menu order.
function key(state) {
  return [state.place, state.bell, +state.stamped, +state.lit, +state.delivered, state.ending].join('/');
}
export function hint(state) {
  requireState(state);
  if (state.ending) return null;
  const queue = [{state, route: []}], seen = new Set([key(state)]);
  let best = null;
  for (let head = 0; head < queue.length; head++) {
    const item = queue[head];
    if (item.state.ending) {
      const quality = ENDINGS[item.state.ending].quality;
      if (!best || quality > best.quality) best = {...item, quality};
      continue;
    }
    for (const action of actionsFor(item.state)) {
      const next = advance(item.state, action.id), id = key(next);
      if (!seen.has(id)) {
        seen.add(id);
        queue.push({state: next, route: [...item.route, action.id]});
      }
    }
  }
  // A missed tram is not presented as a useful route. Undo is always available.
  return Object.freeze({
    ending: best.state.ending,
    route: Object.freeze(best.quality ? best.route : []),
    message: best.quality
      ? `Still within reach: ${ENDINGS[best.state.ending].title}. ${best.route.length} bell${best.route.length === 1 ? '' : 's'} needed; ${LAST_BELL - state.bell} left. Next: ${actionsFor(state).find(action => action.id === best.route[0]).label}.`
      : 'There is no time left to board from here. Undo a bell, or restart; looking costs nothing.',
  });
}
export function inventory(state) {
  requireState(state);
  return [state.stamped ? 'stamped ticket' : 'blank ticket', state.lit ? 'lit lantern' : 'dark lantern', state.delivered ? 'paper star from the keeper' : 'letter for the canal keeper'].join(' / ');
}
export function look(state) {
  requireState(state);
  const heading = `NIGHTJAR / bell ${state.bell} of ${LAST_BELL} / ${PLACES[state.place].name}`;
  if (state.ending) return `${heading}\n\n${ENDINGS[state.ending].title}\n${ENDINGS[state.ending].text}\n\nInventory: ${inventory(state)}\nUndo or restart to try another evening. Save, load, map, help, and quit still work.`;
  const detail = [];
  if (state.place === 'archive' && state.stamped) detail.push('The clerk nods at your stamped ticket.');
  if (state.place === 'workshop' && state.lit) detail.push('Your lantern is already burning steadily.');
  if (state.place === 'canal' && !state.lit) detail.push('Light your lantern at the workshop before delivering.');
  if (state.place === 'platform' && !state.stamped) detail.push('Stamp your ticket at the archive before boarding.');
  const description = state.place === 'canal' && state.lit
    ? state.delivered
      ? 'The keeper holds your letter near the lantern; a paper star rests in your palm. The towpath leads straight to the tram platform.'
      : 'Your lantern draws a gold circle around the keeper and their newspaper. The towpath leads straight to the tram platform.'
    : PLACES[state.place].description;
  return `${heading}\n\n${description}\n${detail.join('\n')}\nInventory: ${inventory(state)}\n\n${choices(state).map((action, i) => `  ${i + 1}. ${action.label} [${action.id}]`).join('\n')}\n\nEach listed action costs one bell. map / hint / undo / help / quit are free.`;
}
export function event(action) {
  if (action.startsWith('go:')) return `You walk to ${PLACES[action.slice(3)].name}.`;
  return {
    stamp: 'THUNK. The clerk stamps a small moon onto your ticket. “That will get you home.”',
    light: 'The lamplighter lends you a flame. “Bring it back in a window, sometime.”',
    deliver: 'By lantern light, the keeper reads the letter twice. “An invitation,” they say, and fold its envelope into a paper star for you.',
    board: 'You step aboard as the conductor lifts the little brass bell.',
    wait: 'For one bell, the city sounds like a shell held to your ear.',
  }[action];
}
