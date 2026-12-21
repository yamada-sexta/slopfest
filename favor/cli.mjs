import {readFileSync,writeFileSync} from 'node:fs';
import {analyze,toSVG,repair,repairToSVG} from './core.mjs';
const help=`Favor — same ranks, different offers
Usage: node favor/cli.mjs [options]
  --preferences FILE  JSON with left and right arrays of ranked ID lists
                      Two equal groups, 1–7 members; strict complete preferences
  --propose SIDE      left or right for the text trace (default left)
  --repair IDS        Initial L-to-R pairing, e.g. 2,1,4,3; find fewest exchanges
  --trace             Print every offer or, with --repair, every repair frame
  --all               Print every stable pairing, in lexicographic order
  --json              Full census and traces, or census plus repair route
  --svg FILE          Save partner map or repair route; refuses to overwrite
  --help              Show this help on its own

IDs start at 1. Each row lists every ID on the other side, best first.
A stable pairing has no unpaired L/R duo who both prefer each other to their
assigned partners. A receiver always keeps its best offer so far. The lowest
numbered unmatched proposer moves next; nobody makes the same offer twice.
Repair exchanges the right partners of any two left IDs. It is arbitrary
reassignment, not a promise that each exchange improves both parties.
--repair replaces --propose. JSON includes the census and repair route.
  node favor/cli.mjs --trace
  node favor/cli.mjs --propose right --all
  node favor/cli.mjs --repair 2,1,4,3 --trace
Exit codes: 0 valid analysis, 1 invalid input or export failure.`;
const pairs=matching=>matching.map((id,i)=>`L${i+1}–R${id}`).join(', ');
try{
  const args=process.argv.slice(2);
  if(args.length===1&&args[0]==='--help')console.log(help);
  else{
    const options=new Map();
    for(let i=0;i<args.length;i++){
      const flag=args[i];if(!['--preferences','--propose','--trace','--all','--json','--svg','--repair'].includes(flag))throw new Error(`Unknown option ${flag}. Use --help.`);
      if(options.has(flag))throw new Error(`Duplicate option ${flag}.`);
      if(['--trace','--all','--json'].includes(flag)){options.set(flag,true);continue;}
      const value=args[++i];if(!value||value.startsWith('--'))throw new Error(`${flag} needs a value.`);options.set(flag,value);
    }
    if(options.has('--repair')&&options.has('--propose'))throw new Error('--repair replaces --propose.');
    const proposing=options.get('--propose')??'left';if(!['left','right'].includes(proposing))throw new Error('Choose left or right as the proposing side.');
    const preferences=options.has('--preferences')?JSON.parse(readFileSync(options.get('--preferences'),'utf8')):undefined;
    const report=analyze(preferences);
    let route=null;
    if(options.has('--repair')){const raw=options.get('--repair');if(!/^\d+(,\d+)*$/.test(raw))throw new Error('--repair needs a comma-separated list of right IDs.');route=repair(report,raw.split(',').map(Number));}
    if(options.has('--svg'))writeFileSync(options.get('--svg'),route?repairToSVG(route):toSVG(report),{flag:'wx'});
    if(options.has('--json'))console.log(JSON.stringify(route?{analysis:report,repair:route}:{...report,proposing},null,2));
    else{
      console.log(`Favor / ${report.n} per side / ${report.stable.length} stable outcome${report.stable.length===1?'':'s'}`);
      console.log(`Checked all ${report.tested} complete pairings.`);
      console.log(`Left proposes:  ${pairs(report.leftRun.matching)}`);console.log(`Right proposes: ${pairs(report.rightRun.matching)}`);
      console.log('Pairs present in every stable outcome: '+(report.forced.map(p=>`L${p.left}–R${p.right}`).join(', ')||'none'));
      if(options.has('--all'))report.stable.forEach((matching,i)=>console.log(`${i+1}. ${pairs(matching)}`));
      if(route){
        console.log(`Initial: ${pairs(route.initial)}`);
        console.log(`Fewest partner exchanges: ${route.minimumSwaps}. Nearest stable outcomes: ${route.nearest.length}.`);
        route.nearest.forEach((matching,i)=>console.log(`  Nearest ${i+1}: ${pairs(matching)}`));
        console.log('Arbitrary reassignment: exchanges need not improve both parties.');
        const frames=options.has('--trace')?route.frames:[route.frames[0],...route.frames.slice(-1).filter(frame=>frame.step!==0)];
        for(const frame of frames)console.log(`${frame.step}. ${frame.swap?`Exchange L${frame.swap[0]} / L${frame.swap[1]}`:'Given'}: ${pairs(frame.matching)} | blocking: ${frame.blocking.map(pair=>`L${pair.left}–R${pair.right}`).join(', ')||'none'}`);
      }else if(options.has('--trace')){
        const from=proposing==='left'?'L':'R',to=proposing==='left'?'R':'L',run=proposing==='left'?report.leftRun:report.rightRun;
        console.log(`Offers from ${proposing}; all pairs start empty. Snapshots always map L IDs to R IDs.`);
        for(const row of run.trace)console.log(`${row.step}. ${from}${row.from} offers to ${to}${row.to}: ${row.accepted?'accepted':'rejected'}${row.displaced===null?'':`, displaces ${from}${row.displaced}`} | [${row.matching.map(id=>id??'—').join(', ')}]`);
      }
    }
  }
}catch(error){console.error(error.message);process.exitCode=1;}
