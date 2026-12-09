const programs=new WeakSet(),charts=new WeakMap(),trees=new WeakSet();
const freeze=value=>{if(value&&typeof value==='object'){Object.values(value).forEach(freeze);Object.freeze(value);}return value;};
const key=(symbol,from,to)=>`${symbol}:${from}:${to}`;
export function compile(source,{start='S'}={}){
  if(typeof source!=='string'||source.length>4096)throw new RangeError('Use at most 4,096 source characters.');
  if(typeof start!=='string'||!/^[A-Z]$/.test(start))throw new RangeError('The start symbol must be one uppercase letter.');
  const rules=[],seen=new Set();
  source.split(/\r?\n/).forEach((raw,line)=>{
    const text=raw.split('#')[0].trim();if(!text)return;
    const fail=message=>{throw new SyntaxError(`Line ${line+1}: ${message}`);};
    const match=/^([A-Z])\s*->\s*(.*)$/.exec(text);if(!match)fail('Use A -> BC | a.');
    for(const alternative of match[2].split('|')){
      const body=alternative.trim();if(!/^([A-Z]{2}|[a-z])$/.test(body))fail('An alternative is two uppercase symbols or one lowercase terminal.');
      const head=match[1],id=`${head}:${body}`;if(seen.has(id))fail(`Duplicate alternative ${head} -> ${body}.`);
      seen.add(id);rules.push({head,body});if(rules.length>128)fail('Use at most 128 alternatives.');
    }
  });
  const defined=new Set(rules.map(rule=>rule.head));
  if(!defined.has(start))throw new SyntaxError(`Start symbol ${start} has no rules.`);
  for(const {body} of rules)if(body.length===2)for(const symbol of body)if(!defined.has(symbol))throw new SyntaxError(`Symbol ${symbol} has no rules.`);
  const program=freeze({start,rules});programs.add(program);return program;
}
export function analyze(program,word){
  if(!programs.has(program))throw new TypeError('Use a program from compile.');
  if(typeof word!=='string'||!/^[a-z]*$/.test(word)||word.length>40)throw new RangeError('Use 0–40 lowercase letters as the word.');
  const chart=new Map(),cells=[];
  for(let length=1;length<=word.length;length++)for(let from=0;from+length<=word.length;from++){
    const to=from+length;
    for(const {head,body} of program.rules){
      let count=0n;
      if(length===1&&body===word[from])count=1n;
      else if(body.length===2)for(let split=from+1;split<to;split++)count+=(chart.get(key(body[0],from,split))??0n)*(chart.get(key(body[1],split,to))??0n);
      if(count){const id=key(head,from,to);chart.set(id,(chart.get(id)??0n)+count);}
    }
    for(const symbol of [...new Set(program.rules.map(rule=>rule.head))].sort()){
      const count=chart.get(key(symbol,from,to));if(count)cells.push({symbol,from,to,count:String(count)});
    }
  }
  const result=freeze({start:program.start,rules:program.rules,word,count:String(chart.get(key(program.start,0,word.length))??0n),cells});
  charts.set(result,{program,chart});return result;
}
export function select(receipt,index='0'){
  if(!charts.has(receipt))throw new TypeError('Use a receipt from analyze.');
  if(typeof index==='bigint')index=String(index);
  if(typeof index!=='string'||!/^(0|[1-9][0-9]*)$/.test(index)||index.length>512)throw new RangeError('Use a nonnegative decimal index string or BigInt.');
  const rank=BigInt(index);if(rank>=BigInt(receipt.count))throw new RangeError(`Tree index must be below ${receipt.count}.`);
  const {program,chart}=charts.get(receipt);
  function choose(symbol,from,to,at){
    for(const {head,body} of program.rules){
      if(head!==symbol)continue;
      if(to-from===1&&body===receipt.word[from]){
        if(at===0n)return {symbol,from,to,terminal:body,children:[]};at--;continue;
      }
      if(body.length!==2)continue;
      for(let split=from+1;split<to;split++){
        const left=chart.get(key(body[0],from,split))??0n,right=chart.get(key(body[1],split,to))??0n,block=left*right;
        if(at>=block){at-=block;continue;}
        return {symbol,from,to,children:[choose(body[0],from,split,at/right),choose(body[1],split,to,at%right)]};
      }
    }
    throw new Error('The chart has no tree at this index.');
  }
  const result=freeze({start:receipt.start,word:receipt.word,count:receipt.count,index,tree:choose(receipt.start,0,receipt.word.length,rank)});
  trees.add(result);return result;
}
export function toSVG(receipt){
  if(!trees.has(receipt))throw new TypeError('Use a selected tree from select.');
  const rows=[];
  function visit(node,depth,parent){const at=rows.length;rows.push({node,depth,parent});node.children.forEach(child=>visit(child,depth+1,at));}
  visit(receipt.tree,0,null);
  const width=Math.max(480,receipt.word.length*40+48),depth=Math.max(...rows.map(row=>row.depth)),height=200+depth*56;
  const x=node=>24+(node.from+node.to)/2*40;
  let svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="Manyfold selected derivation tree"><rect width="${width}" height="${height}" fill="#1d2430"/><g font-family="monospace" fill="#eee4d0"><text x="24" y="28" font-size="18">MANYFOLD / ONE OF MANY</text><text x="24" y="51" font-size="12">Word: ${receipt.word}</text><text x="24" y="72" font-size="12">Derivations: ${receipt.count}</text><text x="24" y="93" font-size="12">Selected index: ${receipt.index} (zero-based)</text>`;
  for(const {node,depth,parent} of rows)if(parent!==null){const p=rows[parent];svg+=`<path d="M${x(p.node)} ${126+p.depth*56}L${x(node)} ${98+depth*56}" fill="none" stroke="#7c8f9e"/>`;}
  rows.forEach(({node,depth},i)=>{
    const y=112+depth*56;
    svg+=`<circle data-node="${i}" cx="${x(node)}" cy="${y}" r="14" fill="#2c3e4d" stroke="#92c6ba"/><text x="${x(node)}" y="${y+4}" text-anchor="middle" font-size="14">${node.symbol}</text>`;
    if(node.terminal)svg+=`<text data-leaf="${node.from}" x="${x(node)}" y="${y+34}" text-anchor="middle" fill="#efb77e" font-size="16">${node.terminal}</text>`;
  });
  return svg+`<text x="24" y="${height-18}" font-size="11" fill="#b7c5c7">Every leaf shown / alternatives, split, left tree, right tree</text></g></svg>`;
}

const profiles=new WeakSet();
const ratio=(numerator,denominator)=>{
  let a=numerator,b=denominator;while(b){[a,b]=[b,a%b];}
  return `${numerator/a}/${denominator/a}`;
};
export function profile(receipt){
  if(!charts.has(receipt))throw new TypeError('Use a receipt from analyze.');
  const {program,chart}=charts.get(receipt),total=BigInt(receipt.count),outside=new Map(),uses=program.rules.map(()=>0n);
  if(total)outside.set(key(program.start,0,receipt.word.length),1n);
  const add=(id,count)=>{if(count)outside.set(id,(outside.get(id)??0n)+count);};
  // Descending spans send exact context counts to shorter children. Multiplying
  // a child's inside count by its outside count counts complete trees using it.
  for(let length=receipt.word.length;length>=1;length--)for(let from=0;from+length<=receipt.word.length;from++){
    const to=from+length;
    program.rules.forEach(({head,body},i)=>{
      const context=outside.get(key(head,from,to))??0n;if(!context)return;
      if(length===1&&body===receipt.word[from]){uses[i]+=context;return;}
      if(body.length!==2)return;
      for(let split=from+1;split<to;split++){
        const leftId=key(body[0],from,split),rightId=key(body[1],split,to),left=chart.get(leftId)??0n,right=chart.get(rightId)??0n;
        if(!left||!right)continue;
        uses[i]+=context*left*right;add(leftId,context*right);add(rightId,context*left);
      }
    });
  }
  const nodes=receipt.cells.flatMap(cell=>{
    const trees=BigInt(cell.count)*(outside.get(key(cell.symbol,cell.from,cell.to))??0n);
    return trees?[{symbol:cell.symbol,from:cell.from,to:cell.to,trees:String(trees),share:ratio(trees,total),forced:trees===total}]:[];
  });
  const productions=program.rules.map((rule,i)=>({...rule,uses:String(uses[i]),mean:total?ratio(uses[i],total):null}));
  const result=freeze({start:receipt.start,word:receipt.word,count:receipt.count,nodes,productions});profiles.add(result);return result;
}
export function profileToSVG(receipt,{maxRows=64}={}){
  if(!profiles.has(receipt))throw new TypeError('Use a receipt from profile.');
  if(!Number.isInteger(maxRows)||maxRows<2||maxRows>128)throw new RangeError('Choose 2–128 diagram rows.');
  if(receipt.count==='0')throw new RangeError('There is no forest to draw.');
  const total=BigInt(receipt.count),nodes=receipt.nodes;
  const first=Math.ceil(maxRows/2),last=Math.floor(maxRows/2);
  const rows=nodes.length>maxRows?[...nodes.slice(0,first),null,...nodes.slice(-last)]:nodes;
  const width=920,height=244+rows.length*28,axis=154,unit=562/receipt.word.length;
  const forced=nodes.filter(node=>node.forced).length;
  let svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="Manyfold span frequencies across all derivations"><rect width="${width}" height="${height}" fill="#1d2430"/><g font-family="monospace" fill="#eee4d0"><text x="24" y="28" font-size="18">MANYFOLD / WHAT EVERY TREE KNOWS</text><text x="24" y="51" font-size="12">Derivations: ${receipt.count}</text><text x="24" y="74" font-size="12">${nodes.length} participating labeled spans / ${forced} forced</text><text x="24" y="99" font-size="11">Bars mark spans. Shade and ≈% show frequency. Gold = forced.</text><text x="24" y="120" font-size="11">Hover for exact counts and fractions; text and JSON keep the full census.</text><text x="24" y="155" font-size="12">Symbol [from,to)</text><text x="740" y="155" font-size="12">Share of trees</text>`;
  [...receipt.word].forEach((letter,i)=>{svg+=`<text x="${axis+(i+.5)*unit}" y="153" text-anchor="middle" font-size="12">${letter}</text><text x="${axis+(i+.5)*unit}" y="173" text-anchor="middle" font-size="10" fill="#b7c5c7">${i}</text>`;});
  rows.forEach((node,i)=>{
    const y=190+i*28;
    if(!node){svg+=`<text x="24" y="${y+14}" font-size="12" fill="#efb77e">… ${nodes.length-maxRows} labeled spans omitted …</text>`;return;}
    const count=BigInt(node.trees),percent=count*10000n/total;
    const frequency=node.forced?'100% / forced':percent===0n?'&lt;0.01%':`≈${percent/100n}.${String(percent%100n).padStart(2,'0')}%`;
    const opacity=node.forced?1:.25+Number(count*1000n/total)/1000*.75;
    svg+=`<g data-span="${node.symbol}:${node.from}:${node.to}"><title>${node.trees} of ${receipt.count} trees; exact share ${node.share}</title><text x="24" y="${y+14}" font-size="12">${node.symbol} [${node.from},${node.to})</text><rect x="${axis+node.from*unit}" y="${y}" width="${(node.to-node.from)*unit}" height="20" rx="3" fill="${node.forced?'#efb77e':'#92c6ba'}" opacity="${opacity}"/><text x="740" y="${y+14}" font-size="12">${frequency}</text></g>`;
  });
  return svg+`<text x="24" y="${height-24}" font-size="11" fill="#b7c5c7">Summary covers the whole forest. A production's average uses may exceed one.</text></g></svg>`;
}
