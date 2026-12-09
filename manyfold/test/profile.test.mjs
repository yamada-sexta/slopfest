import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {compile,analyze,select,profile,profileToSVG,toSVG} from '../core.mjs';

// Independent exhaustive census: materialize every small tree, then walk its
// actual nodes and productions. No inside/outside multiplication is used here.
function forest(rules){
  const cache=new Map();
  function enumerate(symbol,word,from=0){
    const id=`${symbol}:${word}:${from}`;if(cache.has(id))return cache.get(id);
    const result=[];
    for(const body of rules[symbol]){
      if(body.length===1&&body===word)result.push({symbol,from,to:from+1,body,children:[]});
      if(body.length!==2)continue;
      for(let at=1;at<word.length;at++)for(const left of enumerate(body[0],word.slice(0,at),from))for(const right of enumerate(body[1],word.slice(at),from+at))result.push({symbol,from,to:from+word.length,body,children:[left,right]});
    }
    cache.set(id,result);return result;
  }
  return enumerate;
}
function fraction(n,d){
  let divisor=1n; // Trial divisors suffice for the deliberately small oracle.
  for(let i=1n;i<=d;i++)if(n%i===0n&&d%i===0n)divisor=i;
  return `${n/divisor}/${d/divisor}`;
}
function verify(report,rules,enumerate){
  const trees=enumerate(report.start,report.word),nodes=new Map(),uses=new Map();
  function walk(node){
    const id=`${node.symbol}:${node.from}:${node.to}`,rule=node.symbol+':'+node.body;
    nodes.set(id,(nodes.get(id)??0n)+1n);uses.set(rule,(uses.get(rule)??0n)+1n);node.children.forEach(walk);
  }
  trees.forEach(walk);const total=BigInt(trees.length),expected=[];
  for(let length=1;length<=report.word.length;length++)for(let from=0;from+length<=report.word.length;from++)for(const symbol of Object.keys(rules).sort()){
    const count=nodes.get(`${symbol}:${from}:${from+length}`);if(count)expected.push({symbol,from,to:from+length,trees:String(count),share:fraction(count,total),forced:count===total});
  }
  assert.equal(report.count,String(total));assert.deepEqual(report.nodes,expected);
  for(const row of report.productions){const n=uses.get(row.head+':'+row.body)??0n;assert.equal(row.uses,String(n));assert.equal(row.mean,total?fraction(n,total):null);}
}
const fixtures=[
  {source:'S -> SS | a',rules:{S:['SS','a']}},
  {source:'S -> AB | BA\nA -> a\nB -> a',rules:{S:['AB','BA'],A:['a'],B:['a']}},
  {source:'S -> AB | BA | SS\nA -> a\nB -> b',rules:{S:['AB','BA','SS'],A:['a'],B:['b']}},
  {source:'S -> AB | CD\nA -> AA | a\nB -> BB | b\nC -> a\nD -> BB | b\nE -> EE | a',rules:{S:['AB','CD'],A:['AA','a'],B:['BB','b'],C:['a'],D:['BB','b'],E:['EE','a']}}
];
test('Every span frequency and production mean on 508 small fixture words matches an explicit whole-forest census',()=>{
  let checked=0;
  for(const {source,rules} of fixtures){
    const program=compile(source),enumerate=forest(rules);
    for(let length=0;length<=6;length++)for(let bits=0;bits<2**length;bits++){
      const word=Array.from({length},(_,i)=>bits&(1<<i)?'b':'a').join('');verify(profile(analyze(program,word)),rules,enumerate);checked++;
    }
  }
  assert.equal(checked,508);
});

test('Forced labeled spans differ from unique subtrees, while inside-only and unused rules disappear from the census',()=>{
  const simple=profile(analyze(compile('S -> SS | a'),'aaaa'));
  assert.deepEqual(simple.nodes.find(n=>n.from===0&&n.to===2),{symbol:'S',from:0,to:2,trees:'2',share:'2/5',forced:false});
  assert.equal(simple.nodes.filter(n=>n.forced).length,5);assert.equal(simple.nodes.at(-1).forced,true);assert.equal(simple.count,'5','a forced root can have multiple subtrees');
  assert.deepEqual(simple.productions,[{head:'S',body:'SS',uses:'15',mean:'3/1'},{head:'S',body:'a',uses:'20',mean:'4/1'}]);
  const labeled=profile(analyze(compile('S -> AB | BA\nA -> a\nB -> a'),'aa'));
  assert.equal(labeled.nodes.filter(n=>n.forced).length,1);assert.ok(labeled.nodes.filter(n=>n.to-n.from===1).every(n=>n.share==='1/2'));
  const receipt=analyze(compile('S -> AB\nA -> a\nB -> b\nC -> CC | a'),'ab'),census=profile(receipt);
  assert.ok(receipt.cells.some(c=>c.symbol==='C'));assert.ok(census.nodes.every(n=>n.symbol!=='C'));assert.ok(census.productions.filter(p=>p.head==='C').every(p=>p.uses==='0'&&p.mean==='0/1'));
  const alternate=profile(analyze(compile('S -> a\nT -> AB\nA -> a\nB -> b',{start:'T'}),'ab'));assert.equal(alternate.start,'T');assert.deepEqual(alternate.nodes.map(n=>n.symbol),['A','B','T']);assert.equal(alternate.productions[0].mean,'0/1');
});

test('Forty-letter forests preserve enormous counts and conservation across all node and production occurrences',()=>{
  const report=profile(analyze(compile('S -> SS | a'),'a'.repeat(40))),total=BigInt(report.count);
  assert.equal(report.nodes.length,820);assert.equal(report.nodes.filter(n=>n.forced).length,41);assert.ok(total>BigInt(Number.MAX_SAFE_INTEGER));
  assert.equal(report.nodes.reduce((sum,n)=>sum+BigInt(n.trees),0n),79n*total);
  assert.equal(report.productions.reduce((sum,p)=>sum+BigInt(p.uses),0n),79n*total);
  assert.deepEqual(report.productions.map(p=>p.mean),['39/1','40/1']);
  for(const node of report.nodes)assert.ok(BigInt(node.trees)>0n&&BigInt(node.trees)<=total);
  const root=report.nodes.at(-1);assert.equal(root.trees,String(total));assert.equal(root.share,'1/1');
});

test('Empty forests have no frequencies and undefined rule averages; profile results are immutable and authenticated',()=>{
  const receipt=analyze(compile('S -> a'),'b'),report=profile(receipt);
  assert.deepEqual(report.nodes,[]);assert.deepEqual(report.productions,[{head:'S',body:'a',uses:'0',mean:null}]);assert.throws(()=>profileToSVG(report),/no forest/);
  const census=profile(analyze(compile('S -> SS | a'),'aaaa'));
  const visit=value=>{if(value&&typeof value==='object'){assert.ok(Object.isFrozen(value));Object.values(value).forEach(visit);}};visit(census);
  assert.throws(()=>census.nodes.pop());assert.throws(()=>{census.productions[0].uses='0';});
  for(const fake of [null,{},JSON.parse(JSON.stringify(receipt)),census])assert.throws(()=>profile(fake),/receipt from analyze/);
  for(const fake of [null,{},receipt,JSON.parse(JSON.stringify(census))])assert.throws(()=>profileToSVG(fake),/receipt from profile/);
});

test('Span SVGs show exact span geometry, forced marks, tooltip fractions, and explicit first/last omission gaps',()=>{
  const report=profile(analyze(compile('S -> SS | a'),'a'.repeat(40)));
  for(const maxRows of [2,5,64,128]){
    const svg=profileToSVG(report,{maxRows}),spans=[...svg.matchAll(/data-span="([A-Z]):(\d+):(\d+)"/g)].map(m=>`${m[1]}:${m[2]}:${m[3]}`);
    const first=Math.ceil(maxRows/2),last=Math.floor(maxRows/2),expected=[...report.nodes.slice(0,first),...report.nodes.slice(-last)].map(n=>`${n.symbol}:${n.from}:${n.to}`);
    assert.deepEqual(spans,expected);assert.ok(svg.includes(`${820-maxRows} labeled spans omitted`));assert.match(svg,/820 participating labeled spans \/ 41 forced/);assert.match(svg,/exact share 1\/1/);assert.match(svg,/100% \/ forced/);
    assert.doesNotMatch(svg,/NaN|Infinity|undefined|script/);
  }
  const small=profile(analyze(compile('S -> SS | a'),'aaaa')),svg=profileToSVG(small);
  assert.equal((svg.match(/data-span=/g)??[]).length,10);assert.doesNotMatch(svg,/labeled spans omitted/);assert.match(svg,/exact share 2\/5/);assert.match(svg,/≈40.00%/);
  const rects=[...svg.matchAll(/<rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="20"/g)];assert.equal(rects.length,10);
  rects.forEach((rect,i)=>{assert.equal(Number(rect[1]),154+small.nodes[i].from*140.5);assert.equal(Number(rect[3]),(small.nodes[i].to-small.nodes[i].from)*140.5);});
  for(const maxRows of [0,1,129,2.5,NaN,'64'])assert.throws(()=>profileToSVG(report,{maxRows}));
});

const cli=fileURLToPath(new URL('../cli.mjs',import.meta.url));
const invoke=(...args)=>spawnSync(process.execPath,[cli,...args],{encoding:'utf8',timeout:10000});
test('CLI profile receipts, text, and SVGs are exact; default selected-tree output remains available',async()=>{
  const directory=await mkdtemp(join(tmpdir(),'manyfold-profile-'));
  try{
    const path=join(directory,'census.svg'),result=invoke('--word','aaaa','--profile','--json','--svg',path);assert.equal(result.status,0,result.stderr);
    const receipt=analyze(compile('S -> SS | a'),'aaaa'),census=profile(receipt);
    assert.deepEqual(JSON.parse(result.stdout),{analysis:receipt,profile:census});assert.equal(await readFile(path,'utf8'),profileToSVG(census));
    const text=invoke('--word','aaaa','--profile','--chart');assert.equal(text.status,0,text.stderr);assert.match(text.stdout,/S \[0,2\) \| 2 \| 2\/5 \| no/);assert.match(text.stdout,/S -> SS \| 15 \| 3\/1/);assert.match(text.stdout,/S \[0,4\): 5/);
    const ordinary=invoke('--word','aaaa','--tree','4','--json');assert.deepEqual(JSON.parse(ordinary.stdout),{analysis:receipt,selected:select(receipt,'4')});assert.match(toSVG(select(receipt)),/Selected index: 0/);
    await writeFile(path,'keep');const failed=invoke('--profile','--svg',path,'--json');assert.equal(failed.status,1);assert.equal(failed.stdout,'');assert.equal(await readFile(path,'utf8'),'keep');
    const empty=invoke('--word','b','--profile','--json','--svg',path);assert.equal(empty.status,2);assert.equal(JSON.parse(empty.stdout).profile.productions[0].mean,null);assert.equal(await readFile(path,'utf8'),'keep');
    const absent=join(directory,'absent.svg');assert.equal(invoke('--word','','--profile','--svg',absent).status,2);await assert.rejects(readFile(absent));
  }finally{await rm(directory,{recursive:true,force:true});}
});

test('CLI profile syntax rejects ambiguous modes before export',()=>{
  assert.match(invoke('--help').stdout,/Census SVGs show at most 64/);
  for(const args of [['--profile','--profile'],['--profile','--tree','0'],['--tree','1','--profile'],['--profile','yes']]){
    const result=invoke(...args);assert.equal(result.status,1);assert.equal(result.stdout,'');assert.ok(result.stderr.trim());
  }
});
