import {writeFileSync} from 'node:fs';
import {analyze,toSVG} from './core.mjs';
const help=`Telltale — one coin is telling on itself
Usage: node telltale/cli.mjs [options]
  --coins N          3–9 coins (default 6); exactly one is heavy or light
  --weigh A:B:R      Observation, repeat in chronological order
                     A/B are comma-separated coin IDs on equal nonempty pans
                     R is L (left heavier), B (balanced), or R (right heavier)
  --json             Full suspects, history and proposed outcome groups
  --svg FILE         Save proposed weighing; refuses to overwrite
  --help             Show help on its own

The scale is exact. Normal coins all have the same weight. Labels are
coin IDs 1 through N. Coins cleared by observations remain available as ballast.
The next weighing minimizes the largest remaining suspect group, then squared
group sizes, then coins weighed, then the numbered left and right pans.
This is a best next question, not a claim of a globally shortest decision tree.
  node telltale/cli.mjs --coins 3 --weigh 1:2:L
  node telltale/cli.mjs --coins 3 --weigh 1:2:L --weigh 1:3:B
Exit codes: 0 valid analysis (open or solved), 1 invalid input or export error.`;
try{
  const args=process.argv.slice(2);
  if(args.length===1&&args[0]==='--help')console.log(help);
  else{
    const options=new Map(),history=[];
    for(let i=0;i<args.length;i++){
      const flag=args[i];
      if(!['--coins','--weigh','--json','--svg'].includes(flag))throw new Error(`Unknown option ${flag}. Use --help.`);
      if(flag!=='--weigh'&&options.has(flag))throw new Error(`Duplicate option ${flag}.`);
      if(flag==='--json'){options.set(flag,true);continue;}
      const value=args[++i];if(!value||value.startsWith('--'))throw new Error(`${flag} needs a value.`);
      if(flag==='--weigh'){
        if(!/^\d+(,\d+)*:\d+(,\d+)*:[LBR]$/.test(value))throw new Error('--weigh needs LEFT:RIGHT:RESULT, for example 1,2:3,4:L.');
        const [left,right,result]=value.split(':');history.push({left:left.split(',').map(Number),right:right.split(',').map(Number),result});
      }else options.set(flag,value);
    }
    if(options.has('--coins')&&!/^\d+$/.test(options.get('--coins')))throw new Error('--coins needs a whole number.');
    const result=analyze(options.has('--coins')?Number(options.get('--coins')):undefined,history);
    if(options.has('--svg'))writeFileSync(options.get('--svg'),toSVG(result),{flag:'wx'});
    if(options.has('--json'))console.log(JSON.stringify(result,null,2));
    else{
      console.log(`Telltale / ${result.coins} coins / ${result.history.length} observations`);
      for(const [i,row] of result.history.entries())console.log(`${i+1}. [${row.left.join(', ')}] vs [${row.right.join(', ')}]: ${row.result}; ${row.remaining} suspect${row.remaining===1?' remains':'s remain'}.`);
      console.log('Suspects: '+result.candidates.map(s=>`${s.coin} ${s.kind}`).join(', '));
      console.log('Cleared coins: '+(result.normal.join(', ')||'none'));
      if(result.status==='solved')console.log(`Identified: coin ${result.candidates[0].coin} is ${result.candidates[0].kind}.`);
      else{
        const next=result.next;console.log(`Next: [${next.left.join(', ')}] LEFT vs [${next.right.join(', ')}] RIGHT.`);
        for(const branch of next.branches)console.log(`  ${branch.result}: ${branch.candidates.map(s=>`${s.coin} ${s.kind}`).join(', ')||'impossible under this model'}`);
        console.log(`Worst branch: ${next.worst} suspect${next.worst===1?'':'s'}. Checked ${result.considered} distinct equal-pan questions.`);
        console.log('Best next question only; no global shortest-tree claim.');
      }
    }
  }
}catch(error){console.error(error.message);process.exitCode=1;}
