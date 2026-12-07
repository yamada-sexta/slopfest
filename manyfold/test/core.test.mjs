import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {compile,analyze,select,toSVG} from '../core.mjs';

// A deliberately literal forest enumerator. It builds every small derivation
// as bracket text instead of multiplying chart counts or unranking blocks.
function oracle(rules){
  const cache=new Map();
  function trees(head,word){
    const key=head+':'+word;if(cache.has(key))return cache.get(key);
    const found=[];
    for(const body of rules[head]){
      if(body===word&&body.length===1)found.push(`(${head} ${word})`);
      if(body.length!==2)continue;
      for(let at=1;at<word.length;at++)for(const left of trees(body[0],word.slice(0,at)))for(const right of trees(body[1],word.slice(at)))found.push(`(${head} ${left} ${right})`);
    }
    cache.set(key,found);return found;
  }
  return trees;
}
const bracket=node=>node.terminal?`(${node.symbol} ${node.terminal})`:`(${node.symbol} ${node.children.map(bracket).join(' ')})`;
function verifyTree(selected,rules){
  let nodes=0,leaves=0;
  function walk(node){
    nodes++;assert.ok(node.from>=0&&node.to<=selected.word.length&&node.from<node.to);
    if(node.terminal){leaves++;assert.equal(node.to,node.from+1);assert.equal(node.terminal,selected.word[node.from]);assert.ok(rules[node.symbol].includes(node.terminal));assert.deepEqual(node.children,[]);return node.terminal;}
    assert.equal(node.children.length,2);const [left,right]=node.children;
    assert.ok(rules[node.symbol].includes(left.symbol+right.symbol));assert.equal(left.from,node.from);assert.equal(left.to,right.from);assert.equal(right.to,node.to);
    return walk(left)+walk(right);
  }
  assert.equal(selected.tree.symbol,selected.start);assert.equal(selected.tree.from,0);assert.equal(selected.tree.to,selected.word.length);
  assert.equal(walk(selected.tree),selected.word);assert.equal(leaves,selected.word.length);assert.equal(nodes,2*leaves-1);
}
const fixtures=[
  {source:'S -> SS | a',rules:{S:['SS','a']}},
  {source:'S -> AB | BA\nA -> a\nB -> a',rules:{S:['AB','BA'],A:['a'],B:['a']}},
  {source:'S -> AB | BA | SS\nA -> a\nB -> b',rules:{S:['AB','BA','SS'],A:['a'],B:['b']}},
  {source:'S -> AB | CD\nA -> AA | a\nB -> BB | b\nC -> a\nD -> BB | b',rules:{S:['AB','CD'],A:['AA','a'],B:['BB','b'],C:['a'],D:['BB','b']}}
];
test('Every chart cell and every indexed tree on 508 small fixture words match a literal forest enumerator',()=>{
  let words=0,trees=0;
  for(const {source,rules} of fixtures){
    const program=compile(source),enumerate=oracle(rules);
    for(let length=0;length<=6;length++)for(let bits=0;bits<2**length;bits++){
      const word=Array.from({length},(_,i)=>bits&(1<<i)?'b':'a').join(''),expected=enumerate('S',word),report=analyze(program,word);
      assert.equal(report.count,String(expected.length));const cells=[];
      for(let span=1;span<=length;span++)for(let from=0;from+span<=length;from++)for(const symbol of Object.keys(rules).sort()){
        const n=enumerate(symbol,word.slice(from,from+span)).length;if(n)cells.push({symbol,from,to:from+span,count:String(n)});
      }
      assert.deepEqual(report.cells,cells);assert.equal(new Set(expected).size,expected.length);
      for(let index=0;index<expected.length;index++){
        const chosen=select(report,BigInt(index));assert.equal(bracket(chosen.tree),expected[index]);verifyTree(chosen,rules);trees++;
      }
      if(!expected.length)assert.throws(()=>select(report));words++;
    }
  }
  assert.equal(words,508);assert.ok(trees>100);
});

function binomial(n,k){let value=1n;for(let i=1;i<=k;i++)value=value*BigInt(n-k+i)/BigInt(i);return value;}
test('Forty-letter ambiguity and enormous indices stay exact without enumerating the forest',()=>{
  const program=compile('S -> SS | a');
  for(let length=1;length<=40;length++){
    const report=analyze(program,'a'.repeat(length)),m=length-1,expected=binomial(2*m,m)/BigInt(m+1);
    assert.equal(report.count,String(expected));
    for(const rank of new Set([0n,expected/2n,expected-1n])){
      const chosen=select(report,String(rank));assert.equal(chosen.index,String(rank));verifyTree(chosen,{S:['SS','a']});
    }
  }
  const report=analyze(program,'a'.repeat(40));assert.ok(BigInt(report.count)>BigInt(Number.MAX_SAFE_INTEGER));
  let first=select(report).tree,last=select(report,BigInt(report.count)-1n).tree;
  while(!first.terminal){assert.equal(first.children[0].to-first.children[0].from,1);first=first.children[1];}
  while(!last.terminal){assert.equal(last.children[1].to-last.children[1].from,1);last=last.children[0];}
  assert.throws(()=>select(report,report.count));
});

test('Source order, custom start, comments and unproductive recursion have explicit meanings',()=>{
  const program=compile('# greeting\r\n S -> BA | AB # swapped\r\nA -> a\nB -> a\n');
  assert.deepEqual(program,{start:'S',rules:[{head:'S',body:'BA'},{head:'S',body:'AB'},{head:'A',body:'a'},{head:'B',body:'a'}]});
  const report=analyze(program,'aa');assert.equal(report.count,'2');assert.match(bracket(select(report).tree),/^\(S \(B a\) \(A a\)\)$/);
  assert.equal(analyze(compile('S -> a\nT -> TT | b',{start:'T'}),'bbb').count,'2');
  assert.equal(analyze(compile('S -> SS'),'aaaa').count,'0');assert.equal(analyze(compile('S -> a'),'').count,'0');
});

test('Grammar, word and rank bounds reject invalid or forged data; owned receipts are deeply frozen',()=>{
  for(const source of ['',null,'x'.repeat(4097),'s -> a','S => a','S -> A','S -> aa','S -> -','S -> ','S -> SS |','S -> SS | a | a','S -> AB\nA -> a','S -> <script>'])assert.throws(()=>compile(source));
  assert.throws(()=>compile('S -> a\nS -> a'),/Line 2/);assert.throws(()=>compile('S -> a',{start:'T'}));assert.throws(()=>compile('S -> a',{start:'SS'}));
  const huge=Array.from({length:129},(_,i)=>`S -> ${String.fromCharCode(65+Math.floor(i/26))}${String.fromCharCode(65+i%26)}`).join('\n');assert.throws(()=>compile(huge),/128/);
  const program=compile('S -> SS | a'),report=analyze(program,'aaaa'),chosen=select(report,'4');
  for(const word of [null,[],1,'A','a b','a'.repeat(41),'💧'])assert.throws(()=>analyze(program,word));
  for(const index of [-1,1,1.5,NaN,'-1','01','1.0','1e2',' 1','5','9'.repeat(513)])assert.throws(()=>select(report,index));
  const visit=value=>{if(value&&typeof value==='object'){assert.ok(Object.isFrozen(value));Object.values(value).forEach(visit);}};visit(program);visit(report);visit(chosen);
  assert.throws(()=>{program.rules[0].body='a';});assert.throws(()=>report.cells.pop());assert.throws(()=>chosen.tree.children.pop());
  assert.throws(()=>analyze({...program},'a'));assert.throws(()=>select({...report}));assert.throws(()=>toSVG({...chosen}));assert.throws(()=>toSVG(report));
});

test('SVG geometry shows every actual node and leaf at its word position, including tall forty-letter trees',()=>{
  for(const length of [1,4,40]){
    const report=analyze(compile('S -> SS | a'),'a'.repeat(length));
    for(const rank of [0n,BigInt(report.count)/2n,BigInt(report.count)-1n]){
      const chosen=select(report,rank),svg=toSVG(chosen),leaves=[...svg.matchAll(/data-leaf="(\d+)" x="([\d.]+)"/g)];
      assert.equal((svg.match(/data-node=/g)??[]).length,2*length-1);assert.equal(leaves.length,length);
      leaves.forEach((leaf,i)=>{assert.equal(Number(leaf[1]),i);assert.equal(Number(leaf[2]),44+40*i);});
      assert.ok(svg.includes(`Derivations: ${report.count}`));assert.ok(svg.includes(`Selected index: ${rank} (zero-based)`));assert.doesNotMatch(svg,/NaN|Infinity|undefined|script|omitted/);
    }
  }
});

const cli=fileURLToPath(new URL('../cli.mjs',import.meta.url));
const invoke=(...args)=>spawnSync(process.execPath,[cli,...args],{encoding:'utf8',timeout:10000});
test('CLI files, chart, exact receipts, selected SVG and exclusive export errors reflect actual parsing',async()=>{
  const directory=await mkdtemp(join(tmpdir(),'manyfold-'));
  try{
    const file=join(directory,'grammar.cfg'),svg=join(directory,'tree.svg');await writeFile(file,'T -> AB | BA\nA -> a\nB -> a');
    const result=invoke('--program',file,'--start','T','--word','aa','--tree','1','--json','--svg',svg);assert.equal(result.status,0,result.stderr);
    const report=analyze(compile(await readFile(file,'utf8'),{start:'T'}),'aa'),selected=select(report,'1');
    assert.deepEqual(JSON.parse(result.stdout),{analysis:report,selected});assert.equal(await readFile(svg,'utf8'),toSVG(selected));
    const text=invoke('--word','aaaa','--tree','4','--chart');assert.equal(text.status,0,text.stderr);assert.match(text.stdout,/Derivations: 5/);assert.match(text.stdout,/S \[0,4\): 5/);
    await writeFile(svg,'keep');const failed=invoke('--svg',svg,'--json');assert.equal(failed.status,1);assert.equal(failed.stdout,'');assert.equal(await readFile(svg,'utf8'),'keep');
    const absent=join(directory,'absent.svg');const outOfRange=invoke('--word','a','--tree','1','--svg',absent);assert.equal(outOfRange.status,1);assert.equal(outOfRange.stdout,'');await assert.rejects(readFile(absent));
    for(const word of ['','b']){
      const empty=invoke('--word',word,'--tree','99','--svg',absent,'--json');assert.equal(empty.status,2);assert.equal(JSON.parse(empty.stdout).analysis.count,'0');assert.equal(JSON.parse(empty.stdout).selected,null);await assert.rejects(readFile(absent));
    }
    assert.equal(invoke('--program',join(directory,'missing')).status,1);
  }finally{await rm(directory,{recursive:true,force:true});}
});

test('CLI syntax validates rank even without a parse, and help documents tree ordering',()=>{
  assert.match(invoke('--help').stdout,/left index, then right index/);
  for(const args of [['--help','--json'],['--word'],['--tree'],['--word','a','--word','b'],['--json','--json'],['--wat'],['stray'],['--tree','-1'],['--tree','01'],['--word','b','--tree','1.0']]){
    const result=invoke(...args);assert.equal(result.status,1,args.join(' '));assert.equal(result.stdout,'');assert.ok(result.stderr.trim());
  }
});
