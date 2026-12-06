import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {analyze,plan,planToSVG,toSVG} from '../core.mjs';

const outcomes=['L','B','R'];
const truths=n=>Array.from({length:n},(_,i)=>[{coin:i+1,kind:'heavy'},{coin:i+1,kind:'light'}]).flat();
const key=s=>s.coin+(s.kind==='heavy'?'+':'-');
// Weigh full masses. The planning engine uses signed membership masks instead.
function weigh(truth,left,right){
  const mass=pan=>pan.reduce((sum,id)=>sum+100+(id===truth.coin?(truth.kind==='heavy'?1:-1):0),0);
  const difference=mass(left)-mass(right);return difference>0?'L':difference<0?'R':'B';
}
function combinations(ids,k){
  if(k===0)return [[]];if(ids.length<k)return [];
  const [head,...tail]=ids;
  return [...combinations(tail,k-1).map(rest=>[head,...rest]),...combinations(tail,k)];
}
function questions(n){
  const ids=Array.from({length:n},(_,i)=>i+1),rows=[];
  for(let k=1;k<=n/2;k++)for(const left of combinations(ids,k))for(const right of combinations(ids.filter(id=>!left.includes(id)),k))if(left[0]<right[0])rows.push({left,right});
  return rows;
}
// Independent depth-feasibility oracle over explicit hypothesis lists. Search
// order is combination order, not the production minimax question ranking.
function oracle(n){
  const rows=questions(n),cache=new Map();
  function fits(candidates,depth){
    if(candidates.length<=1)return true;
    if(depth===0||candidates.length>3**depth)return false;
    const memoKey=candidates.map(key).join(',')+':'+depth;
    if(cache.has(memoKey))return cache.get(memoKey);
    for(const row of rows){
      const groups=outcomes.map(result=>candidates.filter(s=>weigh(s,row.left,row.right)===result));
      if(groups.some(group=>group.length===candidates.length||group.length>3**(depth-1)))continue;
      if(groups.every(group=>fits(group,depth-1))){cache.set(memoKey,true);return true;}
    }
    cache.set(memoKey,false);return false;
  }
  return fits;
}
function verify(report,candidates){
  let questionsCount=0,identified=0,impossible=0,serial=0;
  const leafKeys=[];
  function visit(node,expected){
    assert.equal(node.id,++serial);assert.equal(node.remaining,expected.length);
    if(!expected.length){impossible++;assert.equal(node.status,'impossible');assert.equal(node.depth,0);return 0;}
    if(expected.length===1){identified++;assert.equal(node.status,'identified');assert.deepEqual(node.suspect,expected[0]);leafKeys.push(key(node.suspect));assert.equal(node.depth,0);return 0;}
    questionsCount++;assert.equal(node.status,'weigh');
    assert.ok(node.left.length>0);assert.equal(node.left.length,node.right.length);
    assert.equal(new Set([...node.left,...node.right]).size,node.left.length*2);
    for(const id of [...node.left,...node.right])assert.ok(Number.isInteger(id)&&id>=1&&id<=report.coins);
    assert.ok(node.left[0]<node.right[0]);assert.deepEqual(node.branches.map(b=>b.result),outcomes);
    const depths=node.branches.map(branch=>{
      const group=expected.filter(s=>weigh(s,node.left,node.right)===branch.result);
      assert.ok(group.length<expected.length);return visit(branch.tree,group);
    });
    const depth=1+Math.max(...depths);assert.equal(node.depth,depth);return depth;
  }
  assert.equal(visit(report.tree,candidates),report.depth);
  assert.equal(report.weighings,questionsCount);assert.equal(report.identified,identified);assert.equal(report.impossible,impossible);
  assert.deepEqual(leafKeys.sort(),candidates.map(key).sort());assert.equal(report.optimal,true);
  let bound=0;while(3**bound<candidates.length)bound++;assert.equal(report.informationBound,bound);assert.ok(report.depth>=bound);
}

test('Complete plans identify every supported hidden state with exact physical branches and minimal fresh depth',()=>{
  let identified=0;
  for(let n=3;n<=9;n++){
    const candidates=truths(n),report=plan(analyze(n));verify(report,candidates);
    assert.equal(report.depth,n===3?2:3);
    if(n===4){assert.equal(report.informationBound,2);assert.equal(oracle(4)(candidates,2),false,'equal-pan constraints make the counting bound unattainable');}
    else assert.equal(report.depth,report.informationBound);
    for(const truth of candidates){
      let node=report.tree,steps=0;
      while(node.status==='weigh'){node=node.branches.find(b=>b.result===weigh(truth,node.left,node.right)).tree;steps++;}
      assert.equal(node.status,'identified');assert.deepEqual(node.suspect,truth);assert.ok(steps<=report.depth);identified++;
    }
  }
  assert.equal(identified,84);
});

test('All 321 first-observation cases reject contradictions or yield independently optimal plans',()=>{
  let checked=0,valid=0;
  for(let n=3;n<=6;n++){
    const fits=oracle(n);
    for(const row of questions(n))for(const result of outcomes){
      const history=[{...row,result}],expected=truths(n).filter(s=>weigh(s,row.left,row.right)===result);
      checked++;
      if(!expected.length){assert.throws(()=>analyze(n,history),/contradicts/);continue;}
      const report=plan(analyze(n,history));verify(report,expected);
      assert.ok(fits(expected,report.depth));if(report.depth)assert.equal(fits(expected,report.depth-1),false);
      valid++;
    }
  }
  assert.equal(checked,321);assert.equal(valid,308);
});

test('Conditional plans count only future weighings, retain cleared ballast and freeze authentic receipts',()=>{
  const first={left:[1],right:[2],result:'L'},receipt=analyze(3,[first]),report=plan(receipt);
  assert.equal(report.depth,1);assert.equal(report.identified,2);assert.equal(report.impossible,1);
  assert.ok([...report.tree.left,...report.tree.right].includes(3));assert.deepEqual(report.history,receipt.history);
  const done=plan(analyze(3,[first,{left:[1],right:[3],result:'B'}]));verify(done,[{coin:2,kind:'light'}]);assert.equal(done.depth,0);assert.equal(done.weighings,0);
  const repeated=plan(analyze(3,Array(32).fill(first)));assert.equal(repeated.depth,1);assert.equal(repeated.history.length,32);
  const visit=value=>{if(value&&typeof value==='object'){assert.ok(Object.isFrozen(value));Object.values(value).forEach(visit);}};visit(report);
  assert.throws(()=>report.tree.branches.pop());assert.throws(()=>{report.tree.left[0]=2;});
  for(const invalid of [null,{},JSON.parse(JSON.stringify(receipt)),report])assert.throws(()=>plan(invalid),/receipt from analyze/);
  for(const invalid of [null,{},receipt,JSON.parse(JSON.stringify(report))])assert.throws(()=>planToSVG(invalid),/receipt from plan/);
});

test('Plan SVGs include every numbered node, physical pan labels, impossible outcomes and solved roots without gaps',()=>{
  const first={left:[1],right:[2],result:'L'};
  for(const report of [plan(analyze(9)),plan(analyze(3,[first])),plan(analyze(3,[first,{left:[1],right:[3],result:'B'}]))]){
    const svg=planToSVG(report),ids=[...svg.matchAll(/data-node="(\d+)"/g)].map(match=>Number(match[1]));
    assert.deepEqual(ids,Array.from({length:report.weighings+report.identified+report.impossible},(_,i)=>i+1));
    assert.ok(svg.includes(`optimal worst case: ${report.depth} more weighing${report.depth===1?'':'s'}`));assert.match(svg,/All branches shown/);assert.match(svg,/average depth is not optimized/);
    assert.doesNotMatch(svg,/NaN|Infinity|undefined|omitted|script/);
    const walk=node=>{
      if(node.status==='weigh'){assert.ok(svg.includes(`[${node.left.join(', ')}] vs [${node.right.join(', ')}]`));node.branches.forEach(b=>walk(b.tree));}
      else if(node.status==='identified')assert.ok(svg.includes(`Coin ${node.suspect.coin} is ${node.suspect.kind}.`));
      else assert.match(svg,/Impossible under the recorded observations/);
    };walk(report.tree);
  }
});

const cli=fileURLToPath(new URL('../cli.mjs',import.meta.url));
const invoke=(...args)=>spawnSync(process.execPath,[cli,...args],{encoding:'utf8',timeout:15000});
test('CLI switches between one question and complete plans, emits exact JSON/SVGs and protects existing files',async()=>{
  const directory=await mkdtemp(join(tmpdir(),'telltale-plan-'));
  try{
    for(const extra of [[],['--weigh','1:2:L'],['--weigh','1:2:L','--weigh','1:3:B']]){
      const history=[];for(let i=0;i<extra.length;i+=2){const [a,b,result]=extra[i+1].split(':');history.push({left:[Number(a)],right:[Number(b)],result});}
      const report=plan(analyze(3,history)),file=join(directory,`plan-${history.length}.svg`);
      const result=invoke('--coins','3',...extra,'--plan','--json','--svg',file);assert.equal(result.status,0,result.stderr);
      assert.deepEqual(JSON.parse(result.stdout),report);assert.equal(await readFile(file,'utf8'),planToSVG(report));
    }
    const text=invoke('--coins','3','--plan');assert.equal(text.status,0,text.stderr);assert.match(text.stdout,/optimal worst case: 2 more weighings/);assert.match(text.stdout,/Impossible under the recorded observations/);
    const ordinary=invoke('--coins','3','--json');assert.deepEqual(JSON.parse(ordinary.stdout),analyze(3));
    const file=join(directory,'keep.svg');await writeFile(file,'keep');
    const failed=invoke('--plan','--svg',file,'--json');assert.equal(failed.status,1);assert.equal(failed.stdout,'');assert.equal(await readFile(file,'utf8'),'keep');
    const absent=join(directory,'absent.svg');const contradiction=invoke('--coins','3','--weigh','1:2:L','--weigh','1:2:B','--plan','--svg',absent);assert.equal(contradiction.status,1);assert.equal(contradiction.stdout,'');await assert.rejects(readFile(absent));
  }finally{await rm(directory,{recursive:true,force:true});}
});

test('Plan CLI rejects duplicate and stray plan values; next-question SVG remains unchanged',()=>{
  for(const args of [['--plan','--plan'],['--plan','yes'],['--plan','--help']]){
    const result=invoke(...args);assert.equal(result.status,1);assert.equal(result.stdout,'');assert.ok(result.stderr.trim());
  }
  const receipt=analyze(6);assert.match(toSVG(receipt),/next weighing only/);assert.match(invoke('--help').stdout,/minimum worst-case/);
});
