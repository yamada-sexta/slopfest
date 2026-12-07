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
