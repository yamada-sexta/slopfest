import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {make,plan,toSVG} from '../core.mjs';

// Independent physical graph, followed by dynamic programming over bounded
// path lengths. Positive transfers mean an optimum never needs a repeated node.
function oracle(caps,start){
 const nodes=[{volumes:[...start],depth:0}],seen=new Map([[start.join(','),0]]),edges=[];
 for(let head=0;head<nodes.length;head++)for(let a=0;a<3;a++)for(let b=0;b<3;b++){
  if(a===b)continue;const volumes=[...nodes[head].volumes];let amount=0;
  while(volumes[a]>0&&volumes[b]<caps[b]){volumes[a]--;volumes[b]++;amount++;}
  if(!amount)continue;const key=volumes.join(',');
  if(!seen.has(key)){seen.set(key,nodes.length);nodes.push({volumes,depth:nodes[head].depth+1});}
  edges.push({from:head,to:seen.get(key),move:{source:a+1,target:b+1,amount}});
 }
 const key=moves=>moves.map(move=>String.fromCharCode(65+(move.source-1)*3+move.target-1)).join('');
 const better=(a,b)=>!b||a.cost<b.cost||(a.cost===b.cost&&(a.moves.length<b.moves.length||(a.moves.length===b.moves.length&&key(a.moves)<key(b.moves))));
 let labels=Array(nodes.length).fill(null);labels[0]={cost:0,moves:[]};
 for(let length=1;length<nodes.length;length++){
  const next=[...labels];let changed=false;
  for(const edge of edges){
   if(!labels[edge.from])continue;
   const candidate={cost:labels[edge.from].cost+edge.move.amount,moves:[...labels[edge.from].moves,edge.move]};
   if(better(candidate,next[edge.to])){next[edge.to]=candidate;changed=true;}
  }
  labels=next;if(!changed)break;
 }
 return {nodes,seen,labels};
}
function verify(state,goal,expected){
 const result=plan(state,goal,{strategy:'water'}),index=expected.seen.get(goal.join(','));
 assert.equal(result.strategy,'water');assert.equal(result.reachable,index!==undefined);
 assert.deepEqual(result.states,expected.nodes);
 if(index===undefined){assert.equal(result.transferred,null);assert.equal(result.moves,null);assert.deepEqual(result.frames,[]);return;}
 const label=expected.labels[index];assert.deepEqual(result.moves,label.moves);assert.equal(result.transferred,label.cost);
 let at=state;result.moves.forEach((move,i)=>{
  const next=[...at.volumes];for(let unit=0;unit<move.amount;unit++){next[move.source-1]--;next[move.target-1]++;}
  assert.deepEqual(next,result.frames[i+1]);assert.ok(next[move.source-1]===0||next[move.target-1]===state.capacities[move.target-1]);
  assert.equal(next.reduce((a,b)=>a+b,0),result.total);at=make(state.capacities,next);
 });
 assert.deepEqual(at.volumes,goal);
}

test('All 2744 small-capacity goals match bounded-path transfer minimization and every tie rule',()=>{
 let checked=0;
 for(let a=1;a<=4;a++)for(let b=1;b<=4;b++)for(let c=1;c<=4;c++){
  const state=make([a,b,c]),expected=oracle(state.capacities,state.volumes);
  for(let x=0;x<=a;x++)for(let y=0;y<=b;y++)for(let z=0;z<=c;z++){verify(state,[x,y,z],expected);checked++;}
 }
 assert.equal(checked,2744);
});

test('Every reachable goal from all 729 small starting distributions agrees with the independent weighted oracle',()=>{
 let starts=0;
 for(let a=1;a<=3;a++)for(let b=1;b<=3;b++)for(let c=1;c<=3;c++)for(let x=0;x<=a;x++)for(let y=0;y<=b;y++)for(let z=0;z<=c;z++){
  const state=make([a,b,c],[x,y,z]),expected=oracle(state.capacities,state.volumes);
  for(const node of expected.nodes)verify(state,node.volumes,expected);
  starts++;
 }
 assert.equal(starts,729);
});

test('Fewest pours and least transfer choose genuinely different routes while retaining the same atlas',()=>{
 const state=make([4,3,1]),short=plan(state,[2,2,0]),water=plan(state,[2,2,0],{strategy:'water'});
 assert.equal(short.strategy,'pours');assert.equal(short.moves.length,3);assert.equal(short.transferred,5);
 assert.equal(water.moves.length,4);assert.equal(water.transferred,4);
 assert.deepEqual(short.moves.map(move=>[move.source,move.target]),[[1,2],[2,3],[3,1]]);
 assert.deepEqual(water.moves.map(move=>[move.source,move.target]),[[1,3],[3,2],[1,3],[3,2]]);
 assert.deepEqual(water.states,short.states);assert.deepEqual(water.edges,short.edges);
 assert.equal(water.states.find(row=>row.volumes.join(',')==='2,2,0').depth,3);
 const defaultWater=plan(make(),[4,4,0],{strategy:'water'});assert.equal(defaultWater.transferred,22);assert.equal(defaultWater.moves.length,7);
 const maximum=plan(make([24,23,1]),[12,12,0],{strategy:'water'}),fewest=plan(make([24,23,1]),[12,12,0]);
 assert.ok(maximum.transferred<=fewest.transferred);assert.ok(maximum.moves.length>=fewest.moves.length);
});

test('Weighted limits, empty routes, unreachable goals and frozen receipts stay consistent',()=>{
 const state=make();
 for(const strategy of ['','shortest','WATER',null,3,{}])assert.throws(()=>plan(state,[4,4,0],{strategy}));
 for(const strategy of ['pours','water']){
  const empty=plan(state,[8,0,0],{strategy});assert.equal(empty.transferred,0);assert.deepEqual(empty.moves,[]);assert.deepEqual(empty.frames,[[8,0,0]]);
  const failed=plan(state,[0,0,0],{strategy});assert.equal(failed.transferred,null);assert.equal(failed.reachable,false);
  assert.ok(Object.isFrozen(empty));assert.throws(()=>{empty.transferred=1;});assert.throws(()=>toSVG(failed));
 }
});

const cli=fileURLToPath(new URL('../cli.mjs',import.meta.url));
const invoke=(...args)=>spawnSync(process.execPath,[cli,...args],{encoding:'utf8',timeout:10000});
const example=['--caps','4,3,1','--goal','2,2,0'];
test('CLI weighted receipts and SVG exports label the actual objective and transferred amount',async()=>{
 const directory=await mkdtemp(join(tmpdir(),'decant-water-'));
 try{
  const file=join(directory,'water.svg'),result=invoke(...example,'--strategy','water','--json','--svg',file);
  assert.equal(result.status,0,result.stderr);const expected=plan(make([4,3,1]),[2,2,0],{strategy:'water'});
  assert.deepEqual(JSON.parse(result.stdout),expected);const svg=await readFile(file,'utf8');assert.equal(svg,toSVG(expected));
  assert.match(svg,/least-transfer/);assert.match(svg,/Least transfer \/ 4 units transferred/);assert.equal((svg.match(/data-step=/g)??[]).length,5);
  assert.match(toSVG(plan(make([4,3,1]),[2,2,0])),/Fewest pours \/ 5 units transferred/);
  const text=invoke(...example,'--strategy','water');assert.equal(text.status,0,text.stderr);assert.match(text.stdout,/Least-transfer route: 4 pours/);assert.match(text.stdout,/Total transferred: 4 units/);
  await writeFile(file,'keep');assert.equal(invoke(...example,'--strategy','water','--svg',file).status,1);assert.equal(await readFile(file,'utf8'),'keep');
  const absent=join(directory,'absent.svg');assert.equal(invoke('--goal','0,0,0','--strategy','water','--svg',absent).status,2);await assert.rejects(readFile(absent));
 }finally{await rm(directory,{recursive:true,force:true});}
});

test('CLI comparison emits both routes in order, keeps atlas depths in pours, and rejects ambiguous exports',async()=>{
 const result=invoke(...example,'--compare','--json');assert.equal(result.status,0,result.stderr);
 assert.deepEqual(JSON.parse(result.stdout),{comparison:['pours','water'].map(strategy=>plan(make([4,3,1]),[2,2,0],{strategy}))});
 const text=invoke(...example,'--compare','--atlas');assert.equal(text.status,0,text.stderr);
 assert.match(text.stdout,/Objective: fewest pours/);assert.match(text.stdout,/Objective: least transferred water/);
 assert.match(text.stdout,/Shortest route: 3 pours/);assert.match(text.stdout,/Least-transfer route: 4 pours/);
 assert.equal((text.stdout.match(/Reachable atlas/g)??[]).length,1);assert.match(text.stdout,/3: \[2, 2, 0\]/);
 const failed=invoke('--goal','0,0,0','--compare','--json');assert.equal(failed.status,2);assert.ok(JSON.parse(failed.stdout).comparison.every(receipt=>!receipt.reachable&&receipt.transferred===null));
 const directory=await mkdtemp(join(tmpdir(),'decant-compare-'));
 try{
  const absent=join(directory,'absent.svg');
  for(const args of [['--strategy'],['--strategy','unknown'],['--strategy','water','--strategy','pours'],['--compare','--compare'],['--compare','--strategy','water'],['--compare','--svg',absent]]){
   const invalid=invoke(...args);assert.equal(invalid.status,1,args.join(' '));assert.equal(invalid.stdout,'');assert.ok(invalid.stderr.trim());
  }
  await assert.rejects(readFile(absent));
 }finally{await rm(directory,{recursive:true,force:true});}
});
