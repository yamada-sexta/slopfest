import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {make,pour,plan,toSVG} from '../core.mjs';

// Physical oracle: transfer one token at a time, not an arithmetic minimum.
function transfer(caps,volumes,source,target){
  const next=[...volumes];let amount=0;
  while(next[source]>0&&next[target]<caps[target]){next[source]--;next[target]++;amount++;}
  return {next,amount};
}
function atlas(caps,start){
  const queue=[{volumes:[...start],depth:0,word:[]}],seen=new Map([[JSON.stringify(start),0]]),edges=[];
  for(let head=0;head<queue.length;head++)for(let source=0;source<3;source++)for(let target=0;target<3;target++){
    if(source===target)continue;
    const {next,amount}=transfer(caps,queue[head].volumes,source,target);if(!amount)continue;
    const key=JSON.stringify(next);
    if(!seen.has(key)){seen.set(key,queue.length);queue.push({volumes:next,depth:queue[head].depth+1,word:[...queue[head].word,{source:source+1,target:target+1,amount}]});}
    edges.push({from:head,to:seen.get(key),source:source+1,target:target+1,amount});
  }
  return {queue,seen,edges};
}
function witness(receipt){
  assert.equal(receipt.frames.length,receipt.moves.length+1);
  assert.deepEqual(receipt.frames[0],receipt.start);
  receipt.moves.forEach((move,i)=>{
    const physical=transfer(receipt.capacities,receipt.frames[i],move.source-1,move.target-1);
    assert.equal(physical.amount,move.amount);assert.ok(move.amount>0);assert.deepEqual(physical.next,receipt.frames[i+1]);
    assert.equal(physical.next.reduce((a,b)=>a+b,0),receipt.total);
    assert.ok(physical.next[move.source-1]===0||physical.next[move.target-1]===receipt.capacities[move.target-1]);
  });
  assert.deepEqual(receipt.frames.at(-1),receipt.goal);
}

test('All 19683 small-capacity goals agree with unit-by-unit reachability and shortest tie breaking',()=>{
  let checked=0;
  for(let a=1;a<=6;a++)for(let b=1;b<=6;b++)for(let c=1;c<=6;c++){
    const caps=[a,b,c],state=make(caps),expected=atlas(caps,state.volumes);
    for(let x=0;x<=a;x++)for(let y=0;y<=b;y++)for(let z=0;z<=c;z++){
      const result=plan(state,[x,y,z]),index=expected.seen.get(JSON.stringify([x,y,z]));
      assert.equal(result.reachable,index!==undefined,`${caps}/${x},${y},${z}`);
      assert.equal(result.states.length,expected.queue.length);
      if(result.reachable){assert.deepEqual(result.moves,expected.queue[index].word);witness(result);}
      else{assert.equal(result.moves,null);assert.deepEqual(result.frames,[]);}
      checked++;
    }
  }
  assert.equal(checked,19683);
});

test('All 19683 small starting distributions yield complete graphs with conserved water and minimum depths',()=>{
  let checked=0;
  for(let a=1;a<=6;a++)for(let b=1;b<=6;b++)for(let c=1;c<=6;c++)for(let x=0;x<=a;x++)for(let y=0;y<=b;y++)for(let z=0;z<=c;z++){
    const caps=[a,b,c],start=[x,y,z],result=plan(make(caps,start),start),expected=atlas(caps,start);
    assert.deepEqual(result.states,expected.queue.map(({volumes,depth})=>({volumes,depth})));
    assert.deepEqual(result.edges,expected.edges);assert.deepEqual(result.moves,[]);assert.deepEqual(result.frames,[start]);
    assert.equal(new Set(result.states.map(state=>state.volumes.join(','))).size,result.states.length);
    for(const state of result.states)assert.equal(state.volumes.reduce((a,b)=>a+b,0),result.total);
    checked++;
  }
  assert.equal(checked,19683);
});

test('The default split, impossible even splits, empty/full jugs and maximum capacities have exact answers',()=>{
  const result=plan();assert.equal(result.moves.length,7);assert.equal(result.states.length,16);
  assert.deepEqual(result.moves.map(move=>[move.source,move.target]),[[1,2],[2,3],[3,1],[2,3],[1,2],[2,3],[3,1]]);witness(result);
  const even=plan(make([6,4,2]),[3,3,0]);assert.equal(even.reachable,false);assert.ok(even.states.every(state=>state.volumes.every(value=>value%2===0)));
  assert.equal(plan(make(),[0,0,0]).reachable,false);
  const empty=plan(make([24,24,24],[0,0,0]),[0,0,0]);assert.equal(empty.states.length,1);assert.deepEqual(empty.edges,[]);witness(empty);
  const full=plan(make([24,24,24],[24,24,24]),[24,24,24]);assert.equal(full.states.length,1);assert.deepEqual(full.edges,[]);witness(full);
  const long=plan(make([24,23,1]),[12,12,0]);assert.equal(long.reachable,true);assert.ok(long.moves.length>12);witness(long);
  assert.equal(plan(make([24,24,24]),[12,12,0]).reachable,false);
});

test('Factories reject sparse or invalid tuples, states are immutable, and pours never mutate their source',()=>{
  const caps=[8,5,3],volumes=[8,0,0],state=make(caps,volumes),next=pour(state,1,2),result=plan(state);
  caps[0]=1;volumes[0]=0;assert.deepEqual(state.capacities,[8,5,3]);assert.deepEqual(state.volumes,[8,0,0]);assert.deepEqual(next.volumes,[3,5,0]);
  for(const object of [state,state.capacities,state.volumes,result,result.goal,result.states,result.edges,result.moves,result.frames,...result.states,...result.edges,...result.moves,...result.frames,...result.states.map(row=>row.volumes)])assert.ok(Object.isFrozen(object));
  assert.throws(()=>state.volumes.pop());assert.throws(()=>{result.moves[0].amount=1;});
  for(const caps of [null,[],[8,5],[0,5,3],[25,5,3],[1.5,5,3],['8',5,3],Array(3),[8,,3]])assert.throws(()=>make(caps));
  for(const volumes of [null,[],[9,0,0],[-1,0,0],[1.5,0,0],['1',0,0],Array(3),[0,,0]]){
    assert.throws(()=>make([8,5,3],volumes));assert.throws(()=>plan(state,volumes));
  }
  for(const jug of [0,4,1.5,'1',NaN]){assert.throws(()=>pour(state,jug,2));assert.throws(()=>pour(state,1,jug));}
  assert.throws(()=>pour(state,1,1));assert.throws(()=>pour(state,2,3));assert.throws(()=>pour(make([8,5,3],[8,5,0]),1,2));
  assert.throws(()=>pour({...state},1,2));assert.throws(()=>plan({...state}));assert.throws(()=>toSVG({...result}));assert.throws(()=>toSVG(plan(state,[0,0,0])));
});

test('SVGs retain every displayed jug and volume, mark omitted route frames, and handle zero pours',()=>{
  const result=plan(),svg=toSVG(result);
  assert.equal((svg.match(/data-step=/g)??[]).length,8);assert.equal((svg.match(/data-jug=/g)??[]).length,24);
  result.frames.forEach((volumes,step)=>{
    const block=svg.split(`data-step="${step}"`)[1].split('</g></g>')[0];
    volumes.forEach((volume,i)=>assert.ok(block.includes(`data-jug="${i+1}" data-volume="${volume}"`)));
  });
  const long=plan(make([24,23,1]),[12,12,0]),limited=toSVG(long,{maxFrames:4});
  assert.equal((limited.match(/data-step=/g)??[]).length,4);assert.match(limited,new RegExp(`${long.frames.length-4} middle route frames omitted`));
  for(const step of [0,1,long.frames.length-2,long.frames.length-1])assert.ok(limited.includes(`data-step="${step}"`));
  assert.ok(!limited.includes('data-step="2"'));assert.doesNotMatch(limited,/NaN|Infinity|undefined/);
  assert.match(toSVG(plan(make(),[8,0,0])),/DECANT \/ 0 pours/);
  assert.match(toSVG(plan(make([1,1,1],[0,0,0]),[0,0,0])),/0 \/ 1/);
  for(const maxFrames of [0,1,33,2.5,'4',null])assert.throws(()=>toSVG(result,{maxFrames}));
});

const cli=fileURLToPath(new URL('../cli.mjs',import.meta.url));
const invoke=(...args)=>spawnSync(process.execPath,[cli,...args],{encoding:'utf8',timeout:10000});
test('Real CLI JSON, atlas, custom starts and exclusive exports agree with the engine; unreachable writes nothing',async()=>{
  const directory=await mkdtemp(join(tmpdir(),'decant-'));
  try{
    const file=join(directory,'route.svg'),result=invoke('--json','--svg',file);
    assert.equal(result.status,0,result.stderr);assert.deepEqual(JSON.parse(result.stdout),plan());assert.equal(await readFile(file,'utf8'),toSVG(plan()));
    const text=invoke('--atlas');assert.equal(text.status,0,text.stderr);assert.match(text.stdout,/Shortest route: 7 pours/);assert.match(text.stdout,/Reachable atlas/);assert.match(text.stdout,/7: \[4, 4, 0\]/);
    const custom=invoke('--caps','10,7,3','--start','6,4,0','--goal','5,5,0','--json');
    const expected=plan(make([10,7,3],[6,4,0]),[5,5,0]);assert.equal(custom.status,expected.reachable?0:2,custom.stderr);assert.deepEqual(JSON.parse(custom.stdout),expected);
    const absent=join(directory,'absent.svg'),failed=invoke('--caps','6,4,2','--goal','3,3,0','--json','--svg',absent);
    assert.equal(failed.status,2,failed.stderr);assert.equal(JSON.parse(failed.stdout).reachable,false);await assert.rejects(readFile(absent));
    assert.match(invoke('--goal','0,0,0').stdout,/different total/);
    await writeFile(file,'keep');assert.equal(invoke('--svg',file).status,1);assert.equal(await readFile(file,'utf8'),'keep');
    assert.equal(invoke('--goal','0,0,0','--svg',file).status,2);assert.equal(await readFile(file,'utf8'),'keep');
    assert.equal(invoke('--goal','9,0,0','--svg',absent).status,1);await assert.rejects(readFile(absent));
    assert.equal(invoke('--help').status,0);
  }finally{await rm(directory,{recursive:true,force:true});}
});

test('CLI rejects missing, duplicate, malformed and out-of-range inputs before printing a plan',()=>{
  for(const args of [['--what'],['--help','--json'],['8,5,3'],['--caps'],['--caps','0,5,3'],['--caps','25,5,3'],['--caps','8,5'],
    ['--start','9,0,0'],['--start','1.5,0,0'],['--start','08,0,0'],['--start','8, 0,0'],['--goal','4,6,0'],
    ['--goal','-1,0,0'],['--goal','1,2,3,4'],['--json','--json'],['--atlas','--atlas'],['--svg','']]){
    const result=invoke(...args);assert.equal(result.status,1,args.join(' '));assert.equal(result.stdout,'');assert.ok(result.stderr.trim());
  }
});
