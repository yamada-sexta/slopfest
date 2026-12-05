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
