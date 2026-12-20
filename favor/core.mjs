const receipts=new WeakSet();
const freeze=value=>{if(value&&typeof value==='object'){Object.values(value).forEach(freeze);Object.freeze(value);}return value;};
export const EXAMPLE=freeze({left:[[1,2,3,4],[2,3,4,1],[3,4,1,2],[4,1,2,3]],right:[[2,3,4,1],[3,4,1,2],[4,1,2,3],[1,2,3,4]]});
export function analyze(preferences=EXAMPLE){
  if(!preferences||!Array.isArray(preferences.left)||!Array.isArray(preferences.right))throw new RangeError('Use left and right preference arrays.');
  const n=preferences.left.length;
  if(n<1||n>7||preferences.right.length!==n)throw new RangeError('Use two equal groups of 1–7 participants.');
  const read=(rows,side)=>Array.from(rows,(row,i)=>{
    if(!Array.isArray(row)||row.length!==n)throw new RangeError(`${side} ${i+1}: rank every participant on the other side.`);
    const copy=Array.from(row);
    if(copy.some(id=>!Number.isInteger(id)||id<1||id>n)||new Set(copy).size!==n)throw new RangeError(`${side} ${i+1}: use each ID from 1 to ${n} exactly once.`);
    return copy;
  });
  const left=read(preferences.left,'Left'),right=read(preferences.right,'Right');
  const ranks=rows=>rows.map(row=>Array.from({length:n},(_,i)=>row.indexOf(i+1)));
  const leftRank=ranks(left),rightRank=ranks(right);
  function proposals(proposing){
    const offers=proposing==='left'?left:right,receiverRank=proposing==='left'?rightRank:leftRank;
    const held=Array(n).fill(null),paired=Array(n).fill(null),next=Array(n).fill(0),trace=[];
    for(let from=paired.indexOf(null);from!==-1;from=paired.indexOf(null)){
      const to=offers[from][next[from]++]-1,old=held[to];
      const accepted=old===null||receiverRank[to][from]<receiverRank[to][old];
      if(accepted){if(old!==null)paired[old]=null;held[to]=from;paired[from]=to;}
      const matching=(proposing==='left'?paired:held).map(id=>id===null?null:id+1);
      trace.push({step:trace.length+1,from:from+1,to:to+1,accepted,displaced:accepted&&old!==null?old+1:null,heldBy:held[to]+1,matching});
    }
    return {proposing,matching:(proposing==='left'?paired:held).map(id=>id+1),trace};
  }
  const leftRun=proposals('left'),rightRun=proposals('right'),stable=[],candidate=[],used=new Set();let tested=0;
  function enumerate(){
    if(candidate.length<n){for(let id=1;id<=n;id++)if(!used.has(id)){used.add(id);candidate.push(id);enumerate();candidate.pop();used.delete(id);}return;}
    tested++;const inverse=Array(n);candidate.forEach((id,i)=>{inverse[id-1]=i;});
    for(let i=0;i<n;i++)for(let j=0;j<n;j++)if(leftRank[i][j]<leftRank[i][candidate[i]-1]&&rightRank[j][i]<rightRank[j][inverse[j]])return;
    stable.push([...candidate]);
  }
  enumerate();
  const pairCounts=Array.from({length:n},()=>Array(n).fill(0));
  for(const matching of stable)matching.forEach((id,i)=>{pairCounts[i][id-1]++;});
  const forced=[];pairCounts.forEach((row,i)=>row.forEach((count,j)=>{if(count===stable.length)forced.push({left:i+1,right:j+1});}));
  const result=freeze({n,left,right,tested,leftRun,rightRun,stable,pairCounts,forced});receipts.add(result);return result;
}
export function toSVG(receipt){
  if(!receipts.has(receipt))throw new TypeError('Use a receipt from analyze.');
  const {n,left,right,stable,pairCounts,leftRun,rightRun,forced}=receipt,width=Math.max(600,140+n*72),height=234+n*72;
  let svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="Favor stable partner map"><rect width="${width}" height="${height}" fill="#17282d"/><g font-family="monospace" fill="#eee6d3"><text x="24" y="28" font-size="18">FAVOR / SAME RANKS, DIFFERENT OFFERS</text><text x="24" y="54" font-size="12">${stable.length} stable outcome${stable.length===1?'':'s'} / ${receipt.tested} complete pairings checked / ${n} per side</text><text x="24" y="78" font-size="11">Cell ranks: left / right. Small count: stable outcomes using the pair.</text><text x="24" y="100" font-size="11">Gold border: left proposes. Teal border: right proposes.</text><text x="24" y="122" font-size="11">Dash: absent from every stable outcome.</text>`;
  for(let i=0;i<n;i++){
    svg+=`<text x="${140+i*72}" y="158" text-anchor="middle" font-size="16">R${i+1}</text><text x="44" y="${213+i*72}" font-size="16">L${i+1}</text>`;
    for(let j=0;j<n;j++){
      const count=pairCounts[i][j],x=108+j*72,y=176+i*72,l=leftRun.matching[i]===j+1,r=rightRun.matching[i]===j+1;
      svg+=`<g data-pair="${i+1}:${j+1}"><title>L${i+1} and R${j+1}: ${count} of ${stable.length} stable outcomes; left rank ${left[i].indexOf(j+1)+1}; right rank ${right[j].indexOf(i+1)+1}</title><rect x="${x}" y="${y}" width="64" height="64" rx="6" fill="${count?'#29424a':'#1c3036'}" stroke="${l?'#efb77e':'#405d65'}" stroke-width="${l?3:1}"/>`;
      if(r)svg+=`<rect x="${x+5}" y="${y+5}" width="54" height="54" rx="3" fill="none" stroke="#8dd1c5" stroke-width="2"/>`;
      svg+=count?`<text x="${x+32}" y="${y+29}" text-anchor="middle" font-size="16">${left[i].indexOf(j+1)+1} / ${right[j].indexOf(i+1)+1}</text><text x="${x+32}" y="${y+49}" text-anchor="middle" fill="#b6cacb" font-size="12">${count}×</text>`:`<text x="${x+32}" y="${y+37}" text-anchor="middle" fill="#82999f" font-size="16">—</text>`;
      svg+='</g>';
    }
  }
  const note=forced.length?'In every stable outcome: '+forced.map(pair=>`L${pair.left}–R${pair.right}`).join(', '):'No pair occurs in every stable outcome.';
  return svg+`<text x="24" y="${height-24}" font-size="11" fill="#b6cacb">${note}</text></g></svg>`;
}
