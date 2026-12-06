import {writeFileSync} from 'node:fs';
import {analyze,toSVG,plan,planToSVG} from './core.mjs';
const help=`Telltale — one coin is telling on itself
Usage: node telltale/cli.mjs [options]
  --coins N          3–9 coins (default 6); exactly one is heavy or light
  --weigh A:B:R      Observation, repeat in chronological order
                     A/B are comma-separated coin IDs on equal nonempty pans
                     R is L (left heavier), B (balanced), or R (right heavier)
  --plan             Build a complete optimal worst-case decision tree
  --json             Full analysis or, with --plan, complete tree
  --svg FILE         Save question or full plan; refuses to overwrite
  --help             Show help on its own

The scale is exact. Normal coins all have the same weight. Labels are
coin IDs 1 through N. Coins cleared by observations remain available as ballast.
The next weighing minimizes the largest remaining suspect group, then squared
group sizes, then coins weighed, then the numbered left and right pans.
The default is a best next question, not a claim of a globally shortest decision tree.
--plan instead proves the minimum worst-case number of remaining weighings.
It does not minimize average depth. All outcomes, including impossible ones, are shown.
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
      if(!['--coins','--weigh','--json','--svg','--plan'].includes(flag))throw new Error(`Unknown option ${flag}. Use --help.`);
      if(flag!=='--weigh'&&options.has(flag))throw new Error(`Duplicate option ${flag}.`);
      if(flag==='--json'||flag==='--plan'){options.set(flag,true);continue;}
      const value=args[++i];if(!value||value.startsWith('--'))throw new Error(`${flag} needs a value.`);
      if(flag==='--weigh'){
        if(!/^\d+(,\d+)*:\d+(,\d+)*:[LBR]$/.test(value))throw new Error('--weigh needs LEFT:RIGHT:RESULT, for example 1,2:3,4:L.');
        const [left,right,result]=value.split(':');history.push({left:left.split(',').map(Number),right:right.split(',').map(Number),result});
      }else options.set(flag,value);
    }
    if(options.has('--coins')&&!/^\d+$/.test(options.get('--coins')))throw new Error('--coins needs a whole number.');
    const result=analyze(options.has('--coins')?Number(options.get('--coins')):undefined,history);
    const complete=options.has('--plan')?plan(result):null;
    if(options.has('--svg'))writeFileSync(options.get('--svg'),complete?planToSVG(complete):toSVG(result),{flag:'wx'});
    if(options.has('--json'))console.log(JSON.stringify(complete??result,null,2));
    else if(complete){
      console.log(`Telltale / complete plan / optimal worst case: ${complete.depth} more weighing${complete.depth===1?'':'s'}`);
      console.log(`Starting suspects: ${complete.candidates.length}. Identified leaves: ${complete.identified}.`);
      console.log('L = left heavier; B = balanced; R = right heavier. Average depth is not optimized.');
      function print(node,level,incoming){
        const message=node.status==='weigh'?`[${node.left.join(', ')}] LEFT vs [${node.right.join(', ')}] RIGHT (${node.remaining} suspects)`:node.status==='identified'?`Coin ${node.suspect.coin} is ${node.suspect.kind}.`:'Impossible under the recorded observations.';
        console.log('  '.repeat(level)+incoming+': '+message);
        if(node.status==='weigh')for(const branch of node.branches)print(branch.tree,level+1,branch.result);
      }
      print(complete.tree,0,'START');
    }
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
