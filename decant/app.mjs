import {make,pour,plan,toSVG} from './core.mjs';
const $=id=>document.getElementById(id);
const presets={split:{caps:[8,5,3],start:[8,0,0],goal:[4,4,0]},gentle:{caps:[4,3,1],start:[4,0,0],goal:[2,2,0]},odd:{caps:[6,4,2],start:[6,0,0],goal:[3,3,0]},partial:{caps:[10,7,3],start:[6,4,0],goal:[5,5,0]}};
let initial=make(),states=[initial],goal=[4,4,0],moves=[],selected=null,analysis,hintShown=false;
const current=()=>states.at(-1);
const quantity=(n,unit)=>`${n} ${unit}${n===1?'':'s'}`;
const say=text=>{$('message').textContent=text;};
function render(){
 const state=current(),strategy=$('strategy').value;
 analysis=plan(state,goal,{strategy});
 const done=analysis.reachable&&analysis.moves.length===0,unit=96/Math.max(...state.capacities);
 $('total').textContent=`${quantity(state.volumes.reduce((a,b)=>a+b,0),'unit')} on the table`;
 $('goal').textContent=`[${goal.join(', ')}]`;
 $('jugs').replaceChildren(...state.volumes.map((volume,i)=>{
  const button=document.createElement('button');button.type='button';button.className='jug';button.dataset.jug=String(i+1);
  const chosen=selected===i+1,receives=selected!==null&&!chosen&&volume<state.capacities[i];
  button.disabled=selected===null?volume===0:!chosen&&!receives;
  if(chosen)button.classList.add('selected');if(receives)button.classList.add('can-receive');
  button.setAttribute('aria-pressed',String(chosen));
  button.setAttribute('aria-label',`Jug ${i+1}, ${volume} of ${state.capacities[i]} units, goal ${goal[i]}. ${chosen?'Cancel selection':selected===null?'Select source':`Pour from jug ${selected}`}.`);
  const title=document.createElement('span');title.className='jug-title';title.textContent=`Jug ${i+1}`;button.append(title);
  const glass=document.createElement('span');glass.className='glass';
  glass.innerHTML=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 168" aria-hidden="true"><rect x="22" y="${128-volume*unit}" width="76" height="${volume*unit}" fill="#80c5c3"/><path d="M20 ${128-state.capacities[i]*unit}V128H100V${128-state.capacities[i]*unit}" fill="none" stroke="${done?'#edba83':'#afc7c6'}" stroke-width="2"/><path d="M14 ${128-goal[i]*unit}H106" fill="none" stroke="#edba83" stroke-width="2" stroke-dasharray="4 4"/></svg>`;
  button.append(glass);
  for(const [tag,className,text] of [['strong','volume',String(volume)],['span','capacity',`of ${state.capacities[i]}`],['span','goal-label',`Goal ${goal[i]}`],['span','action-label',chosen?'Cancel':selected===null?(volume?'Select':'Empty'):(receives?'Pour in':'Full')]]){
   const element=document.createElement(tag);element.className=className;element.textContent=text;button.append(element);
  }
  return button;
 }));
 $('pours-made').textContent=String(moves.length);$('handled').textContent=String(moves.reduce((sum,move)=>sum+move.amount,0));
 $('undo').disabled=$('reset').disabled=moves.length===0;
 $('hint').disabled=!analysis.reachable||done;$('apply-hint').disabled=!hintShown||!analysis.reachable||done;
 $('save').disabled=!analysis.reachable;
 if(done){$('remaining').textContent='The exact split is on the table.';}
 else if(!analysis.reachable){
  const wanted=goal.reduce((a,b)=>a+b,0);
  $('remaining').textContent=wanted!==analysis.total?`This goal asks for ${wanted} units, but only ${analysis.total} are on the table.`:'That split cannot be reached from here with full pours. Undo or reset to try another start.';
 }else $('remaining').textContent=`From here: ${quantity(analysis.moves.length,'pour')} and ${quantity(analysis.transferred,'transferred unit')} along the ${strategy==='water'?'least-transfer':'fewest-pour'} route.`;
 const next=analysis.moves?.[0];
 $('hint-text').textContent=hintShown&&next?`Pour jug ${next.source} into jug ${next.target}: ${quantity(next.amount,'unit')}.`:'';
 const shown=moves.slice(-20);
 $('history-caption').textContent=moves.length>20?`Showing the latest 20 of ${moves.length} pours; undo retains the whole attempt.`:moves.length?'Every pour in this attempt.':'No pours yet.';
 $('history').start=Math.max(1,moves.length-19);
 $('history').replaceChildren(...shown.map((move,index)=>{
  const item=document.createElement('li'),at=moves.length-shown.length+index+1;
  item.textContent=`${move.source} to ${move.target}, ${quantity(move.amount,'unit')} · [${states[at].volumes.join(', ')}]`;return item;
 }));
 $('plan-note').textContent=analysis.reachable?`This is the ${strategy==='water'?'least-transfer':'fewest-pour'} plan from the current fill, not a record of your past pours. Saving it does not change the table.`:'Every reachable distribution was checked. There is no route to draw for this goal.';
 $('route-details').hidden=!analysis.reachable;
 $('route').innerHTML=analysis.reachable?toSVG(analysis):'';
 $('atlas').replaceChildren(...analysis.states.map(row=>{
  const item=document.createElement('li');item.textContent=`[${row.volumes.join(', ')}] · ${quantity(row.depth,'pour')}`;return item;
 }));
}
function load(caps,start,wanted){
 const next=make(caps,start),checked=plan(next,wanted,{strategy:$('strategy').value});
 // Validate the whole draft before replacing the attempt or its form fields.
 initial=next;states=[next];goal=checked.goal;moves=[];selected=null;hintShown=false;
 for(const [prefix,values] of [['cap',caps],['start',start],['goal',goal]])values.forEach((value,i)=>{$(`${prefix}-${i+1}`).value=String(value);});
 $('config-error').textContent='';render();
 say(analysis.reachable&&analysis.moves.length===0?'The starting fill already matches the goal.':'Choose a source jug, then a destination. Every pour runs all the way.');
}
function play(source,target){
 const before=current(),after=pour(before,source,target),amount=before.volumes[source-1]-after.volumes[source-1];
 states.push(after);moves.push({source,target,amount});selected=null;hintShown=false;render();
 say(analysis.reachable&&analysis.moves.length===0?`Split complete in ${quantity(moves.length,'pour')}. You handled ${quantity(moves.reduce((sum,move)=>sum+move.amount,0),'unit')}.`:`Poured ${quantity(amount,'unit')} from jug ${source} into jug ${target}.`);
}
$('jugs').addEventListener('click',event=>{
 const button=event.target.closest('button[data-jug]');if(!button||button.disabled)return;
 const jug=Number(button.dataset.jug);
 if(selected===null){selected=jug;render();say(`Jug ${jug} selected. Choose a destination, or select it again to cancel.`);}
 else if(selected===jug){selected=null;render();say('Selection cancelled. Choose a source jug.');}
 else play(selected,jug);
 $('jugs').querySelector(`[data-jug="${jug}"]`).focus({preventScroll:true});
});
$('undo').addEventListener('click',()=>{if(!moves.length)return;states.pop();moves.pop();selected=null;hintShown=false;render();say('Undid the last pour.');});
$('reset').addEventListener('click',()=>{states=[initial];moves=[];selected=null;hintShown=false;render();say('Original starting fill restored.');});
$('hint').addEventListener('click',()=>{if(!analysis.moves?.length)return;hintShown=true;render();});
$('apply-hint').addEventListener('click',()=>{if(!hintShown||!analysis.moves?.length)return;const next=analysis.moves[0];play(next.source,next.target);});
$('strategy').addEventListener('change',()=>{hintShown=false;render();say(`Planner now minimizes ${$('strategy').value==='water'?'transferred water, then pour count':'pour count'}. Your attempt is unchanged.`);});
for(const button of document.querySelectorAll('[data-preset]'))button.addEventListener('click',()=>{const preset=presets[button.dataset.preset];load(preset.caps,preset.start,preset.goal);});
$('config-form').addEventListener('submit',event=>{
 event.preventDefault();const values=prefix=>[1,2,3].map(i=>$(`${prefix}-${i}`).valueAsNumber);
 try{load(values('cap'),values('start'),values('goal'));}catch(error){$('config-error').textContent=error.message;}
});
$('config-form').addEventListener('input',()=>{$('config-error').textContent='';});
$('save').addEventListener('click',()=>{
 if(!analysis.reachable)return;
 const url=URL.createObjectURL(new Blob([toSVG(analysis)],{type:'image/svg+xml'}));
 const link=document.createElement('a');link.href=url;link.download='decant-remaining-route.svg';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
});
load(presets.split.caps,presets.split.start,presets.split.goal);
