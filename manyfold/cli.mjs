import {readFileSync,writeFileSync} from 'node:fs';
import {compile,analyze,select,toSVG} from './core.mjs';
const help=`Manyfold — one word, many trees
Usage: node manyfold/cli.mjs [options]
  --program FILE    Grammar file (default: S -> SS | a)
  --word WORD       0–40 lowercase letters (default aaaaaa)
  --start SYMBOL    One uppercase start symbol (default S)
  --tree N          Zero-based exact decimal derivation index (default 0)
  --chart           Print every nonzero span count
  --json            Full chart and selected tree, using decimal count strings
  --svg FILE        Save selected tree; refuses to overwrite
  --help            Show help on its own

Rules have one uppercase head and alternatives of two uppercase symbols or one
lowercase terminal: S -> SS | a. Blank lines and # comments are allowed.
No unary or empty rules. Every referenced uppercase symbol must be defined.
Ordering: source alternatives, ascending split, left index, then right index.
  node manyfold/cli.mjs --word aaaa --tree 4
  node manyfold/cli.mjs --word aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa --json
Exit codes: 0 a tree exists, 2 no derivation (no SVG written), 1 invalid input/I/O.`;
const bracket=node=>node.terminal?`(${node.symbol} ${node.terminal})`:`(${node.symbol} ${node.children.map(bracket).join(' ')})`;
try{
  const args=process.argv.slice(2);
  if(args.length===1&&args[0]==='--help')console.log(help);
  else{
    const options=new Map();
    for(let i=0;i<args.length;i++){
      const flag=args[i];if(!['--program','--word','--start','--tree','--chart','--json','--svg'].includes(flag))throw new Error(`Unknown option ${flag}. Use --help.`);
      if(options.has(flag))throw new Error(`Duplicate option ${flag}.`);
      if(flag==='--chart'||flag==='--json'){options.set(flag,true);continue;}
      const value=args[++i];if(value===undefined||value.startsWith('--')||(flag!=='--word'&&!value))throw new Error(`${flag} needs a value.`);options.set(flag,value);
    }
    const index=options.get('--tree')??'0';if(!/^(0|[1-9][0-9]*)$/.test(index)||index.length>512)throw new Error('--tree needs a nonnegative decimal index without leading zeroes.');
    const source=options.has('--program')?readFileSync(options.get('--program'),'utf8'):'S -> SS | a';
    const report=analyze(compile(source,{start:options.get('--start')??'S'}),options.get('--word')??'aaaaaa');
    const chosen=report.count==='0'?null:select(report,index);
    if(chosen&&options.has('--svg'))writeFileSync(options.get('--svg'),toSVG(chosen),{flag:'wx'});
    if(options.has('--json'))console.log(JSON.stringify({analysis:report,selected:chosen},null,2));
    else{
      console.log(`Manyfold / start ${report.start} / word ${report.word||'(empty)'}`);
      console.log(`Derivations: ${report.count}`);
      if(chosen){console.log(`Selected index: ${chosen.index}`);console.log(bracket(chosen.tree));}
      else console.log('No derivation exists. No tree or SVG was produced.');
      if(options.has('--chart'))for(const cell of report.cells)console.log(`${cell.symbol} [${cell.from},${cell.to}): ${cell.count}`);
    }
    if(!chosen)process.exitCode=2;
  }
}catch(error){console.error(error.message);process.exitCode=1;}
