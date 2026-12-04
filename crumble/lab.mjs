import {create, pour, settle, inspect, compareOrders, LIMITS} from './core.mjs';

// Finish each avalanche before the next drop. Validate the whole experiment first.
export function experiment({size=15, bed=0, drops, order='fifo'}={}) {
  create(size);
  if (!Number.isInteger(bed) || bed<0 || bed>3) throw new RangeError('Choose a bed height from 0 to 3.');
  if (!['fifo','lifo'].includes(order)) throw new RangeError('Choose fifo or lifo toppling order.');
  if (drops===undefined) drops=[{x:(size+1)/2,y:(size+1)/2,grains:256}];
  if (!Array.isArray(drops) || drops.length>LIMITS.grains) throw new RangeError('Use a list of at most 8,192 drops.');
  let budget=bed*size*size;
  const checked=Array.from(drops, drop=>{
    if (!drop || !Number.isInteger(drop.x) || !Number.isInteger(drop.y) || drop.x<1 || drop.y<1 || drop.x>size || drop.y>size) throw new RangeError('Drop coordinates must be whole numbers inside the board (1-based).');
    if (!Number.isInteger(drop.grains) || drop.grains<1 || drop.grains>LIMITS.grains) throw new RangeError('Each drop needs 1–8,192 whole grains.');
    budget+=drop.grains;
    return {x:drop.x,y:drop.y,grains:drop.grains};
  });
  if (budget>LIMITS.grains) throw new RangeError('Bed and drops together can contain at most 8,192 grains.');
  let state=create(size,new Uint32Array(size*size).fill(bed));
  const ledger=[];
  for (const drop of checked) {
    const before=state, result=settle(pour(state,(drop.y-1)*size+drop.x-1,drop.grains),order);
    state=result.state;
    const work=state.odometer.map((count,i)=>count-before.odometer[i]);
    ledger.push({...drop,topplings:state.topplings-before.topplings,affected:work.reduce((count,n)=>count+(n>0),0),escaped:state.escaped-before.escaped,grainsHere:inspect(state).grains,visits:result.visits});
  }
  const stats=inspect(state);
  return {size,bed,order,added:state.added,grainsHere:stats.grains,escaped:state.escaped,topplings:state.topplings,cells:[...state.cells],input:[...state.input],odometer:[...state.odometer],ledger,comparison:compareOrders(state)};
}
