const OUTCOMES=['L','B','R'];
const receipts=new WeakSet(), tables=new Map();
const freeze=value=>{if(value&&typeof value==='object'){Object.values(value).forEach(freeze);Object.freeze(value);}return value;};
const label=suspect=>`${suspect.coin}${suspect.kind==='heavy'?'+':'−'}`;
const outcome=(suspect,left,right)=>{
  const side=left.includes(suspect.coin)?1:right.includes(suspect.coin)?-1:0;
  const difference=side*(suspect.kind==='heavy'?1:-1);
  return difference>0?'L':difference<0?'R':'B';
};
const less=(a,b)=>{for(let i=0;i<a.length;i++)if(a[i]!==b[i])return a[i]<b[i];return false;};
function weighings(coins){
  if(tables.has(coins))return tables.get(coins);
  const result=[];
  // 0 off, 1 left, 2 right. A weighing and its mirror are the same question.
  for(let code=1;code<3**coins;code++){
    let n=code;const left=[],right=[];
    for(let coin=1;coin<=coins;coin++){const side=n%3;n=Math.floor(n/3);if(side===1)left.push(coin);if(side===2)right.push(coin);}
    if(left.length&&left.length===right.length&&left[0]<right[0])result.push({left,right});
  }
  tables.set(coins,result);return result;
}
function observation(row,coins,index){
  const fail=()=>{throw new RangeError(`Observation ${index}: use equal nonempty pans of distinct coins and result L, B, or R.`);};
  if(!row||!Array.isArray(row.left)||!Array.isArray(row.right)||!row.left.length||row.left.length!==row.right.length||row.left.length>Math.floor(coins/2)||!OUTCOMES.includes(row.result))fail();
  const all=Array.from([...row.left,...row.right]);
  if(all.some(n=>!Number.isInteger(n)||n<1||n>coins)||new Set(all).size!==all.length)fail();
  return {left:[...row.left].sort((a,b)=>a-b),right:[...row.right].sort((a,b)=>a-b),result:row.result};
}
export function analyze(coins=6,history=[]){
  if(!Number.isInteger(coins)||coins<3||coins>9)throw new RangeError('Choose 3–9 coins.');
  if(!Array.isArray(history)||history.length>32)throw new RangeError('Use at most 32 observations.');
  const rows=Array.from(history,(row,i)=>observation(row,coins,i+1));
  let candidates=Array.from({length:coins},(_,i)=>[{coin:i+1,kind:'heavy'},{coin:i+1,kind:'light'}]).flat();
  const checked=[];
  rows.forEach((row,i)=>{
    candidates=candidates.filter(suspect=>outcome(suspect,row.left,row.right)===row.result);
    if(!candidates.length)throw new RangeError(`Observation ${i+1} contradicts the earlier observations and the one-odd-coin model.`);
    checked.push({...row,remaining:candidates.length});
  });
  let next=null,considered=0;
  if(candidates.length>1){
    for(const {left,right} of weighings(coins)){
      considered++;
      const branches=OUTCOMES.map(result=>({result,candidates:candidates.filter(suspect=>outcome(suspect,left,right)===result)}));
      const worst=Math.max(...branches.map(branch=>branch.candidates.length));
      const squares=branches.reduce((sum,branch)=>sum+branch.candidates.length**2,0);
      const score=[worst,squares,left.length*2,left.join(',')+'|'+right.join(',')];
      if(!next||less(score,next.score))next={left,right,branches,worst,squares,score};
    }
    const {score,...publicNext}=next;next=publicNext;
  }
  const result=freeze({coins,history:checked,candidates,normal:Array.from({length:coins},(_,i)=>i+1).filter(coin=>!candidates.some(s=>s.coin===coin)),status:candidates.length===1?'solved':'open',considered,next});
  receipts.add(result);return result;
}
export function toSVG(receipt){
  if(!receipts.has(receipt))throw new TypeError('Use a receipt from analyze.');
  const {coins,candidates,next}=receipt;
  const cards=next?next.branches:[{result:'FOUND',candidates}];
  const maximum=Math.max(...cards.map(card=>card.candidates.length)),cardHeight=76+Math.max(1,Math.ceil(maximum/5))*28;
  const height=190+cardHeight;
  let svg=`<svg xmlns="http://www.w3.org/2000/svg" width="640" height="${height}" viewBox="0 0 640 ${height}" role="img" aria-label="Telltale balance-scale suspects"><rect width="640" height="${height}" fill="#15262d"/><g font-family="monospace" fill="#f0e6d2"><text x="22" y="30" font-size="18">TELLTALE / ${coins} COINS</text><text x="22" y="55" font-size="12">${candidates.length} possible coin-and-weight ${candidates.length===1?'state':'states'} / + heavy, − light</text>`;
  svg+=next?`<text x="22" y="83" font-size="12">LEFT [${next.left.join(', ')}] vs RIGHT [${next.right.join(', ')}]</text><text x="22" y="104" font-size="12">Worst branch: ${next.worst} suspect${next.worst===1?'':'s'} / next weighing only</text>`:`<text x="22" y="83" font-size="14">Coin ${candidates[0].coin} is ${candidates[0].kind}.</text>`;
  cards.forEach((card,index)=>{
    const x=22+index*202,width=next?192:596;
    const heading={L:'LEFT HEAVIER',B:'BALANCED',R:'RIGHT HEAVIER',FOUND:'IDENTIFIED'}[card.result];
    svg+=`<rect x="${x}" y="126" width="${width}" height="${cardHeight}" rx="8" fill="#203942" stroke="#557078"/><text x="${x+12}" y="150" font-size="12">${heading}</text><text x="${x+12}" y="171" font-size="12">${card.candidates.length} ${card.candidates.length===1?'suspect':'suspects'}</text>`;
    card.candidates.forEach((suspect,i)=>{svg+=`<text x="${x+12+i%5*34}" y="${199+Math.floor(i/5)*28}" font-size="14" fill="${suspect.kind==='heavy'?'#efb781':'#9fd5d0'}">${label(suspect)}</text>`;});
    if(!card.candidates.length)svg+=`<text x="${x+12}" y="199" font-size="12" fill="#aebfbd">Impossible here</text>`;
  });
  return svg+`<text x="22" y="${height-22}" font-size="11" fill="#aebfbd">One odd coin. Equal pans. Cleared coins can serve as ballast.</text></g></svg>`;
}

const plans=new WeakSet();
const popcount=mask=>{let count=0;for(;mask;mask&=mask-1)count++;return count;};
// Exact feasibility by remaining depth. Every recursive branch strictly shrinks,
// and a state of k suspects can fit in d weighings only if k <= 3**d.
export function plan(receipt){
  if(!receipts.has(receipt))throw new TypeError('Use a receipt from analyze.');
  const suspects=receipt.candidates,full=(1<<suspects.length)-1;
  const questions=weighings(receipt.coins).map(({left,right})=>{
    const masks=OUTCOMES.map(result=>suspects.reduce((mask,suspect,i)=>outcome(suspect,left,right)===result?mask|(1<<i):mask,0));
    return {left,right,masks};
  });
  const memo=new Map(),ranked=new Map();
  function choices(mask){
    if(ranked.has(mask))return ranked.get(mask);
    const rows=questions.map(question=>{
      const groups=question.masks.map(group=>group&mask),sizes=groups.map(popcount),worst=Math.max(...sizes);
      return {question,groups,score:[worst,sizes.reduce((sum,n)=>sum+n*n,0),question.left.length*2,question.left.join(',')+'|'+question.right.join(',')]};
    }).filter(row=>row.score[0]<popcount(mask));
    rows.sort((a,b)=>less(a.score,b.score)?-1:less(b.score,a.score)?1:0);
    ranked.set(mask,rows);return rows;
  }
  function fit(mask,depth){
    const count=popcount(mask);
    if(count===1)return {truth:Math.log2(mask)};
    if(depth===0||count>3**depth)return null;
    const key=`${mask}:${depth}`;
    if(memo.has(key))return memo.get(key);
    for(const row of choices(mask)){
      if(row.score[0]>3**(depth-1))continue;
      const branches=row.groups.map(group=>group?fit(group,depth-1):null);
      if(row.groups.some((group,i)=>group&&!branches[i]))continue;
      const node={question:row.question,branches};memo.set(key,node);return node;
    }
    memo.set(key,null);return null;
  }
  let informationBound=0;while(3**informationBound<suspects.length)informationBound++;
  let solution=null,budget=informationBound;
  for(;budget<suspects.length;budget++){solution=fit(full,budget);if(solution)break;}
  if(!solution)throw new Error('No identifying plan exists for these suspects.');
  let serial=0,weighingsCount=0,identified=0,impossible=0;
  function publish(node){
    const id=++serial;
    if(!node){impossible++;return {id,status:'impossible',remaining:0,depth:0};}
    if(node.truth!==undefined){identified++;return {id,status:'identified',remaining:1,depth:0,suspect:suspects[node.truth]};}
    weighingsCount++;
    const branches=node.branches.map((child,i)=>({result:OUTCOMES[i],tree:publish(child)}));
    // Remaining counts are derived from the disjoint leaves, not a search budget.
    const count=branches.reduce((sum,branch)=>sum+branch.tree.remaining,0);
    return {id,status:'weigh',remaining:count,depth:1+Math.max(...branches.map(branch=>branch.tree.depth)),left:node.question.left,right:node.question.right,branches};
  }
  const tree=publish(solution);
  const result=freeze({coins:receipt.coins,history:receipt.history,candidates:suspects,informationBound,depth:tree.depth,optimal:true,weighings:weighingsCount,identified,impossible,tree});
  plans.add(result);return result;
}

export function planToSVG(receipt){
  if(!plans.has(receipt))throw new TypeError('Use a receipt from plan.');
  const rows=[];
  function walk(node,level,incoming,parent){
    const row=rows.length;rows.push({node,level,incoming,parent});
    if(node.status==='weigh')for(const branch of node.branches)walk(branch.tree,level+1,branch.result,row);
  }
  walk(receipt.tree,0,'START',null);
  const height=150+rows.length*40;
  let svg=`<svg xmlns="http://www.w3.org/2000/svg" width="920" height="${height}" viewBox="0 0 920 ${height}" role="img" aria-label="Telltale complete optimal worst-case weighing plan"><rect width="920" height="${height}" fill="#15262d"/><g font-family="monospace" fill="#f0e6d2"><text x="22" y="30" font-size="18">TELLTALE / THE WHOLE PLAN</text><text x="22" y="55" font-size="12">${receipt.coins} coins / ${receipt.candidates.length} starting suspect${receipt.candidates.length===1?'':'s'} / optimal worst case: ${receipt.depth} more weighing${receipt.depth===1?'':'s'}</text><text x="22" y="77" font-size="12">L = left heavier, B = balanced, R = right heavier / pans show coin IDs</text>`;
  rows.forEach(({node,level,incoming,parent},i)=>{
    const x=22+level*34,y=112+i*40;
    if(parent!==null)svg+=`<path d="M${x-22} ${112+parent*40+5}V${y-5}H${x-6}" stroke="#557078" fill="none"/>`;
    const color=node.status==='identified'?'#9fd5d0':node.status==='impossible'?'#aebfbd':'#efb781';
    const text=node.status==='weigh'?`[${node.left.join(', ')}] vs [${node.right.join(', ')}] / ${node.remaining} suspects`:node.status==='identified'?`Coin ${node.suspect.coin} is ${node.suspect.kind}.`:'Impossible under the recorded observations.';
    svg+=`<text data-node="${node.id}" x="${x}" y="${y}" fill="${color}" font-size="12">${incoming} / ${text}</text>`;
  });
  return svg+`<text x="22" y="${height-22}" font-size="11" fill="#aebfbd">All branches shown. Exact minimum worst-case depth; average depth is not optimized.</text></g></svg>`;
}
