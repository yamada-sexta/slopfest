import {writeFileSync} from 'node:fs';
import {experiment} from './lab.mjs';
import {toSVG} from './core.mjs';

const help=`Crumble — a ledger of little avalanches
Usage: node crumble/cli.mjs [options]
  --size N         Odd board side, 5–41 (default 15)
  --bed N          Put 0–3 grains in every cell first (default 0)
  --drop X,Y,N     Add N grains at column X, row Y; repeat in arrival order
                   Coordinates start at 1 in the top-left corner
                   Default, if omitted: 256 grains at the center
  --order NAME     fifo or lifo ready-cell queue (default fifo)
  --json           Full final arrays, per-drop ledger, and order comparison
  --svg FILE       Save final board; refuses to overwrite an existing file
  --layer NAME     grains or work, only with --svg (default grains)
  --help           Show help on its own

Each avalanche settles completely before the next drop. The bed and all drops
share an 8,192-grain input budget. Edges drain; the board never wraps.
Both queue orders are also checked from the combined input. Their final cells,
odometers, and escape totals agree; queue visits need not agree.
  node crumble/cli.mjs --size 5 --bed 3 --drop 3,3,1
  node crumble/cli.mjs --drop 5,8,500 --drop 11,8,500 --json
  node crumble/cli.mjs --svg crumble-work.svg --layer work
Exit codes: 0 successful experiment, 1 invalid input or export failure.`;
try {
  const args=process.argv.slice(2);
  if (args.length===1 && args[0]==='--help') console.log(help);
  else {
    const options=new Map(),drops=[];
    for (let i=0;i<args.length;i++) {
      const flag=args[i];
      if (!['--size','--bed','--drop','--order','--json','--svg','--layer'].includes(flag)) throw new Error(`Unknown option ${flag}. Use --help.`);
      if (flag!=='--drop' && options.has(flag)) throw new Error(`Duplicate option ${flag}.`);
      if (flag==='--json') {options.set(flag,true);continue;}
      const value=args[++i];
      if (!value || value.startsWith('--')) throw new Error(`${flag} needs a value.`);
      if (flag==='--drop') {
        if (!/^\d+,\d+,\d+$/.test(value)) throw new Error('--drop needs X,Y,N as whole numbers.');
        const [x,y,grains]=value.split(',').map(Number);drops.push({x,y,grains});
      } else options.set(flag,value);
    }
    for (const flag of ['--size','--bed']) if (options.has(flag) && !/^\d+$/.test(options.get(flag))) throw new Error(`${flag} needs a whole number.`);
    if (options.has('--layer') && !options.has('--svg')) throw new Error('--layer needs --svg.');
    const layer=options.get('--layer')??'grains';
    if (!['grains','work'].includes(layer)) throw new Error('Choose grains or work as the drawing layer.');
    const result=experiment({size:options.has('--size')?Number(options.get('--size')):undefined,bed:options.has('--bed')?Number(options.get('--bed')):undefined,drops:drops.length?drops:undefined,order:options.get('--order')});
    if (options.has('--svg')) {
      const state={...result,cells:Uint32Array.from(result.cells),input:Uint32Array.from(result.input),odometer:Uint32Array.from(result.odometer)};
      writeFileSync(options.get('--svg'),toSVG(state,layer),{flag:'wx'});
    }
    if (options.has('--json')) console.log(JSON.stringify(result,null,2));
    else {
      console.log(`Crumble / ${result.size} x ${result.size} / bed ${result.bed} / ${result.order}`);
      console.log('Drop | column,row + grains | topplings | cells toppled | escaped | grains here');
      result.ledger.forEach((row,i)=>console.log(`${i+1} | ${row.x},${row.y} + ${row.grains} | ${row.topplings} | ${row.affected} | ${row.escaped} | ${row.grainsHere}`));
      console.log(`Total: ${result.added} in = ${result.grainsHere} here + ${result.escaped} escaped; ${result.topplings} topplings.`);
      console.log('Final heights (top row first):');
      for (let y=0;y<result.size;y++) console.log(result.cells.slice(y*result.size,(y+1)*result.size).join(' '));
      const c=result.comparison;
      console.log(`Combined-input FIFO/LIFO: cells ${c.sameCells?'agree':'DIFFER'}, odometer ${c.sameOdometer?'agrees':'DIFFERS'}, escape ${c.sameEscape?'agrees':'DIFFERS'}.`);
      console.log(`Queue visits: FIFO ${c.fifoVisits}, LIFO ${c.lifoVisits}; one visit can batch several topplings.`);
    }
  }
} catch(error) {console.error(error.message);process.exitCode=1;}
