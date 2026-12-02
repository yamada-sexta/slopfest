const states = new WeakSet(), plans = new WeakSet();
const actions = [[1,2],[1,3],[2,1],[2,3],[3,1],[3,2]];
function tuple(values, bounds, label) {
  if (!Array.isArray(values) || values.length !== 3 || Array.from(values).some((value,i) => !Number.isInteger(value) || value < 0 || value > bounds[i])) throw new Error(`${label} must contain three whole numbers within the jug capacities.`);
  return Object.freeze([...values]);
}
function check(state) { if (!states.has(state)) throw new Error('Make a set of jugs before pouring or planning.'); }
function seal(capacities, volumes) {
  const state = Object.freeze({ capacities, volumes: Object.freeze([...volumes]) });
  states.add(state); return state;
}
export function make(capacities = [8,5,3], volumes = undefined) {
  if (!Array.isArray(capacities) || capacities.length !== 3 || Array.from(capacities).some(value => !Number.isInteger(value) || value < 1 || value > 24)) throw new Error('Use three jug capacities from 1 to 24.');
  const caps = Object.freeze([...capacities]);
  const initial = tuple(volumes === undefined ? [caps[0],0,0] : volumes, caps, 'Starting volumes');
  return seal(caps, initial);
}
export function pour(state, source, target) {
  check(state);
  for (const jug of [source,target]) if (!Number.isInteger(jug) || jug < 1 || jug > 3) throw new Error('Choose jug numbers 1, 2, or 3.');
  if (source === target) throw new Error('Pour between two different jugs.');
  const amount = Math.min(state.volumes[source-1],state.capacities[target-1]-state.volumes[target-1]);
  if (!amount) throw new Error('That pour moves no water.');
  const volumes = [...state.volumes]; volumes[source-1] -= amount; volumes[target-1] += amount;
  return seal(state.capacities,volumes);
}
function leastTransfer(edges, count) {
  const outgoing = Array.from({length:count},()=>[]);
  for (const edge of edges) outgoing[edge.from].push(edge);
  const labels = Array(count).fill(null), settled = new Set();
  labels[0] = {cost:0,steps:0,word:'',parent:null};
  const before = (a,b) => !b || a.cost < b.cost || (a.cost === b.cost && (a.steps < b.steps || (a.steps === b.steps && a.word < b.word)));
  for (;;) {
    let at = -1;
    for (let i = 0; i < count; i++) if (!settled.has(i) && labels[i] && (at === -1 || before(labels[i],labels[at]))) at = i;
    if (at === -1) break;
    settled.add(at);
    for (const edge of outgoing[at]) {
      if (settled.has(edge.to)) continue;
      const candidate = {cost:labels[at].cost+edge.amount,steps:labels[at].steps+1,word:labels[at].word+edge.source+edge.target,
        parent:{previous:at,source:edge.source,target:edge.target,amount:edge.amount}};
      if (before(candidate,labels[edge.to])) labels[edge.to] = candidate;
    }
  }
  return labels.map(label=>label?.parent ?? null);
}
export function plan(state = make(), goal = [4,4,0], { strategy = 'pours' } = {}) {
  check(state);
  if (!['pours','water'].includes(strategy)) throw new Error('Choose pours or water as the planning strategy.');
  const wanted = tuple(goal,state.capacities,'Goal volumes');
  const queue = [state], parents = [null], edges = [], depths = [0], found = new Map([[state.volumes.join(','),0]]);
  for (let head = 0; head < queue.length; head++) for (const [source,target] of actions) {
    const at = queue[head];
    if (!at.volumes[source-1] || at.volumes[target-1] === at.capacities[target-1]) continue;
    const next = pour(at,source,target), key = next.volumes.join(',');
    const amount = at.volumes[source-1]-next.volumes[source-1];
    if (!found.has(key)) {
      found.set(key,queue.length); queue.push(next); depths.push(depths[head]+1);
      parents.push({ previous:head, source, target, amount });
    }
    edges.push(Object.freeze({from:head,to:found.get(key),source,target,amount}));
  }
  const destination = found.get(wanted.join(',')), reachable = destination !== undefined;
  const routeParents = strategy === 'water' && reachable ? leastTransfer(edges,queue.length) : parents;
  const moves = [], frames = [];
  if (reachable) {
    for (let at = destination;;) {
      frames.push(queue[at].volumes); const parent = routeParents[at]; if (!parent) break;
      moves.push(Object.freeze({source:parent.source,target:parent.target,amount:parent.amount})); at = parent.previous;
    }
    moves.reverse(); frames.reverse();
  }
  const receipt = Object.freeze({ capacities:state.capacities, start:state.volumes, goal:wanted,
    total:state.volumes.reduce((a,b)=>a+b,0), reachable, strategy,
    transferred:reachable?moves.reduce((sum,move)=>sum+move.amount,0):null,
    states:Object.freeze(queue.map((at,i)=>Object.freeze({volumes:at.volumes,depth:depths[i]}))), edges:Object.freeze(edges),
    moves:reachable?Object.freeze(moves):null, frames:Object.freeze(frames) });
  plans.add(receipt); return receipt;
}
export function toSVG(receipt, { maxFrames = 12 } = {}) {
  if (!plans.has(receipt) || !receipt.reachable) throw new Error('Plan a reachable split before drawing it.');
  if (!Number.isInteger(maxFrames) || maxFrames < 2 || maxFrames > 32) throw new Error('Diagram frame limit must be a whole number from 2 to 32.');
  const frames = receipt.frames.map((volumes,step)=>({volumes,step}));
  const omitted = Math.max(0,frames.length-maxFrames);
  const shown = omitted ? [...frames.slice(0,Math.ceil(maxFrames/2)),null,...frames.slice(-Math.floor(maxFrames/2))] : frames;
  const width = 640, height = 154 + shown.reduce((sum,frame)=>sum+(frame?166:32),0);
  const parts = [`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="title desc">`,
    `<title id="title">Decant ${receipt.strategy==='water'?'least-transfer':'fewest-pour'} route</title>`,
    `<desc id="desc">Capacities ${receipt.capacities.join(', ')}. Start ${receipt.start.join(', ')}, goal ${receipt.goal.join(', ')}. ${receipt.moves.length} pours, ${receipt.transferred} units transferred. Optimizes ${receipt.strategy==='water'?'total transfer, then pour count':'pour count'}. ${omitted} middle route frames omitted. Water height uses the same scale in all jugs.</desc>`,
    '<rect width="100%" height="100%" fill="#172b32"/><g font-family="monospace">',
    `<text x="24" y="32" font-size="20" fill="#f1e8d2">DECANT / ${receipt.moves.length} ${receipt.moves.length===1?'pour':'pours'} / ${receipt.strategy==='water'?'least transfer':'fewest pours'}</text>`,
    `<text x="24" y="57" font-size="14" fill="#b6ccca">[${receipt.start.join(', ')}] to [${receipt.goal.join(', ')}] / total ${receipt.total} / transferred ${receipt.transferred}</text>`,
    '<text x="24" y="80" font-size="12" fill="#b6ccca">Pour until the source empties or the destination fills.</text>'];
  let y = 100;
  const unit = 72/Math.max(...receipt.capacities);
  for (const frame of shown) {
    if (!frame) { parts.push(`<text x="24" y="${y+20}" font-size="13" fill="#b6ccca">... ${omitted} middle route frames omitted ...</text>`); y += 32; continue; }
    const move = receipt.moves[frame.step-1], final = frame.step === frames.length-1;
    parts.push(`<g data-step="${frame.step}"><text x="24" y="${y+18}" font-size="14" fill="#f1e8d2">${move?`${frame.step}: jug ${move.source} to ${move.target}, ${move.amount} ${move.amount===1?'unit':'units'}`:'Start'}</text>`);
    frame.volumes.forEach((volume,i)=>{
      const x = 110+i*180, baseline = y+120, top = baseline-receipt.capacities[i]*unit;
      parts.push(`<g data-jug="${i+1}" data-volume="${volume}"><text x="${x+40}" y="${y+38}" text-anchor="middle" font-size="13" fill="#b6ccca">Jug ${i+1}</text>`,
        `<rect x="${x+2}" y="${baseline-volume*unit}" width="76" height="${volume*unit}" fill="#80c5c3"/>`,
        `<path d="M${x} ${top}V${baseline}H${x+80}V${top}" fill="none" stroke="${final?'#edba83':'#afc7c6'}" stroke-width="2"/>`,
        `<text x="${x+40}" y="${baseline+24}" text-anchor="middle" font-size="16" fill="#f1e8d2">${volume} / ${receipt.capacities[i]}</text></g>`);
    });
    parts.push('</g>'); y += 166;
  }
  parts.push(`<text x="24" y="${height-24}" font-size="12" fill="#b6ccca">${receipt.strategy==='water'?'Least transfer':'Fewest pours'} / ${receipt.transferred} ${receipt.transferred===1?'unit':'units'} transferred / ${receipt.states.length} reachable ${receipt.states.length===1?'distribution':'distributions'}</text>`,'</g></svg>');
  return parts.join('\n');
}
