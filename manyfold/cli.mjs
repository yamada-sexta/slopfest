import {readFileSync,writeFileSync} from 'node:fs';
import {compile,analyze,select,toSVG,profile,profileToSVG} from './core.mjs';
const help=`Manyfold — one word, many trees
Usage: node manyfold/cli.mjs [options]
  --program FILE    Grammar file (default: S -> SS | a)
  --word WORD       0–40 lowercase letters (default aaaaaa)
  --start SYMBOL    One uppercase start symbol (default S)
  --tree N          Zero-based exact decimal derivation index (default 0)
  --profile         Census span frequencies and average rule uses over all trees
  --chart           Print every nonzero inside-span count
  --json            Full analysis with selected tree or, with --profile, census
  --svg FILE        Save selected tree or span census; refuses to overwrite
  --help            Show help on its own

Rules have one uppercase head and alternatives of two uppercase symbols or one
lowercase terminal: S -> SS | a. Blank lines and # comments are allowed.
No unary or empty rules. Every referenced uppercase symbol must be defined.
Ordering: source alternatives, ascending split, left index, then right index.
--profile replaces --tree. Census SVGs show at most 64 labeled spans, with an
explicit omission gap; text and JSON retain every participating span and rule.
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
      const flag=args[i];if(!['--program','--word','--start','--tree','--chart','--json','--svg','--profile'].includes(flag))throw new Error(`Unknown option ${flag}. Use --help.`);
      if(options.has(flag))throw new Error(`Duplicate option ${flag}.`);
      if(flag==='--chart'||flag==='--json'||flag==='--profile'){options.set(flag,true);continue;}
      const value=args[++i];if(value===undefined||value.startsWith('--')||(flag!=='--word'&&!value))throw new Error(`${flag} needs a value.`);options.set(flag,value);
    }
    if(options.has('--profile')&&options.has('--tree'))throw new Error('--profile replaces --tree.');
    const index=options.get('--tree')??'0';if(!/^(0|[1-9][0-9]*)$/.test(index)||index.length>512)throw new Error('--tree needs a nonnegative decimal index without leading zeroes.');
    const source=options.has('--program')?readFileSync(options.get('--program'),'utf8'):'S -> SS | a';
    const report=analyze(compile(source,{start:options.get('--start')??'S'}),options.get('--word')??'aaaaaa');
    const census=options.has('--profile')?profile(report):null;
    const chosen=report.count==='0'||census?null:select(report,index);
    if(report.count!=='0'&&options.has('--svg'))writeFileSync(options.get('--svg'),census?profileToSVG(census):toSVG(chosen),{flag:'wx'});
    if(options.has('--json'))console.log(JSON.stringify(census?{analysis:report,profile:census}:{analysis:report,selected:chosen},null,2));
    else{
      console.log(`Manyfold / start ${report.start} / word ${report.word||'(empty)'}`);
      console.log(`Derivations: ${report.count}`);
      if(report.count==='0')console.log('No derivation exists. No tree or SVG was produced.');
      else if(census){
        console.log('Labeled span | trees containing it | exact share | forced');
        for(const node of census.nodes)console.log(`${node.symbol} [${node.from},${node.to}) | ${node.trees} | ${node.share} | ${node.forced?'yes':'no'}`);
      }else{console.log(`Selected index: ${chosen.index}`);console.log(bracket(chosen.tree));}
      if(census){
        console.log('Production | uses across all trees | average uses per tree');
        for(const row of census.productions)console.log(`${row.head} -> ${row.body} | ${row.uses} | ${row.mean??'undefined (empty forest)'}`);
      }
      if(options.has('--chart'))for(const cell of report.cells)console.log(`${cell.symbol} [${cell.from},${cell.to}): ${cell.count}`);
    }
    if(report.count==='0')process.exitCode=2;
  }
}catch(error){console.error(error.message);process.exitCode=1;}
