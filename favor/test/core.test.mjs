import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {setImmediate as tick} from 'node:timers/promises';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {analyze,toSVG,EXAMPLE} from '../core.mjs';

// Independent census: enumerate every base-n assignment, retain bijections,
// then ask each preferred alternative whether the other party would agree.
function oracle(left,right){
  const n=left.length,stable=[];
  for(let code=0;code<n**n;code++){
    let rest=code;const pairing=Array.from({length:n},()=>{const id=rest%n+1;rest=Math.floor(rest/n);return id;});
    if(new Set(pairing).size!==n)continue;
    const blocks=pairing.some((partner,i)=>left[i].slice(0,left[i].indexOf(partner)).some(id=>{
      const receiver=right[id-1],held=pairing.indexOf(id)+1;
      return receiver.slice(0,receiver.indexOf(held)).includes(i+1);
    }));
    if(!blocks)stable.push(pairing);
  }
  return stable.sort((a,b)=>a.join(',').localeCompare(b.join(',')));
}
function trace(report,run){
  const {n,left,right}=report,offers=Array.from({length:n},()=>[]);let matching=Array(n).fill(null);
  const sender=id=>run.proposing==='left'?matching[id-1]:matching.indexOf(id)+1||null;
  const holder=id=>run.proposing==='left'?matching.indexOf(id)+1||null:matching[id-1];
  for(const [index,row] of run.trace.entries()){
    assert.equal(row.step,index+1);assert.equal(row.from,Array.from({length:n},(_,i)=>i+1).find(id=>sender(id)===null));
    const prefs=(run.proposing==='left'?left:right)[row.from-1];assert.equal(row.to,prefs[offers[row.from-1].length]);offers[row.from-1].push(row.to);
    const old=holder(row.to),ranking=(run.proposing==='left'?right:left)[row.to-1];
    const accepted=old===null||ranking.slice(0,ranking.indexOf(old)).includes(row.from);
    assert.equal(row.accepted,accepted);assert.equal(row.displaced,accepted?old:null);
    if(accepted){if(run.proposing==='left'){if(old!==null)matching[old-1]=null;matching[row.from-1]=row.to;}else matching[row.to-1]=row.from;}
    assert.equal(row.heldBy,holder(row.to));assert.deepEqual(row.matching,matching);
  }
  assert.deepEqual(run.matching,matching);assert.equal(new Set(matching).size,n);assert.ok(!matching.includes(null));assert.ok(run.trace.length<=n*n);
}
function verify(report,expected){
  assert.deepEqual(report.stable,expected);assert.ok(expected.length>0);
  const factorial=n=>n<2?1:n*factorial(n-1);assert.equal(report.tested,factorial(report.n));
  const matrix=Array.from({length:report.n},()=>Array(report.n).fill(0));
  for(const row of expected)row.forEach((id,i)=>matrix[i][id-1]++);assert.deepEqual(report.pairCounts,matrix);
  for(let i=0;i<report.n;i++){
    assert.equal(matrix[i].reduce((a,b)=>a+b,0),expected.length);assert.equal(matrix.reduce((sum,row)=>sum+row[i],0),expected.length);
    const leftRanks=expected.map(row=>report.left[i].indexOf(row[i]));
    assert.equal(report.left[i].indexOf(report.leftRun.matching[i]),Math.min(...leftRanks));assert.equal(report.left[i].indexOf(report.rightRun.matching[i]),Math.max(...leftRanks));
    const rightRanks=expected.map(row=>report.right[i].indexOf(row.indexOf(i+1)+1));
    assert.equal(report.right[i].indexOf(report.rightRun.matching.indexOf(i+1)+1),Math.min(...rightRanks));assert.equal(report.right[i].indexOf(report.leftRun.matching.indexOf(i+1)+1),Math.max(...rightRanks));
  }
  const forced=[];matrix.forEach((row,i)=>row.forEach((count,j)=>{if(count===expected.length)forced.push({left:i+1,right:j+1});}));assert.deepEqual(report.forced,forced);
  assert.ok(expected.some(row=>row.join(',')===report.leftRun.matching.join(',')));assert.ok(expected.some(row=>row.join(',')===report.rightRun.matching.join(',')));
  trace(report,report.leftRun);trace(report,report.rightRun);
}
function permutations(ids){if(!ids.length)return [[]];return ids.flatMap((id,i)=>permutations(ids.filter((_,j)=>i!==j)).map(rest=>[id,...rest]));}

test('The four-person carousel has four stable outcomes and opposite proposer favorites; a singleton has one forced pair',()=>{
  const report=analyze();verify(report,[[1,2,3,4],[2,3,4,1],[3,4,1,2],[4,1,2,3]]);
  assert.deepEqual(report.leftRun.matching,[1,2,3,4]);assert.deepEqual(report.rightRun.matching,[4,1,2,3]);assert.deepEqual(report.forced,[]);
  const one=analyze({left:[[1]],right:[[1]]});verify(one,[[1]]);assert.deepEqual(one.forced,[{left:1,right:1}]);
});

test('All 46,672 strict preference profiles of sizes two and three match exhaustive blocking-pair checks and exact traces',async()=>{
  let checked=0;
  for(const n of [2,3]){
    const orders=permutations(Array.from({length:n},(_,i)=>i+1));
    for(let code=0;code<orders.length**(2*n);code++){
      let rest=code;const rows=Array.from({length:2*n},()=>{const row=orders[rest%orders.length];rest=Math.floor(rest/orders.length);return row;});
      const left=rows.slice(0,n),right=rows.slice(n);verify(analyze({left,right}),oracle(left,right));checked++;
      if(checked%256===0)await tick(); // Let parallel test workers and module loading make progress.
    }
  }
  assert.equal(checked,46672);
});

test('Thirty-two larger profiles through seven participants agree with an independent full assignment census',async()=>{
  let seed=68173;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed;};
  const order=n=>{const row=Array.from({length:n},(_,i)=>i+1);for(let i=n-1;i>0;i--){const j=random()%(i+1);[row[i],row[j]]=[row[j],row[i]];}return row;};
  for(let n=4;n<=7;n++)for(let trial=0;trial<8;trial++){
    const left=Array.from({length:n},()=>order(n)),right=Array.from({length:n},()=>order(n));verify(analyze({left,right}),oracle(left,right));await tick();
  }
});

test('Displaced proposers try again, rejected offers retain incumbents, and right traces still snapshot L-to-R mappings',()=>{
  const preferences={left:[[1,2,3],[1,2,3],[2,1,3]],right:[[2,1,3],[1,3,2],[3,2,1]]},report=analyze(preferences);verify(report,oracle(preferences.left,preferences.right));
  assert.deepEqual(report.leftRun.trace.map(row=>[row.from,row.to,row.accepted,row.displaced]),[[1,1,true,null],[2,1,true,1],[1,2,true,null],[3,2,false,null],[3,1,false,null],[3,3,true,null]]);
  assert.deepEqual(report.leftRun.trace[1].matching,[null,1,null]);assert.deepEqual(report.leftRun.matching,[2,1,3]);
});

test('Strict complete preference validation rejects sparse, tied and malformed rows; results own and freeze their data',()=>{
  for(const preferences of [null,{},[],{left:[],right:[]},{left:Array(8).fill([1]),right:Array(8).fill([1])},{left:[[1]],right:[]},{left:new Array(2),right:[[1,2],[2,1]]},{left:[[1,2],new Array(2)],right:[[1,2],[2,1]]},{left:[[1,1],[1,2]],right:[[1,2],[2,1]]},{left:[[1,3],[1,2]],right:[[1,2],[2,1]]},{left:[[1,2],[1,2]],right:[[1,2],[2]]},{left:[['1']],right:[[1]]},{left:[[1.5]],right:[[1]]}])assert.throws(()=>analyze(preferences));
  const input=structuredClone(EXAMPLE),saved=structuredClone(input),report=analyze(input);assert.deepEqual(input,saved);input.left[0].reverse();assert.deepEqual(report.left[0],saved.left[0]);
  const visit=value=>{if(value&&typeof value==='object'){assert.ok(Object.isFrozen(value));Object.values(value).forEach(visit);}};visit(report);
  assert.throws(()=>report.stable.pop());assert.throws(()=>{report.leftRun.trace[0].matching[0]=4;});assert.throws(()=>toSVG({...report}),/receipt/);
});

test('Partner-map SVGs show every pair, preference ranks, both proposer endpoints and exact stable occurrence counts',()=>{
  for(const report of [analyze(),analyze({left:[[1]],right:[[1]]}),analyze({left:Array.from({length:7},()=>[1,2,3,4,5,6,7]),right:Array.from({length:7},()=>[1,2,3,4,5,6,7])})]){
    const svg=toSVG(report),cells=[...svg.matchAll(/data-pair="(\d+):(\d+)"/g)];assert.equal(cells.length,report.n**2);
    assert.ok(svg.includes(`${report.stable.length} stable outcome${report.stable.length===1?'':'s'} / ${report.tested} complete pairings checked`));
    for(let i=0;i<report.n;i++)for(let j=0;j<report.n;j++)assert.ok(svg.includes(`L${i+1} and R${j+1}: ${report.pairCounts[i][j]} of ${report.stable.length} stable outcomes; left rank ${report.left[i].indexOf(j+1)+1}; right rank ${report.right[j].indexOf(i+1)+1}`));
    assert.equal((svg.match(/stroke="#efb77e"/g)??[]).length,report.n);assert.equal((svg.match(/stroke="#8dd1c5"/g)??[]).length,report.n);
    assert.doesNotMatch(svg,/NaN|Infinity|undefined|script/);
  }
});

const cli=fileURLToPath(new URL('../cli.mjs',import.meta.url));
const invoke=(...args)=>spawnSync(process.execPath,[cli,...args],{encoding:'utf8',timeout:10000});
test('CLI preference files, both traces, full census JSON and exact SVG bytes work with exclusive exports',async()=>{
  const directory=await mkdtemp(join(tmpdir(),'favor-'));
  try{
    const file=join(directory,'ranks.json'),svg=join(directory,'pairs.svg');await writeFile(file,JSON.stringify(EXAMPLE));
    const result=invoke('--preferences',file,'--propose','right','--trace','--all','--json','--svg',svg);assert.equal(result.status,0,result.stderr);
    const report=analyze();assert.deepEqual(JSON.parse(result.stdout),{...report,proposing:'right'});assert.equal(await readFile(svg,'utf8'),toSVG(report));
    for(const side of ['left','right']){const text=invoke('--propose',side,'--trace','--all');assert.equal(text.status,0,text.stderr);assert.match(text.stdout,/4 stable outcomes/);assert.ok(text.stdout.includes(`Offers from ${side}`));assert.match(text.stdout,/Snapshots always map L IDs to R IDs/);}
    await writeFile(svg,'keep');const failed=invoke('--svg',svg,'--json');assert.equal(failed.status,1);assert.equal(failed.stdout,'');assert.equal(await readFile(svg,'utf8'),'keep');
    const absent=join(directory,'absent.svg');await writeFile(file,'{"left":[]}');const invalid=invoke('--preferences',file,'--svg',absent);assert.equal(invalid.status,1);assert.equal(invalid.stdout,'');await assert.rejects(readFile(absent));
    await writeFile(file,'not json');assert.equal(invoke('--preferences',file).status,1);assert.equal(invoke('--preferences',join(directory,'missing')).status,1);
  }finally{await rm(directory,{recursive:true,force:true});}
});

test('CLI syntax rejects ambiguous flags and help explains the blocking-pair rule',()=>{
  assert.match(invoke('--help').stdout,/both prefer each other/);
  for(const args of [['--help','--json'],['--propose'],['--propose','both'],['--propose','left','--propose','right'],['--json','--json'],['--trace','yes'],['--wat'],['stray']]){
    const result=invoke(...args);assert.equal(result.status,1,args.join(' '));assert.equal(result.stdout,'');assert.ok(result.stderr.trim());
  }
});
