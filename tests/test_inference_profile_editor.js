'use strict';
const assert = require('node:assert/strict');
const Editor = require('../ui/inference-profile.js');
const metadata = {
  era:'explicit-v1', mapping_version:'request-api-v1',
  lanes:{standard:'No thinking mode (manual)', thinking:'Thinking', 'non-thinking':'Non-thinking'},
  fields:{temperature:'Temperature', enable_thinking:'Thinking enabled', reasoning_effort:'Reasoning effort', seed:'Seed', preserve_thinking:'Preserve thinking history'},
  backends:{mtplx:{label:'MTPLX', fields:{temperature:'temperature', enable_thinking:'enable_thinking', reasoning_effort:'reasoning_effort'}, server_managed_fields:['preserve_thinking']}},
};
const candidate = value => [{value, source:'README.md'}];
const source = (lane, suggested) => ({repository:'Qwen/Qwen3.8-27B', revision:'a'.repeat(40), lane,
  suggested, candidates:Object.fromEntries(Object.entries(suggested).map(([k,v])=>[k,candidate(v)])),
  notes:[], card_supported:true, conflicts:{}, importer_version:'hf-settings-v2', files:[{name:'README.md',sha256:'b'.repeat(64)}]});
const thinking = source('thinking', {temperature:1, enable_thinking:true, reasoning_effort:'xhigh', preserve_thinking:true});
const nonthinking = source('non-thinking', {enable_thinking:false, temperature:0.7, preserve_thinking:true});
nonthinking.candidates.temperature = [...candidate(1), {value:0.7, source:'generation_config.json'}];
const result = {repository:thinking.repository, revision:thinking.revision, proposals:{thinking, 'non-thinking':nonthinking}};

async function setup(pull = async () => structuredClone(result), copy, catalog=metadata, readDraft) {
  const elements = new Map();
  const $ = id => {
    if (!elements.has(id)) {
      let value = '';
      elements.set(id, {get value(){return value;}, set value(v){value=String(v);}, innerHTML:'', textContent:'', open:true});
    }
    return elements.get(id);
  };
  const requests = [];
  const editor = new Editor({$, esc:String, copy, readDraft, preview:()=>{}, api:async (url,body)=>{
    if (url === '/api/inference-profiles') return catalog;
    requests.push(body); return pull();
  }});
  await editor.mount();
  $('ip-repository').value = thinking.repository;
  $('ip-backend').value = copy?.inference_profile?.backend || 'mtplx';
  $('ip-value-seed').value = 17;
  return {editor,$,requests};
}

const nativeCatalog = () => JSON.parse(require('node:child_process').execFileSync('python3',['-c','import json,inference_profiles;print(json.dumps(inference_profiles.catalog()))'],{encoding:'utf8'}));
async function freshModel(level, model='Qwen3.8-Flash-Next-MLX-8bit-MTP') {
  const draft={name:'fresh-thinking-fixture',model,base_url:'http://fixture.invalid/v1',max_tokens:262144,context_window:262144};
  const form=await setup(undefined,undefined,nativeCatalog(),()=>draft);
  form.$('ip-backend').value='omlx';form.$('ip-version').value='fixture';form.editor.refreshNativeDraft();
  if(level!==undefined) { form.$('ip-thinking').value=level;form.$('ip-thinking').onchange(); }
  return {...form,draft,entry:()=>form.editor.apply(structuredClone(draft))};
}
async function freshDS4(level) {
  const form=await freshModel(undefined,'glm-5.2-reasoner');
  form.$('ip-backend').value='ds4';
  form.editor.selectModel({model_id:form.draft.model,context_length:262144,metadata:{owned_by:'ds4.c',name:'GLM 5.3 Flash',supported_parameters:['reasoning_effort']}});
  if(level!==undefined) { form.$('ip-thinking').value=level;form.$('ip-thinking').onchange(); }
  return form;
}
async function manualModel(format,level) {
  const form=await freshModel(undefined,'previously-unknown-model');
  form.$('ip-backend').value='lmstudio';form.$('ip-manual-format').value=format;
  for(const choice of ['off','low','high','max']) form.$('ip-manual-'+choice).checked=true;
  form.$('ip-manual-apply').onclick();
  form.$('ip-thinking').value=level;form.$('ip-thinking').onchange();
  return form;
}
async function lmstudioModel(level, options=['off','on'], defaultLevel='on') {
  const form=await freshModel(undefined,'google/gemma-4-26b-a4b-qat');
  form.$('ip-backend').value='lmstudio';
  form.editor.selectModel({model_id:form.draft.model,metadata:{capabilities:{reasoning:{allowed_options:options,default:defaultLevel}}}});
  if(level!==undefined) {form.$('ip-thinking').value=level;form.$('ip-thinking').onchange();}
  return form;
}
async function llamaModel(level) {
  const form=await freshModel(undefined,'served-glm-alias');
  form.$('ip-backend').value='llamacpp';
  form.editor.selectModel({model_id:form.draft.model,context_length:262144,metadata:{chat_template_reasoning:{
    levels:['low','high','max'],default:'max',format:'chat-template',source:'/props chat_template',template_sha256:'c'.repeat(64)}}});
  if(level!==undefined) {form.$('ip-thinking').value=level;form.$('ip-thinking').onchange();}
  return form;
}

(async () => {
  if(process.argv.includes('--thinking-fixtures')) {
    const entries=[];
    for(const level of ['off','low','medium','xhigh']) entries.push((await freshModel(level)).entry());
    process.stdout.write(JSON.stringify(entries));return;
  }
  if(process.argv.includes('--ds4-fixtures')) {
    const entries=[];
    for(const level of ['off','high']) entries.push((await freshDS4(level)).entry());
    process.stdout.write(JSON.stringify(entries));return;
  }
  if(process.argv.includes('--manual-fixtures')) {
    const entries=[];
    for(const format of ['openai','deepseek','qwen','chat-template','zai'])
      for(const level of ['off','high']) entries.push((await manualModel(format,level)).entry());
    process.stdout.write(JSON.stringify(entries));return;
  }
  if(process.argv.includes('--lmstudio-fixtures')) {
    const entries=[];
    for(const level of ['off','medium']) entries.push((await lmstudioModel(level)).entry());
    entries.push((await lmstudioModel('high',['low','medium','high'],'medium')).entry());
    process.stdout.write(JSON.stringify(entries));return;
  }
  if(process.argv.includes('--llamacpp-fixtures')) {
    const entries=[];
    for(const level of ['low','high','max']) entries.push((await llamaModel(level)).entry());
    process.stdout.write(JSON.stringify(entries));return;
  }
  const {editor,$,requests} = await setup();
  const before = editor.values();
  await editor.pull();
  assert.deepEqual(requests,[{repository:thinking.repository, revision:'main'}]);
  assert.deepEqual(editor.values(),before, 'Pull must not apply settings');
  assert.equal($('ip-lane').value,'', 'Pull must not select a mode');
  assert.equal(editor.source,null);
  assert.match($('ip-proposal').innerHTML,/Use Thinking settings/);
  assert.match($('ip-proposal').innerHTML,/Not overridden by Hourglass/);
  const choose = mode => { $('ip-proposal-mode').value=mode; $('ip-proposal-mode').onchange(); };
  $('ip-accept').onclick();
  assert.equal($('ip-lane').value,'thinking');
  assert.equal(editor.values().reasoning_effort,'xhigh');
  assert.equal(editor.values().seed,17);
  choose('non-thinking');
  $('ip-accept').onclick();
  assert.equal($('ip-lane').value,'non-thinking');
  assert.equal(editor.values().enable_thinking,false);
  assert.equal(editor.values().temperature,0.7,'Uses mode-specific recommendations');
  assert.equal('preserve_thinking' in editor.values(),false);
  assert.deepEqual(editor.serverManaged,['preserve_thinking']);
  assert.equal('reasoning_effort' in editor.values(),false,'Previous imported effort must not leak across modes');
  assert.equal(editor.values().seed,17);
  assert.equal(editor.source.lane,'non-thinking');
  assert.equal(requests.length,1,'Switching proposals must not fetch again');
  const entry = editor.apply({max_tokens:262144, context_window:262144});
  assert.equal(entry.inference_profile.lane,'non-thinking');
  assert.equal(entry.inference_profile.source.lane,'non-thinking');
  assert.deepEqual(entry.inference_profile.server_managed,['preserve_thinking']);
  assert.equal(entry.inference_profile.source.suggested.preserve_thinking,true);
  assert.equal(entry.max_tokens,262144);
  assert.equal(entry.context_window,262144);
  choose('thinking');
  $('ip-accept').onclick();
  $('ip-value-reasoning_effort').value='medium';
  choose('non-thinking');
  $('ip-accept').onclick();
  assert.equal(editor.values().reasoning_effort,'medium','Owner edits must be preserved for validation');
  const accepted=structuredClone(editor.source);
  $('ip-repository').value='Other/model';
  choose('thinking');
  $('ip-accept').onclick();
  assert.deepEqual(editor.source,accepted,'Stale source cannot be accepted');
  assert.match($('ip-source-status').textContent,/Source changed/);

  let resolve;
  const pending = await setup(()=>new Promise(r=>{resolve=r;}));
  const pulling=pending.editor.pull();
  pending.$('ip-lane').value='thinking';
  resolve(result); await pulling;
  assert.match(pending.$('ip-source-status').textContent,/Recommendations loaded/,'Mode changes do not invalidate all-mode download');
  const stale = await setup(()=>new Promise(r=>{resolve=r;}));
  const stalePull=stale.editor.pull();
  stale.$('ip-revision').value='other';
  resolve(result); await stalePull;
  assert.equal(stale.editor.pendingPull,null);
  assert.equal(stale.$('ip-proposal').innerHTML,'');
  const failed = await setup(async()=>{throw Error('Download failed');});
  await failed.editor.pull();
  assert.equal(failed.$('ip-pull').disabled,false);
  assert.equal(failed.$('ip-source-status').textContent,'Download failed');
  const catalog = nativeCatalog();
  const nativeCopy={name:'fixture',model:'qwen3.8-fixture',base_url:'http://fixture.invalid/v1',api_key:'fixture-private',hardware:'fixture',max_tokens:262144,context_window:262144,
    sampling_era:'pi-native-v1',pi_thinking_level:'xhigh',output_budget:'pi',
    pi_model:{thinkingLevelMap:{minimal:null,low:'low',medium:'medium',high:null,xhigh:'xhigh',max:null},
      samplingParams:{temperature:1,top_p:0.95,top_k:20,min_p:0,presence_penalty:0,repetition_penalty:1,seed:23,custom_future:{keep:true}},
      compat:{supportsStore:false,requiresReasoningContentOnAssistantMessages:true,chatTemplateKwargs:{enable_thinking:{$var:'thinking.enabled'},reasoning_effort:{$var:'thinking.effort',omitWhenOff:true},preserve_thinking:true,custom_flag:'retain'}}},
    inference_profile:{mapping_version:'pi-native-v1',backend:'omlx',backend_version:'fixture',route:{kind:'dsg',name:'fixture-route'}},
    prior_inference_profile:{source:structuredClone(thinking),values:{temperature:1}},custom:{retain:true}};
  let draft=structuredClone(nativeCopy);
  const native=await setup(undefined,nativeCopy,catalog,()=>draft);
  native.$('ip-backend').value='omlx';native.editor.refreshNativeDraft();
  assert.equal(native.$('ip-custom-settings').hidden,false);
  assert.equal(native.$('ip-thinking-wrap').hidden,false);
  assert.equal(native.$('ip-lane-wrap').hidden,true);
  assert.equal(native.$('ip-thinking').value,'xhigh');
  assert.equal(native.$('ip-value-temperature').value,'1');
  assert.equal(native.$('ip-value-top_k').value,'20');
  assert.equal(native.$('ip-value-seed').value,'23');
  assert.equal(native.$('ip-value-preserve_thinking').value,'true');
  assert.deepEqual(native.editor.declaredThinking(draft),['off','low','medium','xhigh']);
  assert(!native.$('ip-thinking').innerHTML.includes('value="high"'));
  assert.deepEqual(native.editor.apply(structuredClone(draft)),nativeCopy,'Untouched native configuration is preserved exactly');
  assert.equal(native.editor.source.revision,thinking.revision,'Migrated publisher evidence remains visible');

  // Advanced JSON is the live source for every untouched native control.
  draft.pi_model.samplingParams.temperature=0.42;
  draft.pi_model.samplingParams.seed=99;
  draft.pi_thinking_level='low';
  draft.pi_model.compat.chatTemplateKwargs.custom_flag='owner change';
  native.editor.refreshNativeDraft();
  assert.equal(native.$('ip-value-temperature').value,'0.42');
  assert.equal(native.$('ip-thinking').value,'low');
  assert.deepEqual(native.editor.apply(structuredClone(draft)),draft);
  native.$('ip-value-temperature').value='0.6';native.$('ip-value-temperature').oninput();
  native.$('ip-thinking').value='medium';native.$('ip-thinking').onchange();
  const manual=native.editor.apply(structuredClone(draft));
  assert.equal(manual.pi_model.samplingParams.temperature,0.6);
  assert.equal(manual.pi_model.samplingParams.seed,99);
  assert.equal(manual.pi_thinking_level,'medium');
  assert.equal(manual.pi_model.compat.chatTemplateKwargs.custom_flag,'owner change');
  assert.deepEqual(manual.prior_inference_profile,nativeCopy.prior_inference_profile);
  assert.deepEqual(manual.pi_model.samplingParams.custom_future,{keep:true});
  assert.equal(manual.max_tokens,262144);assert.equal(manual.context_window,262144);
  for(const value of ['-1','Infinity']) {
    native.$('ip-value-temperature').value=value;
    assert.throws(()=>native.editor.apply(structuredClone(draft)),/Invalid Temperature/);
  }
  native.$('ip-value-temperature').value='0.6';

  // Pull/review do not apply. Accept maps sampling and preserves unrelated JSON.
  const beforePull=native.editor.apply(structuredClone(draft));
  await native.editor.pull();
  assert.deepEqual(native.editor.apply(structuredClone(draft)),beforePull);
  native.$('ip-proposal-mode').value='non-thinking';native.$('ip-proposal-mode').onchange();
  native.$('ip-accept').onclick();
  const acceptedNative=native.editor.apply(structuredClone(draft));
  assert.equal(acceptedNative.pi_model.samplingParams.temperature,0.7);
  assert.equal(acceptedNative.pi_thinking_level,'off');
  assert.equal(acceptedNative.pi_model.compat.chatTemplateKwargs.preserve_thinking,true);
  assert.equal(acceptedNative.pi_model.compat.chatTemplateKwargs.custom_flag,'owner change');
  assert.deepEqual(acceptedNative.inference_profile,nativeCopy.inference_profile);
  assert.equal(acceptedNative.inference_recommendations.source.lane,'non-thinking');
  for(const key of ['enable_thinking','reasoning_effort','chat_template_kwargs','max_tokens']) assert(!(key in acceptedNative.pi_model.samplingParams));
  native.$('ip-proposal-mode').value='thinking';native.$('ip-proposal-mode').onchange();native.$('ip-accept').onclick();
  assert.equal(native.editor.apply(structuredClone(draft)).pi_thinking_level,'xhigh');
  native.$('ip-proposal-mode').value='non-thinking';native.$('ip-proposal-mode').onchange();native.$('ip-accept').onclick();
  assert.equal(native.editor.apply(structuredClone(draft)).pi_thinking_level,'off');
  assert(!native.editor.edited.has('enable_thinking'));assert(!native.editor.edited.has('reasoning_effort'));
  const reopened=await setup(undefined,acceptedNative,catalog);
  reopened.$('ip-backend').value='omlx';reopened.editor.refreshNativeDraft();
  assert.equal(reopened.$('ip-value-temperature').value,'0.7');
  assert.equal(reopened.$('ip-thinking').value,'off');
  assert.deepEqual(reopened.editor.source,acceptedNative.inference_recommendations.source);
  assert.deepEqual(reopened.editor.apply(structuredClone(acceptedNative)),acceptedNative);
  reopened.$('ip-value-top_k').value='';reopened.$('ip-value-top_k').oninput();
  const cleared=reopened.editor.apply(structuredClone(acceptedNative));
  assert(!('top_k' in cleared.pi_model.samplingParams));
  assert.equal(cleared.pi_model.samplingParams.top_p,0.95);

  // First history override must keep Pi's default dynamic thinking serialization.
  const noCompat=structuredClone(nativeCopy);delete noCompat.pi_model.compat;
  const history=await setup(undefined,noCompat,catalog);history.$('ip-backend').value='omlx';history.editor.refreshNativeDraft();
  history.$('ip-value-preserve_thinking').value='true';history.$('ip-value-preserve_thinking').oninput();
  const withHistory=history.editor.apply(structuredClone(noCompat));
  assert.deepEqual(withHistory.pi_model.compat.chatTemplateKwargs,{enable_thinking:{$var:'thinking.enabled'},reasoning_effort:{$var:'thinking.effort',omitWhenOff:true},preserve_thinking:true});

  // Aliases belong in native samplingParams; server-owned recommendations stay evidence.
  const aliasCopy=structuredClone(nativeCopy);aliasCopy.inference_profile.backend='llamacpp';aliasCopy.pi_model.samplingParams={repeat_penalty:1.1};
  const alias=await setup(undefined,aliasCopy,catalog);alias.$('ip-backend').value='llamacpp';alias.editor.refreshNativeDraft();
  assert.equal(alias.$('ip-value-repetition_penalty').value,'1.1');
  alias.$('ip-value-repetition_penalty').value='1.2';alias.$('ip-value-repetition_penalty').oninput();
  assert.deepEqual(alias.editor.apply(structuredClone(aliasCopy)).pi_model.samplingParams,{repeat_penalty:1.2});
  const mtplxCopy=structuredClone(nativeCopy);mtplxCopy.inference_profile.backend='mtplx';delete mtplxCopy.pi_model.compat;delete mtplxCopy.pi_model.samplingParams.min_p;delete mtplxCopy.pi_model.samplingParams.repetition_penalty;
  const mtplx=await setup(undefined,mtplxCopy,catalog);await mtplx.editor.pull();mtplx.$('ip-accept').onclick();
  const mtplxEntry=mtplx.editor.apply(structuredClone(mtplxCopy));
  assert.equal(mtplxEntry.pi_thinking_level,'xhigh');
  assert(!mtplxEntry.pi_model.compat);
  assert.deepEqual(mtplxEntry.inference_recommendations.server_managed,['preserve_thinking']);

  const unknown=structuredClone(nativeCopy);delete unknown.pi_model.thinkingLevelMap;delete unknown.prior_inference_profile;
  const unknownEditor=await setup(undefined,unknown,catalog);unknownEditor.$('ip-backend').value='omlx';unknownEditor.editor.refreshNativeDraft();
  assert.deepEqual(unknownEditor.editor.declaredThinking(unknown),[]);
  assert.match(unknownEditor.$('ip-thinking').innerHTML,/saved choice; support not declared/);
  assert.equal(unknownEditor.editor.apply(structuredClone(unknown)).pi_thinking_level,'xhigh','Never silently replace a saved unknown level');
  const fresh=await setup(undefined,undefined,catalog);
  assert.deepEqual(fresh.editor.declaredThinking({}),[]);
  assert(!fresh.$('ip-thinking').innerHTML.includes('value="high"'));
  assert(!fresh.$('ip-thinking').innerHTML.includes('value="xhigh"'));
  await fresh.editor.pull();fresh.$('ip-accept').onclick();
  assert.match(fresh.$('ip-source-status').textContent,/current choice is preserved/);
  assert.equal(fresh.$('ip-thinking').value,'');

  const newModel=await freshModel();
  const ds4=await freshDS4();
  assert.deepEqual(ds4.editor.declaredThinking(ds4.draft),['off','high']);
  assert.equal(ds4.entry().pi_thinking_level,'high');
  assert.match(ds4.$('ip-thinking').innerHTML,/value="max" disabled/);
  for(const level of ['off','high']) {
    ds4.$('ip-thinking').value=level;ds4.$('ip-thinking').onchange();
    const entry=ds4.entry();assert.equal(entry.pi_thinking_level,level);
    assert.equal(entry.pi_model.thinkingLevelMap.max,null);
    assert.equal(entry.context_window,262144);assert.equal(entry.max_tokens,262144);
    const reopen=await setup(undefined,entry,catalog);assert.deepEqual(reopen.editor.apply(structuredClone(entry)),entry);
  }
  ds4.$('ip-thinking').value='max';ds4.$('ip-thinking').onchange();
  assert.throws(()=>ds4.entry(),/cannot apply max/);
  ds4.draft.context_window=524288;
  assert.deepEqual(ds4.editor.declaredThinking(ds4.draft),['off','high'],'Raising a draft capacity cannot override the reported server capacity');
  ds4.editor.selectModel({model_id:ds4.draft.model,context_length:393216,metadata:{}});
  assert.deepEqual(ds4.editor.declaredThinking(ds4.draft),['off','high','max']);
  assert.equal(ds4.entry().pi_thinking_level,'max');
  const ds4Max=ds4.entry(),lowered=structuredClone(ds4Max);lowered.context_window=262144;
  const ds4Reduced=await setup(undefined,ds4Max,catalog,()=>lowered);
  assert.throws(()=>ds4Reduced.editor.apply(structuredClone(lowered)),/cannot apply max/,'Never silently downgrade a previously saved Max when the context changes');
  const ds4Custom=structuredClone(ds4Max);ds4Custom.pi_model.thinkingLevelMap.low='high';
  const ds4CustomEditor=await setup(undefined,ds4Custom,catalog);
  assert.deepEqual(ds4CustomEditor.editor.apply(structuredClone(ds4Custom)),ds4Custom,'Preserve a manually customized advanced declaration');
  assert.equal(newModel.$('ip-thinking').value,'xhigh','Fresh setup selects the publisher default visibly');
  assert.deepEqual(newModel.editor.declaredThinking(newModel.draft),['off','low','medium','xhigh']);
  assert(!newModel.$('ip-thinking').innerHTML.includes('Pi default'));
  assert(!newModel.$('ip-thinking-help').innerHTML.includes('additional JSON'));
  const newEntries=[];
  for(const level of ['off','low','medium','xhigh']) {
    newModel.$('ip-thinking').value=level;newModel.$('ip-thinking').onchange();
    const entry=newModel.entry();newEntries.push(entry);
    assert.equal(entry.pi_thinking_level,level);
    assert.equal(entry.pi_model.thinkingLevelMap[level],level);
    assert.equal(entry.pi_model.thinkingLevelMap.high,null);
    assert.equal(entry.output_budget,'pi');assert.equal(entry.max_tokens,262144);assert.equal(entry.context_window,262144);
    assert.equal(entry.thinking_support.repository,'Qwen/Qwen3.8-Flash-Next');
    const reopen=await setup(undefined,entry,catalog);
    assert.equal(reopen.$('ip-thinking').value,level);
    assert.deepEqual(reopen.editor.apply(structuredClone(entry)),entry);
  }
  for(const model of ['Qwen/Qwen3.8-Flash-Next','mlx-community/Qwen3.8-Flash-Next-8bit-MTP','Qwen3.8-27B-Q4_K_M.gguf'])
    assert.deepEqual(Editor.publisherThinking(model).levels,['off','low','medium','xhigh']);
  for(const model of ['Qwen3.5-27B','Qwen3.8-Flash','Qwen3.8-Flash-Next-uncensored','Unrelated-Qwen3.8-Flash-Next','Qwen3.8-27B-architecture-change'])
    assert.equal(Editor.publisherThinking(model),null,'Do not infer a different model or fine-tune');
  const aliasModel=await freshModel(undefined,'served-alias');
  assert.deepEqual(aliasModel.editor.declaredThinking(aliasModel.draft),[]);
  aliasModel.$('ip-repository').value='Qwen/Qwen3.8-Flash-Next';aliasModel.$('ip-repository').oninput();
  assert.equal(aliasModel.$('ip-thinking').value,'xhigh','An explicitly identified publisher model works without JSON');
  assert.equal(aliasModel.entry().pi_thinking_level,'xhigh');
  aliasModel.draft.model='different-alias';aliasModel.editor.refreshNativeDraft();
  assert.deepEqual(aliasModel.editor.declaredThinking(aliasModel.draft),[],'Publisher identity cannot leak to another model');
  for(const format of ['openai','deepseek','qwen','chat-template','zai']) {
    for(const level of ['off','high']) {
      const manual=await manualModel(format,level), entry=manual.entry();newEntries.push(entry);
      assert.equal(entry.pi_thinking_level,level);
      assert.equal(entry.pi_model.compat.thinkingFormat,format);
      assert.equal(entry.pi_model.compat.supportsReasoningEffort,true);
      assert.equal(entry.thinking_support.kind,'manual');
      const reopen=await setup(undefined,entry,catalog);
      assert.deepEqual(reopen.editor.apply(structuredClone(entry)),entry,'Manual controls survive save/reopen without JSON edits');
      manual.draft.model='another-model';manual.editor.refreshNativeDraft();
      assert.deepEqual(manual.editor.declaredThinking(manual.draft),[],'A manual declaration is scoped to one model');
    }
  }
  const manualDefault=await manualModel('', 'high');
  assert.match(manualDefault.$('ip-manual-status').textContent,/Choose the request format/);
  const untransported=await freshModel();untransported.$('ip-backend').value='lmstudio';untransported.editor.refreshNativeDraft();
  assert.throws(()=>untransported.entry(),/request format/,'A recognized model cannot silently select an effort that the backend mapping never sends');
  for(const level of ['off','medium']) {
    const lms=await lmstudioModel(level),entry=lms.entry();newEntries.push(entry);
    assert.deepEqual(lms.editor.declaredThinking(lms.draft),['off','medium']);
    assert.match(lms.$('ip-thinking').innerHTML,/On \(thinking\)/);
    assert(!lms.$('ip-thinking').innerHTML.includes('>high<'));
    assert.equal(entry.pi_thinking_level,level);
    assert.equal(entry.pi_model.thinkingLevelMap.off,'none');
    assert.equal(entry.pi_model.thinkingLevelMap.medium,'medium');
    assert.equal(entry.pi_model.compat.supportsReasoningEffort,true);
    assert.equal(entry.pi_model.compat.thinkingFormat,'openai');
    assert.equal(entry.pi_model.reasoning,true);
    const reopened=await setup(undefined,entry,catalog,()=>entry);
    assert.deepEqual(reopened.editor.apply(structuredClone(entry)),entry,'LM Studio saved selection and label survive reopening');
    assert.match(reopened.$('ip-thinking').innerHTML,/On \(thinking\)/);
    lms.draft.model='unreported-model';lms.editor.refreshNativeDraft();
    assert.deepEqual(lms.editor.declaredThinking(lms.draft),[]);
  }
  assert.equal((await lmstudioModel()).entry().pi_thinking_level,'medium','Honor the endpoint’s On default');
  assert.equal((await lmstudioModel(undefined,['off','on'],'off')).entry().pi_thinking_level,'off','Honor an explicit Off default too');
  const graded=await lmstudioModel(undefined,['low','medium','high'],'high');
  assert.deepEqual(graded.editor.declaredThinking(graded.draft),['low','medium','high']);
  assert.equal(graded.entry().pi_thinking_level,'high');newEntries.push(graded.entry());
  for(const options of [[],['off','ultra'],['on','medium'],['off','off']]) assert.equal(Editor.lmstudioThinking({allowed_options:options},{}),null);
  assert.equal((await llamaModel()).entry().pi_thinking_level,'max','Use the loaded template’s explicit fallback');
  for(const level of ['low','high','max']) {
    const llama=await llamaModel(level),entry=llama.entry();newEntries.push(entry);
    assert.deepEqual(llama.editor.declaredThinking(llama.draft),['low','high','max']);
    assert.equal(entry.pi_model.thinkingLevelMap.off,null,'An effort selector alone does not imply an Off mode');
    assert.equal(entry.pi_model.thinkingLevelMap.medium,null);
    assert.equal(entry.pi_model.compat.thinkingFormat,'chat-template');
    assert.equal(entry.pi_thinking_level,level);
    assert.equal(entry.thinking_support.evidence,'/props chat_template');
    assert.equal(entry.thinking_support.template_sha256,'c'.repeat(64));
    assert.equal(entry.max_tokens,262144);assert.equal(entry.context_window,262144);
    const reopened=await setup(undefined,entry,catalog,()=>entry);
    assert.deepEqual(reopened.editor.apply(structuredClone(entry)),entry,'Keep the saved selection on reopen');
    llama.$('ip-backend').value='omlx';llama.editor.refreshNativeDraft();
    assert.deepEqual(llama.editor.declaredThinking(llama.draft),[],'Template detection is specific to llama.cpp');
    llama.$('ip-backend').value='llamacpp';llama.draft.base_url='http://another.invalid/v1';llama.editor.refreshNativeDraft();
    assert.deepEqual(llama.editor.declaredThinking(llama.draft),[],'A different endpoint cannot inherit the template');
  }
  const reviewedSource=source('thinking',{temperature:1,top_p:.95,reasoning_effort:'max'});
  reviewedSource.repository='Publisher/New-Model';reviewedSource.thinking={levels:['low','high','max'],default:'max',source:'README.md'};
  const publishedDraft={model:'opaque-alias',base_url:'http://publisher-fixture.invalid/v1',context_window:262144,max_tokens:262144};
  const published=await setup(async()=>({repository:reviewedSource.repository,revision:reviewedSource.revision,proposals:{thinking:reviewedSource}}),undefined,catalog,()=>publishedDraft);
  published.$('ip-backend').value='vllm';published.$('ip-version').value='fixture';published.$('ip-repository').value='https://huggingface.co/Publisher/New-Model';
  await published.editor.pull();published.$('ip-accept').onclick();
  assert.deepEqual(published.editor.declaredThinking(publishedDraft),['low','high','max']);
  assert.equal(published.$('ip-thinking').value,'max');
  assert.equal(published.editor.apply(structuredClone(publishedDraft)).pi_model.thinkingLevelMap.low,'low');
  published.$('ip-backend').value='ds4';published.editor.refreshNativeDraft();published.$('ip-accept').onclick();
  assert.match(published.$('ip-source-status').textContent,/unavailable or unreported/);
  assert(!published.editor.declaredThinking(publishedDraft).includes('max'),'Publisher Max cannot override the DS4 serving limit');
  publishedDraft.model='different';published.$('ip-backend').value='vllm';published.editor.refreshNativeDraft();
  assert.deepEqual(published.editor.declaredThinking(publishedDraft),[]);
  const reported=await freshModel(undefined,'reported-model');
  reported.editor.selectModel({model_id:'reported-model',metadata:{capabilities:{reasoning:{levels:['low','high'],default:'high'}}}});
  assert.deepEqual(reported.editor.declaredThinking(reported.draft),['low','high']);
  assert.equal(reported.entry().pi_thinking_level,'high');
  assert.equal(reported.entry().pi_model.thinkingLevelMap.xhigh,null);
  reported.editor.selectModel({model_id:'reported-model',metadata:{supported_reasoning_efforts:['none','low','max'],default_reasoning_effort:'low'}});
  assert.deepEqual(reported.editor.declaredThinking(reported.draft),['off','low','max']);
  assert.equal(reported.entry().pi_thinking_level,'low');
  reported.editor.selectModel({model_id:'reported-model',metadata:{capabilities:{reasoning:false}}});
  assert.deepEqual(reported.editor.declaredThinking(reported.draft),['off']);
  assert.equal(reported.entry().pi_model.reasoning,false);
  reported.$('ip-backend').value='ds4';reported.editor.selectModel({model_id:'reported-model',metadata:{capabilities:{reasoning:{levels:['low','high'],default:'low'}}}});
  assert.deepEqual(reported.editor.declaredThinking(reported.draft),['low','high'],'Explicit deployed capabilities outrank an older backend contract');
  reported.$('ip-backend').value='omlx';
  reported.draft.base_url='http://different.invalid/v1';reported.editor.refreshNativeDraft();
  assert.deepEqual(reported.editor.declaredThinking(reported.draft),[],'A different endpoint cannot inherit old model metadata');
  newModel.draft.model='unrecognized-model';newModel.editor.refreshNativeDraft();
  assert.deepEqual(newModel.editor.declaredThinking(newModel.draft),[]);
  assert.throws(()=>newModel.entry(),/supported thinking level/,'A previous chosen level cannot silently cross models');

  // Use the real Python save validator and model builder on editor output.
  const checked=[manual,acceptedNative,cleared,withHistory,mtplxEntry,...newEntries];
  const validation=require('node:child_process').spawnSync('python3',['-c',
    "import json,sys,hourglass,stock_pi,recommendation_import,tempfile,pathlib,model_store; configs=[{**cfg,'name':str(i)} for i,cfg in enumerate(json.load(sys.stdin))]; assert not hourglass.validate_models({'models':configs}); [stock_pi.model_definition(cfg) for cfg in configs]; [recommendation_import.validate_source(cfg['inference_recommendations']['source']) for cfg in configs if 'inference_recommendations' in cfg]; tmp=tempfile.TemporaryDirectory(); root=pathlib.Path(tmp.name); [model_store.add(root,cfg,hourglass.validate_models) for cfg in configs]; assert json.loads((root/'models.json').read_text())['models']==configs; tmp.cleanup(); print('Native editor save validation passed')"],{input:JSON.stringify(checked),encoding:'utf8'});
  assert.equal(validation.status,0,validation.stderr);
  console.log(validation.stdout.trim());
  console.log('Inference profile editor checks passed.');
})().catch(error=>{console.error(error);process.exitCode=1;});
