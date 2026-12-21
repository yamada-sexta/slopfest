import test from 'node:test';
import assert from 'node:assert/strict';
import {setImmediate as tick} from 'node:timers/promises';
import {spawnSync} from 'node:child_process';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {analyze,repair,repairToSVG,toSVG} from '../core.mjs';
const encode=row=>row.join(',');
function permutations(ids){if(!ids.length)return [[]];return ids.flatMap((id,i)=>permutations(ids.filter((_,j)=>i!==j)).map(rest=>[id,...rest]));}
// Independent distance certificate: a transposition can increase the relative
// permutation's cycle count by at most one; splitting cycles attains n-cycles.
function distance(from,to){
  const perm=from.map(id=>to.indexOf(id)),seen=new Set();let cycles=0;
  for(let i=0;i<perm.length;i++)if(!seen.has(i)){cycles++;for(let at=i;!seen.has(at);at=perm[at])seen.add(at);}
  return from.length-cycles;
}
function blocking(report,matching){
  const result=[];
  for(let i=0;i<report.n;i++)for(let j=0;j<report.n;j++){
    const l=report.left[i],r=report.right[j],incumbent=matching.indexOf(j+1)+1;
    if(l.slice(0,l.indexOf(matching[i])).includes(j+1)&&r.slice(0,r.indexOf(incumbent)).includes(i+1))result.push({left:i+1,right:j+1});
  }
  return result;
}
function verify(report,start){
  const result=repair(report,start),scores=report.stable.map(goal=>distance(start,goal)),minimum=Math.min(...scores);
  const nearest=report.stable.filter((_,i)=>scores[i]===minimum);
  assert.deepEqual(result.nearest,nearest);assert.equal(result.minimumSwaps,minimum);assert.equal(result.frames.length,minimum+1);assert.deepEqual(result.initial,start);
  assert.deepEqual(result.left,report.left);assert.deepEqual(result.right,report.right);
  let current=[...start];
  for(const [step,frame] of result.frames.entries()){
    assert.equal(frame.step,step);
    if(!step)assert.equal(frame.swap,null);
    else{
      // Greedily choose the earliest exchange that lowers the independently
      // computed distance to the goal set. This specifies the entire tie word.
      let expected=null,next=null;
      outer:for(let a=0;a<report.n;a++)for(let b=a+1;b<report.n;b++){
        const candidate=[...current];[candidate[a],candidate[b]]=[candidate[b],candidate[a]];
        if(Math.min(...report.stable.map(goal=>distance(candidate,goal)))===minimum-step){expected=[a+1,b+1];next=candidate;break outer;}
      }
      assert.deepEqual(frame.swap,expected);current=next;
    }
    assert.deepEqual(frame.matching,current);assert.deepEqual(frame.blocking,blocking(report,current));
  }
  assert.ok(nearest.some(row=>encode(row)===encode(current)));assert.deepEqual(result.frames.at(-1).blocking,[]);
  const factorial=n=>n<2?1:n*factorial(n-1);assert.ok(result.visited>=result.frames.length&&result.visited<=factorial(report.n));
  if(!minimum)assert.equal(result.visited,1);
  return result;
}

test('Every start through five participants across 60 profiles matches cycle-distance minima, nearest goals and lexical shortest routes',async()=>{
  let seed=7937,checked=0;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed;};
  const shuffle=row=>{row=[...row];for(let i=row.length-1;i>0;i--){const j=random()%(i+1);[row[i],row[j]]=[row[j],row[i]];}return row;};
  for(let n=1;n<=5;n++){
    const ids=Array.from({length:n},(_,i)=>i+1),starts=permutations(ids);
    for(let trial=0;trial<12;trial++){
      const report=analyze({left:ids.map(()=>shuffle(ids)),right:ids.map(()=>shuffle(ids))});
      for(const start of starts){verify(report,start);checked++;if(checked%64===0)await tick();}
    }
  }
  assert.equal(checked,1836);
});

test('Larger repair searches through seven participants agree with cycle counts, including a full 5040-state search',async()=>{
  let seed=9301;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed;};
  const order=n=>{const ids=Array.from({length:n},(_,i)=>i+1);for(let i=n-1;i>0;i--){const j=random()%(i+1);[ids[i],ids[j]]=[ids[j],ids[i]];}return ids;};
  let checked=0;
  for(const n of [6,7])for(let trial=0;trial<4;trial++){
    const report=analyze({left:Array.from({length:n},()=>order(n)),right:Array.from({length:n},()=>order(n))});
    for(let start=0;start<8;start++){verify(report,order(n));checked++;await tick();}
  }
  assert.equal(checked,64);
  const ordered=Array.from({length:7},()=>[1,2,3,4,5,6,7]),report=analyze({left:ordered,right:ordered}),result=verify(report,[2,3,4,5,6,7,1]);
  assert.equal(result.minimumSwaps,6);assert.equal(result.visited,5040);assert.deepEqual(result.frames[1].swap,[1,2]);
  assert.equal(result.frames[1].matching[0],3,'a shortest reassignment may worsen a participant’s rank');
});

test('Every equally near stable destination is retained while the chosen route follows exchange-word order',()=>{
  const report=analyze(),result=verify(report,[2,1,4,3]);
  assert.equal(result.minimumSwaps,1);assert.deepEqual(result.nearest,[[2,3,4,1],[4,1,2,3]]);
  assert.deepEqual(result.frames[1].swap,[1,3]);assert.deepEqual(result.frames[1].matching,result.nearest[1]);
  const stable=verify(report,[3,4,1,2]);assert.equal(stable.minimumSwaps,0);assert.deepEqual(stable.nearest,[[3,4,1,2]]);
});

test('Repair validation and ownership preserve input pairings and authenticate frozen route receipts',()=>{
  const report=analyze(),pairing=[2,1,4,3],before=[...pairing],result=repair(report,pairing);
  assert.deepEqual(pairing,before);pairing[0]=4;assert.deepEqual(result.initial,before);
  for(const bad of [null,{},[],[1,2,3],[1,1,3,4],[0,2,3,4],[1,2,3,5],[1.5,2,3,4],['1',2,3,4],new Array(4)])assert.throws(()=>repair(report,bad));
  for(const bad of [null,{},JSON.parse(JSON.stringify(report)),result])assert.throws(()=>repair(bad,[1,2,3,4]),/receipt from analyze/);
  const visit=value=>{if(value&&typeof value==='object'){assert.ok(Object.isFrozen(value));Object.values(value).forEach(visit);}};visit(result);
  assert.throws(()=>result.frames.pop());assert.throws(()=>{result.frames[0].matching[0]=3;});assert.throws(()=>repairToSVG({...result}),/receipt from repair/);assert.throws(()=>repairToSVG(report),/receipt from repair/);
});

test('Repair SVGs include every reassignment and blocking duo, plus zero-exchange and six-exchange endpoints',()=>{
  const ids=Array.from({length:7},()=>[1,2,3,4,5,6,7]);
  for(const result of [repair(analyze(),[2,1,4,3]),repair(analyze({left:[[1]],right:[[1]]}),[1]),repair(analyze({left:ids,right:ids}),[2,3,4,5,6,7,1])]){
    const svg=repairToSVG(result),steps=[...svg.matchAll(/data-step="(\d+)"/g)].map(m=>Number(m[1]));
    assert.deepEqual(steps,result.frames.map(f=>f.step));assert.ok(svg.includes(`${result.minimumSwaps} partner exchange${result.minimumSwaps===1?'':'s'}`));assert.match(svg,/All steps and blocking duos shown/);
    for(const frame of result.frames){assert.ok(svg.includes(frame.matching.map((id,i)=>`L${i+1}–R${id}`).join('  ')));for(const pair of frame.blocking)assert.ok(svg.includes(`L${pair.left}–R${pair.right}`));}
    assert.doesNotMatch(svg,/NaN|Infinity|undefined|omitted|script/);
  }
});

const cli=fileURLToPath(new URL('../cli.mjs',import.meta.url));
const invoke=(...args)=>spawnSync(process.execPath,[cli,...args],{encoding:'utf8',timeout:10000});
test('CLI repair text, full JSON and SVG exports reflect the route and protect files on errors',async()=>{
  const directory=await mkdtemp(join(tmpdir(),'favor-repair-'));
  try{
    const file=join(directory,'route.svg'),report=analyze(),route=repair(report,[2,1,4,3]);
    const result=invoke('--repair','2,1,4,3','--trace','--json','--svg',file);assert.equal(result.status,0,result.stderr);assert.deepEqual(JSON.parse(result.stdout),{analysis:report,repair:route});assert.equal(await readFile(file,'utf8'),repairToSVG(route));
    const text=invoke('--repair','2,1,4,3','--trace','--all');assert.equal(text.status,0,text.stderr);assert.match(text.stdout,/Fewest partner exchanges: 1. Nearest stable outcomes: 2/);assert.match(text.stdout,/Exchange L1 \/ L3/);assert.match(text.stdout,/blocking: none/);
    const stable=invoke('--repair','1,2,3,4','--trace');assert.equal(stable.status,0,stable.stderr);assert.match(stable.stdout,/Fewest partner exchanges: 0/);assert.equal((stable.stdout.match(/0\. Given/g)??[]).length,1);
    await writeFile(file,'keep');const failed=invoke('--repair','2,1,4,3','--json','--svg',file);assert.equal(failed.status,1);assert.equal(failed.stdout,'');assert.equal(await readFile(file,'utf8'),'keep');
    const absent=join(directory,'absent.svg');const invalid=invoke('--repair','1,1,3,4','--svg',absent);assert.equal(invalid.status,1);assert.equal(invalid.stdout,'');await assert.rejects(readFile(absent));
    const ordinary=invoke('--json');assert.deepEqual(JSON.parse(ordinary.stdout),{...report,proposing:'left'});assert.match(toSVG(report),/stable partner map/);
  }finally{await rm(directory,{recursive:true,force:true});}
});

test('CLI rejects ambiguous repair/proposal modes and malformed assignments',()=>{
  assert.match(invoke('--help').stdout,/arbitrary/);
  for(const args of [['--repair'],['--repair','1,2,3,4','--repair','1,2,3,4'],['--repair','1,2,3,4','--propose','left'],['--repair','1,2'],['--repair','1,2,3,5'],['--repair','1,2,3,4.0'],['--repair','1 2 3 4'],['--repair','1,2,3,-4']]){
    const result=invoke(...args);assert.equal(result.status,1,args.join(' '));assert.equal(result.stdout,'');assert.ok(result.stderr.trim());
  }
});
