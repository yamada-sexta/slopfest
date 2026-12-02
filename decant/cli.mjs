import {writeFile} from 'node:fs/promises';
import {make,plan,toSVG} from './core.mjs';
const help = `Decant — a closed three-jug pouring lab
Usage: node decant/cli.mjs [options]
  --caps A,B,C   Three capacities from 1 to 24 (default 8,5,3)
  --start A,B,C  Starting volumes (default: first jug full, others empty)
  --goal A,B,C   Exact requested split (default 4,4,0)
  --strategy S   pours (fewest pours, default) or water (least transfer)
  --compare      Print both objectives; replaces --strategy and --svg
  --atlas        Also print every reachable distribution and minimum depth
  --json         Emit the full plan and reachable-state graph
  --svg FILE     Save a route diagram; never overwrite a file
  --help         Show this help on its own

Pour until the source is empty or the destination is full. No partial pours,
refills, drains, or added water. Jug numbers are 1, 2, 3. Shortest-route ties try
1 to 2, 1 to 3, 2 to 1, 2 to 3, 3 to 1, then 3 to 2.
Use commas without spaces. Custom capacities usually need a custom goal.
Water strategy minimizes total transferred units, then pour count, then the
same jug order. Water transferred counts a unit again each time it is poured.
Atlas depths always mean fewest pours, regardless of the route objective.
An unreachable goal writes no SVG. All input is validated before exporting.
Exit codes: 0 reachable, 2 unreachable, 1 invalid input or I/O failure.
  node decant/cli.mjs --caps 6,4,2 --goal 3,3,0 --atlas
  node decant/cli.mjs --caps 10,7,3 --start 6,4,0 --goal 5,5,0`;
function triple(value) {
  if (!/^(0|[1-9][0-9]*),(0|[1-9][0-9]*),(0|[1-9][0-9]*)$/.test(value)) throw new Error('Use three whole numbers separated by commas, without spaces or leading zeros.');
  return value.split(',').map(Number);
}
const quantity=(n,unit)=>`${n} ${unit}${n===1?'':'s'}`;
try {
  const args=process.argv.slice(2);
  if(args.length===1&&args[0]==='--help')console.log(help);
  else {
    const options=new Map();
    for(let i=0;i<args.length;i++){
      const flag=args[i];if(options.has(flag))throw new Error(`Duplicate option ${flag}.`);
      if(['--atlas','--json','--compare'].includes(flag)){options.set(flag,true);continue;}
      if(!['--caps','--start','--goal','--svg','--strategy'].includes(flag))throw new Error(`Unknown option ${flag}. Use --help.`);
      const value=args[++i];if(!value||value.startsWith('--'))throw new Error(`${flag} needs a value.`);
      options.set(flag,['--svg','--strategy'].includes(flag)?value:triple(value));
    }
    if(options.has('--compare')&&(options.has('--strategy')||options.has('--svg')))throw new Error('Use --compare on its own, or choose --strategy with --svg for one route.');
    const state=make(options.get('--caps'),options.get('--start'));
    const receipts=options.has('--compare')?['pours','water'].map(strategy=>plan(state,options.get('--goal'),{strategy}))
      :[plan(state,options.get('--goal'),{strategy:options.get('--strategy')??'pours'})];
    const receipt=receipts[0];
    if(options.has('--svg')&&receipt.reachable)await writeFile(options.get('--svg'),toSVG(receipt),{flag:'wx'});
    if(options.has('--json'))console.log(JSON.stringify(options.has('--compare')?{comparison:receipts}:receipt,null,2));
    else {
      for(const receipt of receipts){
        if(options.has('--compare'))console.log(`Objective: ${receipt.strategy==='water'?'least transferred water':'fewest pours'}`);
        console.log(`Decant · capacities ${receipt.capacities.join(' / ')} · ${quantity(receipt.total,'unit')} conserved`);
        console.log(`Start [${receipt.start.join(', ')}] · goal [${receipt.goal.join(', ')}]`);
        console.log(`${quantity(receipt.states.length,'reachable distribution')} checked.`);
        if(receipt.reachable){
          console.log(`${receipt.strategy==='water'?'Least-transfer route':'Shortest route'}: ${quantity(receipt.moves.length,'pour')}.`);
          console.log(`Total transferred: ${quantity(receipt.transferred,'unit')}.`);
          console.log(`  start  [${receipt.start.join(', ')}]`);
          receipt.moves.forEach((move,i)=>console.log(`  ${i+1}: ${move.source} to ${move.target}, ${quantity(move.amount,'unit')}  [${receipt.frames[i+1].join(', ')}]`));
          if(options.has('--svg'))console.log('Saved the SVG pouring route.');
        }else{
          console.log('Unreachable: every distribution available through full pours was checked.');
          if(receipt.goal.reduce((a,b)=>a+b,0)!==receipt.total)console.log('The requested split has a different total amount of water.');
          if(options.has('--svg'))console.log('No SVG written for an unreachable goal.');
        }
      }
      if(options.has('--atlas')){
        console.log('Reachable atlas (minimum number of pours):');
        for(const state of receipt.states)console.log(`  ${state.depth}: [${state.volumes.join(', ')}]`);
      }
    }
    if(receipts.some(receipt=>!receipt.reachable))process.exitCode=2;
  }
}catch(error){console.error(error.message);process.exitCode=1;}
