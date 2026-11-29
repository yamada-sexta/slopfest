import { run, analyze, route, routePair, toSVG } from './core.mjs';
const $ = id => document.getElementById(id);
let journey = run('',8);
const current = () => journey.frames.at(-1);
const selection = () => ({card:Number($('card').value),partner:$('pair').checked?Number($('partner').value):null});
const say = text => { $('message').textContent = text; };
function render() {
  const {card,partner} = selection(), final = current(), report = analyze(journey);
  $('beat').textContent = `${journey.word.length} / 128 shuffles`;
  $('applied').textContent = journey.word || '(empty) · fresh deck';
  $('following').textContent = `Card ${card} is at position ${final.cards.indexOf(card)+1}.` + (partner===null?'':` Card ${partner} is at position ${final.cards.indexOf(partner)+1}.`);
  $('cards').replaceChildren(...final.cards.map((id,index)=>{
    const button = document.createElement('button'); button.type='button'; button.className='card'; button.dataset.card=id;
    if(id===card) button.classList.add('first'); if(id===partner) button.classList.add('second');
    button.setAttribute('aria-pressed',String(id===card));
    button.setAttribute('aria-label',`Card ${id}, position ${index+1}${id===card?', first followed card':id===partner?', second followed card':''}`);
    for(const [className,text] of [['id',String(id)],['position',`pos ${index+1}`],['tag',id===card?'First':id===partner?'Second':'']]) {
      const span=document.createElement('span');span.className=className;span.textContent=text;button.append(span);
    }
    return button;
  }));
  $('undo').disabled=!journey.word; $('fresh').disabled=!journey.word;
  $('out').disabled=$('in').disabled=journey.word.length===128;
  $('second').hidden=$('second').disabled=!$('pair').checked;
  $('period').textContent=`Repeat the whole applied word ${report.order} ${report.order==='1'?'time':'times'} to restore the fresh deck.`;
  $('cycles').textContent=`Position cycles: ${report.cycles.map(cycle=>`(${cycle.join(' ')})`).join(' ')}`;
  $('trace').innerHTML=toSVG(journey,{card,partner});
}
function load(word) {
  const next=run(word,journey.size); // Validate before replacing the loaded deck.
  journey=next; $('word').value=word;
  $('word-error').textContent=''; $('route-error').textContent=''; render();
}
function deal(size) {
  const next=run('',size), before=selection();
  const card=Math.min(before.card||1,size), candidate=Math.min((before.partner??Number($('partner').value))||size,size);
  const partner=candidate===card?(card===size?1:size):candidate;
  for(const [id,value] of [['card',card],['partner',partner]]) {
    $(id).replaceChildren(...next.frames[0].cards.map(number=>{
      const option=document.createElement('option');option.value=String(number);option.textContent=String(number);return option;
    }));
    $(id).value=String(value);
  }
  for(const [id,fallback] of [['target',size],['partner-target',1]]) {
    const value=$(id).valueAsNumber; $(id).max=String(size);
    $(id).value=String(Number.isInteger(value)&&value>=1?Math.min(value,size):fallback);
  }
  if($('target').value===$('partner-target').value) $('partner-target').value=$('target').value===String(size)?'1':String(size);
  journey=next; $('size').value=String(size); $('word').value='';
  for(const id of ['size-error','word-error','route-error']) $(id).textContent='';
  render(); say(`Fresh deck: ${size} numbered cards. Targets are positions counted from the top.`);
}
function follow(id) {
  const previous=Number($('card').value);
  if($('pair').checked&&Number($('partner').value)===id) $('partner').value=String(previous);
  $('card').value=String(id); $('route-error').textContent=''; render();
}
for(const [id,side] of [['out','O'],['in','I']]) $(id).addEventListener('click',()=>{
  if(journey.word.length===128) return;
  load(journey.word+side);say(`${side==='O'?'Out':'In'}-shuffle: the ${side==='O'?'top':'bottom'} half leads.`);
});
$('undo').addEventListener('click',()=>{if(journey.word){load(journey.word.slice(0,-1));say('Removed the last shuffle.');}});
$('fresh').addEventListener('click',()=>{load('');say('Back to the fresh deck. Followed cards and targets are kept.');});
$('size-form').addEventListener('submit',event=>{event.preventDefault();try{deal($('size').valueAsNumber);}catch(error){$('size-error').textContent=error.message;}});
$('word-form').addEventListener('submit',event=>{event.preventDefault();try{load($('word').value);say(`Replayed ${journey.word.length} shuffles from the fresh deck.`);}catch(error){$('word-error').textContent=error.message;}});
$('card').addEventListener('change',()=>{
  // Select changes have already replaced the old value. Recover it from the table.
  const previous=Number($('cards').querySelector('[aria-pressed="true"]').dataset.card);
  if($('pair').checked&&$('card').value===$('partner').value) $('partner').value=String(previous);
  $('route-error').textContent='';render();
});
$('partner').addEventListener('change',()=>{
  const previous=$('cards').querySelector('.second');
  if($('card').value===$('partner').value) $('card').value=previous.dataset.card;
  $('route-error').textContent='';render();
});
$('pair').addEventListener('change',()=>{
  if($('card').value===$('partner').value) $('partner').value=$('card').value===String(journey.size)?'1':String(journey.size);
  $('route-error').textContent='';render();
});
for(const id of ['target','partner-target']) $(id).addEventListener('input',()=>{$('route-error').textContent='';});
$('cards').addEventListener('click',event=>{
  const button=event.target.closest('button[data-card]');if(!button)return;
  const id=Number(button.dataset.card); follow(id);
  const selected=$('cards').querySelector('[aria-pressed="true"]');selected.focus({preventScroll:true});selected.scrollIntoView?.({block:'nearest',inline:'nearest'});
});
$('route-form').addEventListener('submit',event=>{
  event.preventDefault();
  try {
    const {card,partner}=selection(), target=$('target').valueAsNumber, second=$('partner-target').valueAsNumber;
    const planned=partner===null?route(current(),card,target):routePair(current(),[{card,target},{card:partner,target:second}]);
    if(planned.reachable===false){$('route-error').textContent=`Unreachable together: card ${card} at ${target}, card ${partner} at ${second}. Checked all ${planned.discovered} reachable ordered pairs. The deck is unchanged.`;return;}
    const extra=planned.word;load(journey.word+extra);
    say(extra?`Append ${extra} (${extra.length} ${extra.length===1?'shuffle':'shuffles'}). Card ${card} reaches position ${target}.${partner===null?'':` Card ${partner} reaches position ${second}.`}`:'Already there. No extra shuffle is needed.');
  }catch(error){$('route-error').textContent=error.message;}
});
$('example').addEventListener('click',()=>{
  $('pair').checked=true; deal(8);
  $('card').value='1';$('partner').value='8';$('target').value='3';$('partner-target').value='6';render();
  say('Double reveal ready: place card 1 at position 3 and card 8 at position 6. Press Find shortest route.');
});
$('save').addEventListener('click',()=>{
  const url=URL.createObjectURL(new Blob([toSVG(journey,selection())],{type:'image/svg+xml'}));
  const link=document.createElement('a');link.href=url;link.download='riffraff-shuffle.svg';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
});
deal(8);
