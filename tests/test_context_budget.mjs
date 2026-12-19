import assert from 'node:assert/strict';
import {test} from 'node:test';
import {serverOutputBudgetFetch} from '../harness/context-budget.mjs';

test('strips max_tokens and max_completion_tokens from the request body',async()=>{
  let seen;
  const f=serverOutputBudgetFetch(async(u,i)=>{seen=JSON.parse(i.body);return Response.json({ok:true});});
  const res=await f('x',{body:JSON.stringify({model:'m',messages:[],max_tokens:378114,max_completion_tokens:9})});
  assert.equal(res.status,200);
  assert.equal(seen.max_tokens,undefined);
  assert.equal(seen.max_completion_tokens,undefined);
  assert.equal(seen.model,'m');
});

test('leaves bodies without an output reservation untouched',async()=>{
  let raw;
  const f=serverOutputBudgetFetch(async(u,i)=>{raw=i.body;return Response.json({ok:true});});
  await f('x',{body:JSON.stringify({model:'m',messages:[]})});
  assert.equal(raw,JSON.stringify({model:'m',messages:[]}));
});

test('passes non-JSON bodies through and records every strip',async()=>{
  const events=[];
  const f=serverOutputBudgetFetch(async()=>Response.json({ok:true}),e=>events.push(e));
  await f('x',{body:'not json'});
  await f('x',{body:JSON.stringify({max_tokens:5})});
  assert.equal(events.length,1);
  assert.deepEqual(events[0].stripped,{max_tokens:5,max_completion_tokens:undefined});
});
