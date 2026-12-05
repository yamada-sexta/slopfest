import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {analyze,toSVG} from '../core.mjs';

const results=['L','B','R'];
const suspects=n=>Array.from({length:n},(_,i)=>[{coin:i+1,kind:'heavy'},{coin:i+1,kind:'light'}]).flat();
// Physical oracle sums full integer masses; no signed location shortcuts.
function scale(truth,left,right){
  const mass=pan=>pan.reduce((sum,coin)=>sum+100+(coin===truth.coin?(truth.kind==='heavy'?1:-1):0),0);
  const a=mass(left),b=mass(right);return a>b?'L':a<b?'R':'B';
}
function choose(items,k){
  if(k===0)return [[]];if(items.length<k)return [];
  const [first,...rest]=items;return [...choose(rest,k-1).map(tail=>[first,...tail]),...choose(rest,k)];
}
const questions=n=>{
  const ids=Array.from({length:n},(_,i)=>i+1),rows=[];
  for(let k=1;k<=Math.floor(n/2);k++)for(const left of choose(ids,k))for(const right of choose(ids.filter(i=>!left.includes(i)),k))if(left[0]<right[0])rows.push({left,right});
  return rows;
};
function optimal(n,candidates){
  const ranked=questions(n).map(({left,right})=>{
    const branches=results.map(result=>({result,candidates:candidates.filter(truth=>scale(truth,left,right)===result)}));
    const sizes=branches.map(b=>b.candidates.length),worst=Math.max(...sizes),squares=sizes.reduce((a,b)=>a+b*b,0);
    return {left,right,branches,worst,squares};
  });
  ranked.sort((a,b)=>a.worst-b.worst||a.squares-b.squares||a.left.length-b.left.length||a.left.join(',').localeCompare(b.left.join(','))||a.right.join(',').localeCompare(b.right.join(',')));
  return ranked[0];
}
function verify(n,history){
  const candidates=suspects(n).filter(truth=>history.every(row=>scale(truth,row.left,row.right)===row.result));
  if(!candidates.length){assert.throws(()=>analyze(n,history),/contradicts/);return;}
  const report=analyze(n,history);assert.deepEqual(report.candidates,candidates);
  assert.deepEqual(report.normal,Array.from({length:n},(_,i)=>i+1).filter(coin=>!candidates.some(s=>s.coin===coin)));
  if(candidates.length===1){assert.equal(report.status,'solved');assert.equal(report.next,null);assert.equal(report.considered,0);}
  else{
    assert.equal(report.status,'open');assert.equal(report.considered,questions(n).length);
    assert.deepEqual(report.next,optimal(n,candidates));assert.ok(report.next.worst<candidates.length);
    assert.deepEqual(report.next.branches.flatMap(b=>b.candidates).sort((a,b)=>a.coin-b.coin||a.kind.localeCompare(b.kind)),[...candidates].sort((a,b)=>a.coin-b.coin||a.kind.localeCompare(b.kind)));
  }
}

test('Every first observation on 3–6 coins matches a physical-mass oracle and exhaustive independent optimization',()=>{
  let observations=0;
  for(let n=3;n<=6;n++){
    verify(n,[]);
    for(const row of questions(n))for(const result of results){verify(n,[{...row,result}]);observations++;}
  }
  assert.equal(observations,321);
});

test('All 84 hidden states on 3–9 coins are identified by strictly narrowing adaptive questions',()=>{
  let solved=0;
  for(let n=3;n<=9;n++)for(const truth of suspects(n)){
    const history=[];let report=analyze(n);
    while(report.status==='open'){
      const {left,right}=report.next,previous=report.candidates.length;
      history.push({left,right,result:scale(truth,left,right)});report=analyze(n,history);
      assert.ok(report.candidates.length<previous);assert.ok(history.length<2*n);
    }
    assert.deepEqual(report.candidates,[truth]);assert.ok(report.normal.length===n-1);solved++;
  }
  assert.equal(solved,84);
});

test('Ballast, mirror observations, repeated evidence and contradiction location have exact meanings',()=>{
  const row={left:[1],right:[2],result:'L'},start=analyze(3,[row]);
  assert.deepEqual(start.candidates,[{coin:1,kind:'heavy'},{coin:2,kind:'light'}]);assert.deepEqual(start.normal,[3]);
  assert.ok([...start.next.left,...start.next.right].includes(3),'a cleared normal coin is used as ballast');
  assert.deepEqual(analyze(3,[{left:[2],right:[1],result:'R'}]).candidates,start.candidates);
  assert.deepEqual(analyze(3,[row,row]).candidates,start.candidates);
  const found=analyze(3,[row,{left:[1],right:[3],result:'B'}]);assert.deepEqual(found.candidates,[{coin:2,kind:'light'}]);
  assert.throws(()=>analyze(3,[row,{left:[1],right:[2],result:'B'}]),/Observation 2 contradicts/);
  verify(5,[{left:[1,2],right:[3,4],result:'B'},{left:[1],right:[5],result:'R'}]);
});

test('Validation rejects malformed histories; receipts deeply freeze without freezing caller data',()=>{
  const history=[{left:[2,1],right:[4,3],result:'B'}],snapshot=structuredClone(history),report=analyze(6,history);
  assert.deepEqual(history,snapshot);assert.deepEqual(report.history[0].left,[1,2]);
  history[0].left[0]=6;assert.deepEqual(report.history[0].left,[1,2]);
  const visit=value=>{if(value&&typeof value==='object'){assert.ok(Object.isFrozen(value));Object.values(value).forEach(visit);}};visit(report);
  assert.throws(()=>report.candidates.push({coin:1,kind:'heavy'}));assert.throws(()=>{report.next.left[0]=9;});
  for(const n of [2,10,4.5,'6',NaN,Infinity,null])assert.throws(()=>analyze(n));
  for(const rows of [null,{},new Array(1),Array(33).fill({left:[1],right:[2],result:'B'}),[null],[{}],[{left:[],right:[],result:'B'}],[{left:[1],right:[1],result:'B'}],[{left:[0],right:[2],result:'B'}],[{left:[1],right:[7],result:'B'}],[{left:[1],right:[2,3],result:'B'}],[{left:[1,1],right:[2,3],result:'B'}],[{left:[1.5],right:[2],result:'B'}],[{left:['1'],right:[2],result:'B'}],[{left:[1],right:[2],result:'left'}],[{left:new Array(1),right:[2],result:'B'}]])assert.throws(()=>analyze(6,rows));
  assert.throws(()=>toSVG({...report}),/receipt/);
});

test('SVG labels physical pans, all three outcome groups, empty branches and solved states',()=>{
  for(const report of [analyze(9),analyze(3,[{left:[1],right:[2],result:'L'}]),analyze(3,[{left:[1],right:[2],result:'L'},{left:[1],right:[3],result:'B'}])]){
    const svg=toSVG(report);assert.match(svg,/xmlns="http:\/\/www.w3.org\/2000\/svg"/);assert.doesNotMatch(svg,/NaN|Infinity|undefined|script/);
    if(report.next){
      for(const heading of ['LEFT HEAVIER','BALANCED','RIGHT HEAVIER'])assert.ok(svg.includes(heading));
      assert.ok(svg.includes(`LEFT [${report.next.left.join(', ')}] vs RIGHT [${report.next.right.join(', ')}]`));
      assert.ok(svg.includes(`Worst branch: ${report.next.worst} suspect${report.next.worst===1?'':'s'} / next weighing only`));
      const count=report.next.branches.reduce((sum,b)=>sum+b.candidates.length,0);assert.equal(count,report.candidates.length);
      if(report.next.branches.some(b=>!b.candidates.length))assert.match(svg,/Impossible here/);
    }else assert.match(svg,/Coin 2 is light/);
  }
});

const cli=fileURLToPath(new URL('../cli.mjs',import.meta.url));
const invoke=(...args)=>spawnSync(process.execPath,[cli,...args],{encoding:'utf8',timeout:10000});
test('Actual CLI receipts, solved output and SVG exports agree; failures never overwrite or print success',async()=>{
  const directory=await mkdtemp(join(tmpdir(),'telltale-'));
  try{
    const file=join(directory,'question.svg'),args=['--coins','3','--weigh','1:2:L'];
    const result=invoke(...args,'--json','--svg',file);assert.equal(result.status,0,result.stderr);
    const report=analyze(3,[{left:[1],right:[2],result:'L'}]);assert.deepEqual(JSON.parse(result.stdout),report);assert.equal(await readFile(file,'utf8'),toSVG(report));
    const solved=invoke(...args,'--weigh','1:3:B');assert.equal(solved.status,0,solved.stderr);assert.match(solved.stdout,/Identified: coin 2 is light/);
    await writeFile(file,'keep');const failed=invoke('--svg',file,'--json');assert.equal(failed.status,1);assert.equal(failed.stdout,'');assert.equal(await readFile(file,'utf8'),'keep');
    const absent=join(directory,'absent.svg');const contradiction=invoke(...args,'--weigh','1:2:B','--svg',absent);assert.equal(contradiction.status,1);assert.equal(contradiction.stdout,'');await assert.rejects(readFile(absent));
  }finally{await rm(directory,{recursive:true,force:true});}
});

test('CLI syntax is strict and help explains the scope of optimization',()=>{
  assert.match(invoke('--help').stdout,/not a claim of a globally shortest decision tree/);
  for(const args of [['--help','--json'],['--coins'],['--coins','3','--coins','4'],['--json','--json'],['--wat'],['4'],['--coins','6.0'],['--coins','2'],['--weigh','1:2'],['--weigh','1:2:l'],['--weigh','1:1:L'],['--weigh','1.5:2:L'],['--weigh','1,2:3:L'],['--weigh','1:2:B','--weigh','1:2:L']]){
    const result=invoke(...args);assert.equal(result.status,1,args.join(' '));assert.equal(result.stdout,'');assert.ok(result.stderr.trim());
  }
});
