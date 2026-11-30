import test from 'node:test';
import assert from 'node:assert/strict';
import { encodeTable, decodeTable, tableURL } from '../links.mjs';

const single = {size:8,word:'IO',card:1,target:3,partner:null,partnerTarget:null};
const paired = {...single,partner:8,partnerTarget:6};

test('All 45760 single-card goals and 3136 eight-card pair goals round-trip exactly', () => {
  let singles=0,pairs=0;
  for(let size=2;size<=64;size+=2)for(let card=1;card<=size;card++)for(let target=1;target<=size;target++){
    const state={size,word:'OIO',card,target,partner:null,partnerTarget:null};
    assert.deepEqual(decodeTable(encodeTable(state)),state);singles++;
  }
  for(let card=1;card<=8;card++)for(let partner=1;partner<=8;partner++)for(let target=1;target<=8;target++)for(let partnerTarget=1;partnerTarget<=8;partnerTarget++){
    if(card===partner||target===partnerTarget)continue;
    const state={size:8,word:'IO',card,target,partner,partnerTarget};
    assert.deepEqual(decodeTable(encodeTable(state)),state);pairs++;
  }
  assert.equal(singles,45760);assert.equal(pairs,3136);
  assert.equal(encodeTable(paired),'#v=1&n=8&w=IO&c=1&t=3&p=8&q=6');
  assert.deepEqual(decodeTable('v=1&n=8&w=IO&c=1&t=3&p=8&q=6'),paired);
  // Distinct unreachable goals are valid shareable puzzles, not syntax errors.
  const impossible={...paired,word:'',target:1,partnerTarget:2};
  assert.deepEqual(decodeTable(encodeTable(impossible)),impossible);
  const maximum={size:64,word:'I'.repeat(128),card:64,target:1,partner:63,partnerTarget:2};
  assert.deepEqual(decodeTable(encodeTable(maximum)),maximum);
  assert.ok(encodeTable(maximum).length<512);
});

test('Decoding rejects unsupported, duplicate, partial, malformed and oversized fragments', () => {
  assert.equal(decodeTable(''),null);assert.equal(decodeTable('#'),null);
  assert.deepEqual(decodeTable('#t=3&c=1&w=%49%4F&n=8&v=1'),single);
  for(const fragment of [null,{},8,'x'.repeat(513),'#v=2&n=8&w=IO&c=1&t=3',
    '#n=8&w=IO&c=1&t=3','#v=1&n=8&c=1&t=3','#v=1&n=8&w=IO&c=1',
    '#v=1&n=8&w=IO&c=1&t=3&other=x','#v=1&n=8&w=IO&c=1&t=3&c=2',
    '#v=1&n=8&w=IO&c=1&t=3&%63=2','#v=1&n=8&w=IO&c=1&t=3&p=8',
    '#v=1&n=8&w=IO&c=1&t=3&q=6','#v=1&n=8&w=IO&c=1&t=3&p=&q=',
    '#v=1&n=3&w=IO&c=1&t=3','#v=1&n=66&w=IO&c=1&t=3',
    '#v=1&n=8&w=io&c=1&t=3','#v=1&n=8&w=%3Csvg%3E&c=1&t=3',
    '#v=1&n=8&w=O%20I&c=1&t=3','#v=1&n=8&w='+ 'O'.repeat(129)+'&c=1&t=3']) assert.throws(()=>decodeTable(fragment));
  for(const value of ['','0','-1','1.5','01','9','NaN','Infinity','99999999999999999999']){
    assert.throws(()=>decodeTable(`#v=1&n=8&w=IO&c=${value}&t=3`));
    assert.throws(()=>decodeTable(`#v=1&n=8&w=IO&c=1&t=${value}`));
  }
  assert.throws(()=>decodeTable('#v=1&n=8&w=IO&c=1&t=3&p=1&q=6'));
  assert.throws(()=>decodeTable('#v=1&n=8&w=IO&c=1&t=3&p=8&q=3'));
});

test('Encoding validates complete table states, normalizes inactive pairs and returns immutable data', () => {
  assert.deepEqual(decodeTable(encodeTable({size:8,word:'',card:1,target:8})),{size:8,word:'',card:1,target:8,partner:null,partnerTarget:null});
  for(const state of [null,{},[],{...single,size:undefined},{...single,word:undefined},{...single,size:'8'},
    {...single,word:null},{...single,card:0},{...single,target:9},{...single,partnerTarget:1},
    {...single,partner:8},{...paired,partner:1},{...paired,partnerTarget:3},{...paired,partnerTarget:'6'}]) assert.throws(()=>encodeTable(state));
  const input={...paired,unrelated:'discard this'},before={...input};
  const fragment=encodeTable(input),state=decodeTable(fragment);
  assert.deepEqual(input,before);assert.deepEqual(state,paired);assert.ok(Object.isFrozen(state));
  assert.throws(()=>{state.card=2;});assert.doesNotMatch(fragment,/unrelated|discard/);
});

test('Share URLs preserve HTTP page paths while dropping query, credentials and old fragments', () => {
  for(const base of ['https://example.test/cabinet/riffraff/','http://localhost:4173/riffraff/index.html']){
    const actual=new URL(tableURL(base,paired)),expected=new URL(base);
    assert.equal(actual.origin,expected.origin);assert.equal(actual.pathname,expected.pathname);
    assert.deepEqual(decodeTable(actual.hash),paired);
  }
  const base=new URL('https://example.test/cabinet/riffraff/?tracking=discard#old');
  base.username='x';base.password='x';
  const url=new URL(tableURL(base,single));
  assert.equal(url.username,'');assert.equal(url.password,'');assert.equal(url.search,'');
  assert.equal(url.pathname,'/cabinet/riffraff/');assert.deepEqual(decodeTable(url.hash),single);
  assert.equal(base.search,'?tracking=discard');assert.equal(base.hash,'#old');
  for(const base of ['file:///tmp/riffraff/index.html','javascript:alert(1)','data:text/plain,hello','ftp://example.test/','not a URL']) assert.throws(()=>tableURL(base,single));
});
