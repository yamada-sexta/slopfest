import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {experiment} from '../lab.mjs';
import {create,settle,toSVG} from '../core.mjs';

// Independent slow interpreter: scan backwards and fire a single cell once.
// Keep an avalanche-local work map instead of subtracting cumulative counters.
function reference(size,bed,drops) {
  const cells=Array(size*size).fill(bed),odometer=cells.map(()=>0),ledger=[];
  let escaped=0;
  for (const {x,y,grains} of drops) {
    cells[(y-1)*size+x-1]+=grains;
    const work=cells.map(()=>0);let loss=0,topplings=0;
    for (;;) {
      const at=cells.findLastIndex(n=>n>=4);if (at<0) break;
      cells[at]-=4;work[at]++;odometer[at]++;topplings++;
      assert.ok(topplings<200000);
      const col=at%size,row=Math.floor(at/size);
      for (const [dx,dy] of [[0,-1],[1,0],[0,1],[-1,0]]) {
        const nx=col+dx,ny=row+dy;
        if (nx<0 || ny<0 || nx===size || ny===size) loss++;
        else cells[ny*size+nx]++;
      }
    }
    escaped+=loss;
    ledger.push({x,y,grains,topplings,affected:work.filter(n=>n>0).length,escaped:loss,grainsHere:cells.reduce((a,b)=>a+b,0)});
  }
  return {cells,odometer,ledger,escaped};
}
const withoutVisits=ledger=>ledger.map(({visits,...row})=>row);
function verify(result,expected) {
  assert.deepEqual(result.cells,expected.cells);assert.deepEqual(result.odometer,expected.odometer);
  assert.deepEqual(withoutVisits(result.ledger),expected.ledger);assert.equal(result.escaped,expected.escaped);
  assert.equal(result.grainsHere+result.escaped,result.added);
  assert.equal(result.topplings,result.odometer.reduce((a,b)=>a+b,0));
  assert.equal(result.topplings,result.ledger.reduce((sum,row)=>sum+row.topplings,0));
  assert.equal(result.escaped,result.ledger.reduce((sum,row)=>sum+row.escaped,0));
  let running=result.bed*result.size**2;
  for (const row of result.ledger) {running+=row.grains-row.escaped;assert.equal(row.grainsHere,running);assert.ok(row.visits<=row.topplings);}
  for (const [i,height] of result.cells.entries()) {
    assert.ok(height>=0&&height<=3);
    const n=result.size,x=i%n,y=Math.floor(i/n);
    const incoming=(x?result.odometer[i-1]:0)+(x+1<n?result.odometer[i+1]:0)+(y?result.odometer[i-n]:0)+(y+1<n?result.odometer[i+n]:0);
    assert.equal(height,result.input[i]-4*result.odometer[i]+incoming);
  }
  assert.ok(result.comparison.sameCells&&result.comparison.sameOdometer&&result.comparison.sameEscape);
  assert.equal(result.comparison.grains,result.grainsHere);assert.equal(result.comparison.escaped,result.escaped);assert.equal(result.comparison.topplings,result.topplings);
}

test('Per-drop ledger distinguishes a drained corner, a quiet arrival and a whole-carpet avalanche',()=>{
  const drops=[{x:1,y:1,grains:4},{x:5,y:5,grains:1},{x:3,y:3,grains:4}];
  const result=experiment({size:5,drops});verify(result,reference(5,0,drops));
  assert.deepEqual(withoutVisits(result.ledger),[
    {x:1,y:1,grains:4,topplings:1,affected:1,escaped:2,grainsHere:2},
    {x:5,y:5,grains:1,topplings:0,affected:0,escaped:0,grainsHere:3},
    {x:3,y:3,grains:4,topplings:1,affected:1,escaped:0,grainsHere:7}
  ]);
  const carpet=experiment({size:5,bed:3,drops:[{x:3,y:3,grains:1}]});
  assert.equal(carpet.ledger[0].topplings,35);assert.equal(carpet.ledger[0].affected,25);assert.equal(carpet.escaped,20);
});

test('144 multistorm experiments agree with independent single topplings, both queues and reversed arrival order',()=>{
  let seed=5619;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed;};
  let checked=0;
  for (const size of [5,7,9]) for (let bed=0;bed<=3;bed++) for (let trial=0;trial<12;trial++) {
    const drops=Array.from({length:8},()=>({x:random()%size+1,y:random()%size+1,grains:random()%40+1}));
    const expected=reference(size,bed,drops),fifo=experiment({size,bed,drops}),lifo=experiment({size,bed,drops,order:'lifo'});
    verify(fifo,expected);verify(lifo,expected);
    const reverse=experiment({size,bed,drops:[...drops].reverse()});
    assert.deepEqual(reverse.cells,fifo.cells);assert.deepEqual(reverse.odometer,fifo.odometer);assert.equal(reverse.escaped,fifo.escaped);
    checked++;
  }
  assert.equal(checked,144);
});

test('Empty sequences, default pour, largest input and caller ownership remain consistent',()=>{
  for (const bed of [0,3]) verify(experiment({size:41,bed,drops:[]}),reference(41,bed,[]));
  const standard=experiment();assert.equal(standard.size,15);verify(standard,reference(15,0,[{x:8,y:8,grains:256}]));
  const drops=[{x:21,y:21,grains:8192}],snapshot=structuredClone(drops),max=experiment({size:41,drops});
  assert.equal(max.added,8192);assert.equal(max.grainsHere+max.escaped,8192);assert.ok(max.cells.every(n=>n<4));
  assert.deepEqual(drops,snapshot);max.ledger[0].x=1;max.input.fill(0);assert.deepEqual(drops,snapshot);
  const input=new Uint32Array(41**2);input[840]=8192;
  const together=settle(create(41,input)).state;assert.deepEqual(max.cells,[...together.cells]);assert.deepEqual(max.odometer,[...together.odometer]);
});

test('Malformed or over-budget complete experiments fail without altering caller drops',()=>{
  const good=[{x:1,y:1,grains:4}],saved=structuredClone(good);
  for (const settings of [{size:6},{size:'5'},{bed:4},{bed:-1},{bed:1.5},{order:'random'},{drops:null},{drops:{}},{drops:new Array(1)},{drops:[null]},{drops:[{x:0,y:1,grains:4}]},{drops:[{x:1,y:42,grains:4}]},{drops:[{x:1.1,y:1,grains:4}]},{drops:[{x:1,y:1,grains:0}]},{drops:[{x:1,y:1,grains:Infinity}]},{drops:[{x:1,y:1,grains:8193}]},{size:41,bed:3,drops:[{x:1,y:1,grains:3150}]},{drops:Array(8193).fill(good[0])}]) assert.throws(()=>experiment(settings));
  assert.throws(()=>experiment({drops:[...good,{x:1,y:1,grains:8192}]}));assert.deepEqual(good,saved);
});

const cli=fileURLToPath(new URL('../cli.mjs',import.meta.url));
const invoke=(...args)=>spawnSync(process.execPath,[cli,...args],{encoding:'utf8',timeout:15000});
test('CLI preserves arrival order, coordinates, numeric JSON arrays and exact SVG bytes for both layers',async()=>{
  const directory=await mkdtemp(join(tmpdir(),'crumble-lab-'));
  try {
    const args=['--size','5','--bed','3','--drop','3,3,1','--drop','1,1,8','--order','lifo'];
    for (const layer of ['grains','work']) {
      const file=join(directory,layer+'.svg'),result=invoke(...args,'--json','--svg',file,'--layer',layer);
      assert.equal(result.status,0,result.stderr);const data=JSON.parse(result.stdout);
      verify(data,reference(5,3,[{x:3,y:3,grains:1},{x:1,y:1,grains:8}]));assert.equal(data.order,'lifo');
      const state={...data,cells:Uint32Array.from(data.cells),input:Uint32Array.from(data.input),odometer:Uint32Array.from(data.odometer)};
      assert.equal(await readFile(file,'utf8'),toSVG(state,layer));
    }
    const text=invoke('--size','5','--drop','1,1,4');assert.equal(text.status,0,text.stderr);
    assert.match(text.stdout,/4 in = 2 here \+ 2 escaped; 1 topplings/);assert.match(text.stdout,/cells agree, odometer agrees, escape agrees/);
    const file=join(directory,'keep.svg');await writeFile(file,'keep');
    const failure=invoke('--svg',file,'--json');assert.equal(failure.status,1);assert.equal(failure.stdout,'');assert.equal(await readFile(file,'utf8'),'keep');
    const absent=join(directory,'absent.svg');assert.equal(invoke('--drop','1,1,8193','--svg',absent).status,1);await assert.rejects(readFile(absent));
  } finally {await rm(directory,{recursive:true,force:true});}
});

test('CLI rejects ambiguous flags and invalid syntax before printing a receipt',()=>{
  assert.match(invoke('--help').stdout,/Each avalanche settles/);
  for (const args of [['--help','--json'],['--size'],['--size','5','--size','7'],['--json','--json'],['--wat'],['--drop','1,1'],['--drop','1,1,2.5'],['--drop','1,1,-2'],['--drop','1,1,1e3'],['--size','5.0'],['--size','6'],['--bed','4'],['--order','random'],['--layer','work'],['--layer','bad','--svg','unused.svg'],['stray']]) {
    const result=invoke(...args);assert.equal(result.status,1,args.join(' '));assert.equal(result.stdout,'');assert.ok(result.stderr.trim());
  }
});
