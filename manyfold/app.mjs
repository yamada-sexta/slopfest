import {compile,analyze,select,toSVG,profile,profileToSVG} from './core.mjs';
const $=id=>document.getElementById(id);
const presets={brackets:{source:'S -> SS | a',word:'aaaaaa',start:'S'},fork:{source:'S -> AB | BA\nA -> a\nB -> a',word:'aa',start:'S'},forty:{source:'S -> SS | a',word:'a'.repeat(40),start:'S'},none:{source:'S -> AB\nA -> a\nB -> b',word:'aa',start:'S'}};
let receipt,census,chosen,mode='tree';
const bracket=node=>node.terminal?`(${node.symbol} ${node.terminal})`:`(${node.symbol} ${node.children.map(bracket).join(' ')})`;
function table(id,rows){
  $(id).replaceChildren(...rows.map(values=>{const row=document.createElement('tr');for(const value of values){const cell=document.createElement('td');cell.textContent=value;row.append(cell);}return row;}));
}
function draw(){
  const empty=receipt.count==='0',tree=mode==='tree';
  $('count').textContent=receipt.count;$('count-label').textContent=receipt.count==='1'?'derivation':'derivations';
  $('loaded-start').textContent=`Start ${receipt.start}`;$('loaded-word').textContent=receipt.word||'(empty)';
  $('status').textContent=empty?'No complete parse for the loaded word.':tree?'Choose any tree in this forest by its exact index.':`${census.nodes.length} participating labeled spans; ${census.nodes.filter(node=>node.forced).length} appear in every tree.`;
  $('view-tree').setAttribute('aria-pressed',String(tree));$('view-profile').setAttribute('aria-pressed',String(!tree));
  $('tree-controls').hidden=!tree;$('tree-details').hidden=!tree||empty;$('census-details').hidden=tree;
  $('empty').hidden=!empty;
  for(const id of ['tree-index','choose','first','previous','next','last'])$(id).disabled=empty;
  if(!empty){$('first').disabled=$('previous').disabled=chosen.index==='0';$('next').disabled=$('last').disabled=BigInt(chosen.index)===BigInt(receipt.count)-1n;}
  $('index-current').textContent=empty?'No tree index available.':`Selected index ${chosen.index} / last index ${BigInt(receipt.count)-1n}`;
  $('view-note').textContent=tree?'Circle labels are nonterminals; orange letters are the word. Scroll inside the drawing to inspect a large tree.':'Gold spans occur in every tree, although their subtrees can vary. The drawing shows up to 64 rows with an explicit omission gap; exact tables and JSON retain the full census.';
  $('drawing').innerHTML=empty?'':tree?toSVG(chosen):profileToSVG(census);
  $('tree-text').textContent=empty?'':bracket(chosen.tree);
  $('save-svg').disabled=empty;$('save-svg').textContent=tree?'Save tree SVG':'Save census SVG';
}
function load(source,start,word,replaceFields=false){
  // Compute every result before replacing the loaded forest or the user's drafts.
  const next=analyze(compile(source,{start}),word),nextCensus=profile(next),nextTree=next.count==='0'?null:select(next);
  receipt=next;census=nextCensus;chosen=nextTree;
  if(replaceFields){$('source').value=source;$('start').value=start;$('word').value=word;}
  $('tree-index').value='0';$('config-error').textContent='';$('index-error').textContent='';
  table('nodes',census.nodes.map(node=>[`${node.symbol} [${node.from},${node.to})`,node.trees,node.share,node.forced?'yes':'no']));
  table('productions',census.productions.map(row=>[`${row.head} -> ${row.body}`,row.uses,row.mean??'undefined (empty forest)']));
  $('chart').textContent=receipt.cells.map(cell=>`${cell.symbol} [${cell.from},${cell.to}): ${cell.count}`).join('\n')||'No nonzero inside counts.';
  draw();
}
function choose(index){
  if(receipt.count==='0')return;
  try{const next=select(receipt,index);chosen=next;$('tree-index').value=next.index;$('index-error').textContent='';draw();}
  catch(error){$('index-error').textContent=error.message;}
}
$('grammar-form').addEventListener('submit',event=>{event.preventDefault();try{load($('source').value,$('start').value,$('word').value);}catch(error){$('config-error').textContent=error.message;}});
$('grammar-form').addEventListener('input',()=>{$('config-error').textContent='';});
for(const button of document.querySelectorAll('[data-preset]'))button.addEventListener('click',()=>{const p=presets[button.dataset.preset];load(p.source,p.start,p.word,true);});
$('index-form').addEventListener('submit',event=>{event.preventDefault();choose($('tree-index').value);});
$('tree-index').addEventListener('input',()=>{$('index-error').textContent='';});
$('first').addEventListener('click',()=>choose('0'));
$('previous').addEventListener('click',()=>{if(chosen&&chosen.index!=='0')choose(String(BigInt(chosen.index)-1n));});
$('next').addEventListener('click',()=>{if(chosen&&BigInt(chosen.index)+1n<BigInt(receipt.count))choose(String(BigInt(chosen.index)+1n));});
$('last').addEventListener('click',()=>{if(chosen)choose(String(BigInt(receipt.count)-1n));});
for(const view of ['tree','profile'])$('view-'+view).addEventListener('click',()=>{mode=view;draw();});
function save(contents,type,name){
  const url=URL.createObjectURL(new Blob([contents],{type})),link=document.createElement('a');link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
$('save-svg').addEventListener('click',()=>{if(receipt.count==='0')return;save(mode==='tree'?toSVG(chosen):profileToSVG(census),'image/svg+xml',mode==='tree'?'manyfold-tree.svg':'manyfold-census.svg');});
$('save-json').addEventListener('click',()=>save(JSON.stringify(mode==='tree'?{analysis:receipt,selected:chosen}:{analysis:receipt,profile:census},null,2),'application/json',mode==='tree'?'manyfold-tree.json':'manyfold-census.json'));
load(presets.brackets.source,presets.brackets.start,presets.brackets.word,true);
