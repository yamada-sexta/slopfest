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

const repairs=new WeakSet();
export function repair(receipt,pairing){
  if(!receipts.has(receipt))throw new TypeError('Use a receipt from analyze.');
  const {n,left,right,stable}=receipt;
  if(!Array.isArray(pairing)||pairing.length!==n)throw new RangeError('Supply one right ID for every left participant.');
  const initial=Array.from(pairing);
  if(initial.some(id=>!Number.isInteger(id)||id<1||id>n)||new Set(initial).size!==n)throw new RangeError(`Pairing must use every right ID from 1 to ${n} exactly once.`);
  const encode=matching=>matching.join(','),goals=new Set(stable.map(encode));
  const nodes=[{matching:initial,depth:0,parent:null,swap:null}],seen=new Set([encode(initial)]),nearest=[];
  let best=goals.has(encode(initial))?0:Infinity,goalIndex=best===0?0:null;
  if(best===0)nearest.push(initial);
  // Breadth first, with ordered exchanges. Complete the whole first goal layer
  // to retain every nearest outcome; the first discovered goal has the earliest
  // shortest exchange word. No state at the goal depth is expanded.
  for(let head=0;head<nodes.length;head++){
    const node=nodes[head];if(node.depth>=best)continue;
    for(let a=0;a<n;a++)for(let b=a+1;b<n;b++){
      const next=[...node.matching];[next[a],next[b]]=[next[b],next[a]];
      const key=encode(next);if(seen.has(key))continue;
      seen.add(key);const index=nodes.length,depth=node.depth+1;
      nodes.push({matching:next,depth,parent:head,swap:[a+1,b+1]});
      if(goals.has(key)){best=depth;nearest.push(next);if(goalIndex===null)goalIndex=index;}
    }
  }
  if(goalIndex===null)throw new Error('No stable destination was found.');
  function blocking(matching){
    const result=[];
    for(let i=0;i<n;i++)for(const id of left[i].slice(0,left[i].indexOf(matching[i]))){
      const held=matching.indexOf(id)+1,ranking=right[id-1];
      if(ranking.indexOf(i+1)<ranking.indexOf(held))result.push({left:i+1,right:id});
    }
    return result.sort((a,b)=>a.left-b.left||a.right-b.right);
  }
  const path=[];for(let at=goalIndex;at!==null;at=nodes[at].parent)path.push(nodes[at]);path.reverse();
  const frames=path.map((node,step)=>({step,matching:node.matching,swap:node.swap,blocking:blocking(node.matching)}));
  nearest.sort((a,b)=>encode(a).localeCompare(encode(b)));
  const result=freeze({n,left,right,initial,minimumSwaps:best,visited:nodes.length,nearest,frames});repairs.add(result);return result;
}
export function repairToSVG(receipt){
  if(!repairs.has(receipt))throw new TypeError('Use a receipt from repair.');
  const cards=receipt.frames.map(frame=>({frame,height:108+20*Math.max(1,Math.ceil(frame.blocking.length/10))}));
  const height=150+cards.reduce((sum,card)=>sum+card.height+12,0);
  let svg=`<svg xmlns="http://www.w3.org/2000/svg" width="820" height="${height}" viewBox="0 0 820 ${height}" role="img" aria-label="Favor shortest partner-exchange route"><rect width="820" height="${height}" fill="#17282d"/><g font-family="monospace" fill="#eee6d3"><text x="24" y="28" font-size="18">FAVOR / EXCHANGING PARTNERS</text><text x="24" y="53" font-size="12">${receipt.minimumSwaps} partner exchange${receipt.minimumSwaps===1?'':'s'} / ${receipt.nearest.length} nearest stable outcome${receipt.nearest.length===1?'':'s'}</text><text x="24" y="76" font-size="11">Swaps are arbitrary reassignment; they need not make both sides happier.</text>`;
  let y=96;
  for(const {frame,height:cardHeight} of cards){
    const action=frame.swap?`exchange partners of L${frame.swap[0]} and L${frame.swap[1]}`:'given pairing';
    svg+=`<g data-step="${frame.step}"><rect x="24" y="${y}" width="772" height="${cardHeight}" rx="8" fill="#213b43" stroke="#405d65"/><text x="40" y="${y+25}" font-size="14">${frame.step} / ${action}</text><text x="40" y="${y+52}" font-size="16" fill="#8dd1c5">${frame.matching.map((id,i)=>`L${i+1}–R${id}`).join('  ')}</text><text x="40" y="${y+77}" font-size="12">Blocking duos: ${frame.blocking.length}</text>`;
    const lines=[];for(let i=0;i<frame.blocking.length;i+=10)lines.push(frame.blocking.slice(i,i+10).map(pair=>`L${pair.left}–R${pair.right}`).join(', '));
    if(!lines.length)lines.push('Stable: no duo mutually prefers each other to its assigned partners.');
    lines.forEach((line,i)=>{svg+=`<text x="40" y="${y+99+i*20}" font-size="12" fill="${frame.blocking.length?'#efb77e':'#8dd1c5'}">${line}</text>`;});
    svg+='</g>';y+=cardHeight+12;
  }
  return svg+`<text x="24" y="${height-22}" font-size="11" fill="#b6cacb">All steps and blocking duos shown. Tie: earliest shortest exchange word.</text></g></svg>`;
}
