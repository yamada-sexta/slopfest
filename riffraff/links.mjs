import { run } from './core.mjs';

function checked(input) {
  if (!input || typeof input !== 'object' || !Number.isInteger(input.size) || typeof input.word !== 'string') throw new Error('A table needs a deck size and an applied shuffle word.');
  const { size, word, card, target, partner = null, partnerTarget = null } = input;
  run(word, size); // Enforce the same deck and word limits as the table engine.
  const number = value => Number.isInteger(value) && value >= 1 && value <= size;
  if (!number(card) || !number(target)) throw new Error(`Choose cards and target positions from 1 to ${size}.`);
  if (partner === null) {
    if (partnerTarget !== null) throw new Error('A second target needs a second followed card.');
  } else {
    if (!number(partner) || !number(partnerTarget)) throw new Error(`Choose cards and target positions from 1 to ${size}.`);
    if (partner === card || partnerTarget === target) throw new Error('Choose two distinct cards and two distinct target positions.');
  }
  return Object.freeze({ size, word, card, target, partner, partnerTarget });
}

export function encodeTable(input) {
  const state = checked(input);
  const params = new URLSearchParams({ v: '1', n: String(state.size), w: state.word, c: String(state.card), t: String(state.target) });
  if (state.partner !== null) { params.set('p', String(state.partner)); params.set('q', String(state.partnerTarget)); }
  return '#' + params;
}

export function decodeTable(fragment) {
  if (typeof fragment !== 'string' || fragment.length > 512) throw new Error('Use a table fragment of at most 512 characters.');
  if (fragment === '' || fragment === '#') return null;
  const params = new URLSearchParams(fragment.startsWith('#') ? fragment.slice(1) : fragment);
  const allowed = new Set(['v','n','w','c','t','p','q']);
  for (const key of params.keys()) {
    if (!allowed.has(key) || params.getAll(key).length !== 1) throw new Error('Table links cannot have unknown or repeated fields.');
  }
  if (params.get('v') !== '1') throw new Error('This table link uses an unsupported version.');
  if (['n','w','c','t'].some(key => !params.has(key))) throw new Error('This table link is missing a field.');
  if (params.has('p') !== params.has('q')) throw new Error('A paired table needs both second-card fields.');
  const number = key => {
    const value = params.get(key);
    if (!/^[1-9][0-9]*$/.test(value)) throw new Error('Table numbers must be positive whole numbers, without leading zeros.');
    return Number(value);
  };
  return checked({ size: number('n'), word: params.get('w'), card: number('c'), target: number('t'),
    partner: params.has('p') ? number('p') : null, partnerTarget: params.has('q') ? number('q') : null });
}

export function tableURL(base, state) {
  const url = new URL(base);
  if (!['http:','https:'].includes(url.protocol)) throw new Error('Share table links from an HTTP or HTTPS page.');
  // Share only the page path and table data, never existing query or login data.
  url.username = ''; url.password = ''; url.search = ''; url.hash = encodeTable(state);
  return url.href;
}
