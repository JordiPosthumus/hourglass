'use strict';
/* Draft-only editor. Publisher traffic happens solely on explicit Pull/Refresh. */
class InferenceProfileEditor {
  static help(label, text, id) {
    const e = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    return `<span class="ip-help"><button type="button" class="ip-help-trigger" aria-label="About ${e(label)}" aria-describedby="${e(id)}">?</button><span class="ip-tooltip" role="tooltip" id="${e(id)}">${e(text)}</span></span>`;
  }
  helpText(key) {
    const descriptions = {
      temperature:'Controls sampling randomness. Higher values generally vary choices more; zero requests the backend’s zero-temperature behavior.',
      top_p:'Keeps a set of likely tokens whose combined probability reaches this threshold. 1 removes this additional filter.',
      top_k:'Limits sampling to the most likely tokens. Zero commonly removes this filter; exact behavior depends on the backend.',
      min_p:'Filters tokens relative to the most likely token. The recommended 0 means no extra min-p filtering.',
      presence_penalty:'An additive penalty for tokens already present, regardless of how often they appeared. This is different from repetition penalty.',
      frequency_penalty:'An additive penalty based on how often a token appeared. It is different from presence and repetition penalties.',
      repetition_penalty:'A multiplicative adjustment for previously seen tokens. 1 is neutral. Do not substitute presence or frequency penalty for it.',
      seed:'Requests a random seed. Reproducibility still depends on backend, model, kernels and concurrency.',
      enable_thinking:'Controls whether this request generates new thinking. It is separate from retaining reasoning from earlier turns.',
      preserve_thinking:'Controls whether earlier reasoning blocks remain in conversation context. It does not turn new thinking on or off.',
      reasoning_effort:'Requests a model-specific reasoning level. It is not a token limit; accepted names and their meaning vary by model and backend.'
    };
    const backend = this.metadata?.backends[this.$('ip-backend').value];
    let support = 'Choose a backend to see how Hourglass sends this setting.';
    if (backend?.fields[key]) support = `Hourglass sends this to ${backend.label} as ${backend.fields[key]}. The deployed server and model template must honor it; this is not a runtime verification.`;
    else if (backend) support = `Hourglass has no verified request mapping for this control on ${backend.label}. This does not establish that every version of that server lacks support.`;
    if (this.$('ip-backend').value === 'ollama' && key === 'enable_thinking') support = 'Hourglass encodes this choice through reasoning_effort: none for disabled, or your selected effort for enabled. Support depends on the deployed model.';
    if (this.$('ip-backend').value === 'mtplx' && ['min_p','repetition_penalty'].includes(key)) support = 'The checked MTPLX request handler does not implement this override. Hourglass keeps the recommendation as reference and sends no value. This does not imply a configurable server switch exists.';
    if (this.$('ip-backend').value === 'mtplx' && key === 'preserve_thinking') support = 'MTPLX uses its server history policy. Its auto policy preserves history for Qwen3.8 unless overridden. Hourglass does not change that policy or verify the running server’s effective value.';
    return `${descriptions[key] || key} ${support}`;
  }
  refreshHelp() {
    for (const key of Object.keys(this.metadata?.fields || {})) this.$('ip-tooltip-field-'+key).textContent = this.helpText(key);
  }
  static markup() {
    return `<section id="inferenceProfileEditor"><h3>Inference settings</h3>
      <label id="ip-legacy-choice" hidden><input type="checkbox" id="ip-explicit" checked> Create an explicit profile from this grandfathered configuration</label>
      <p id="ip-legacy-note" class="help" hidden>This copy retains its grandfathered request behavior.</p>
      <p id="ip-native-note" class="help" hidden>Choose this model’s thinking level and sampling settings below. Pi manages context, compaction and available output space.</p>
      <div id="ip-fields"><div class="model-form-grid">
        <label class="model-field">Backend<select id="ip-backend"><option value="">Choose backend…</option></select></label>
        <label class="model-field">Backend version / build<input id="ip-version" maxlength="160" placeholder="Deployed version or build identifier"></label>
        <label class="model-field">Connection<select id="ip-route"><option value="direct">Direct endpoint</option><option value="dsg">Through DSG</option></select></label>
        <label class="model-field" id="ip-route-wrap" hidden>Configured single-backend DSG route<input id="ip-route-name" maxlength="128" placeholder="Route name configured in DSG"></label>
        <label class="model-field">Output budget<select id="ip-output"><option value="">Choose output behavior…</option><option value="pi">Pi calculates available output space</option><option value="explicit">Historical: send fixed output limit</option><option value="server">Historical: omit output limit</option></select></label>
        <label class="model-field" id="ip-thinking-wrap" hidden>Thinking level<select id="ip-thinking"><option value="">Select a model first</option></select><small id="ip-thinking-help"></small></label>
      </div><p id="ip-backend-note" class="help"></p>
      <details id="ip-thinking-manual" hidden><summary>Declare this model’s thinking controls</summary>
        <p class="help">Use this when discovery or publisher files do not describe your deployment. Select the levels your model and server support. These are your declarations; Hourglass does not verify them through inference.</p>
        <fieldset><legend>Supported thinking levels</legend><div class="model-form-grid">${this.thinkingLevels.map(level => `<label><input type="checkbox" id="ip-manual-${level}"> ${level === 'off' ? 'Off (non-thinking)' : level}</label>`).join('')}</div></fieldset>
        <label class="model-field">Request format<select id="ip-manual-format"><option value="">Use the selected backend’s mapping</option><option value="openai">reasoning_effort</option><option value="deepseek">thinking.type + reasoning_effort</option><option value="qwen">enable_thinking + reasoning_effort</option><option value="chat-template">chat_template_kwargs</option><option value="zai">Z.ai thinking.type + reasoning_effort</option></select></label>
        <button type="button" id="ip-manual-apply" class="button secondary">Use these thinking controls</button>
        <button type="button" id="ip-manual-reset" class="button secondary">Use detected controls</button><p id="ip-manual-status" class="help" role="status"></p>
      </details>
      <div id="ip-custom-settings">
      <div class="model-form-grid"><label class="model-field">Authoritative publisher repository<input id="ip-repository" placeholder="Publisher/model-name or Hugging Face repository URL"></label>
        <label class="model-field">Source revision<input id="ip-revision" value="main" placeholder="Branch, tag or commit"></label></div>
      <button type="button" id="ip-pull" class="button secondary">Pull / Refresh recommended settings</button>
      <p class="help">Review the publisher source before accepting its values. Pull updates this draft only. Saved profiles work without a download.</p>
      <p id="ip-source-status" class="help" role="status"></p><div id="ip-proposal"></div>
      <details id="ip-edit-settings"><summary>Adjust request settings</summary><label class="model-field" id="ip-lane-wrap">Thinking mode for this configuration<select id="ip-lane" aria-describedby="ip-lane-help"><option value="">Choose when reviewing settings…</option></select><small id="ip-lane-help">Accept a proposal above to select its mode, or choose a mode for manual settings. Required when saving, not when pulling.</small></label>
      <div id="ip-values" class="model-form-grid"></div>
      <p id="ip-attribution" class="help"></p></details></div></div></section>`;
  }
  constructor({$, esc, api, copy, preview, readDraft, defaultBackend}) {
    Object.assign(this, {$, esc, api, copy, preview, readDraft, defaultBackend});
    const recommendations = copy?.inference_recommendations || copy?.inference_profile || {};
    this.source = structuredClone(recommendations.source || copy?.prior_inference_profile?.source || null);
    this.metadata = null;
    this.serverManaged = [...(recommendations.server_managed || copy?.prior_inference_profile?.server_managed || [])];
    this.edited = new Set();
  }
  alive() { return this.element === this.$('inferenceProfileEditor') && this.$('dialog').open; }
  async mount() {
    const {$, esc:e, copy} = this;
    this.element = $('inferenceProfileEditor');
    const legacy = copy && !copy.sampling_era;
    $('ip-legacy-choice').hidden = !legacy;
    $('ip-explicit').checked = !legacy;
    const profile = copy?.inference_profile || {};
    $('ip-version').value = profile.backend_version || '';
    $('ip-route').value = profile.route?.kind || 'direct';
    $('ip-route-name').value = profile.route?.name || '';
    $('ip-output').value = copy?.output_budget || '';
    $('ip-thinking').value = copy?.pi_thinking_level || '';
    $('ip-repository').value = this.source?.repository || '';
    $('ip-revision').value = this.source?.requested_revision || 'main';
    for (const level of InferenceProfileEditor.thinkingLevels)
      $('ip-manual-'+level).checked = typeof copy?.pi_model?.thinkingLevelMap?.[level] === 'string';
    $('ip-manual-format').value = InferenceProfileEditor.thinkingFormats.includes(copy?.pi_model?.compat?.thinkingFormat) ? copy.pi_model.compat.thinkingFormat : '';
    const sync = () => {
      $('ip-native-note').hidden = !this.native;
      $('ip-custom-settings').hidden = false;
      $('ip-thinking-wrap').hidden = !this.native;
      $('ip-thinking-manual').hidden = !this.native;
      $('ip-lane-wrap').hidden = !!this.native;
      $('ip-output').disabled = !!this.native;
      if (this.native) $('ip-output').value = 'pi';
      $('ip-fields').hidden = !$('ip-explicit').checked;
      $('ip-legacy-note').hidden = $('ip-explicit').checked;
      $('ip-route-wrap').hidden = $('ip-route').value !== 'dsg';
      const backend = this.metadata?.backends[$('ip-backend').value];
      $('ip-backend-note').textContent = this.native ? 'Your thinking selection is sent using this backend’s request format. Review publisher recommendations or adjust sampling below.' : $('ip-backend').value === 'mtplx' ? 'MTPLX has three controls that Hourglass does not override. See their help icons for the distinction between an unavailable request control and a server-owned policy.' : backend?.note || 'Choose the backend that applies the request settings.';
      if (this.native) this.refreshNativeDraft();
      this.refreshHelp();
      if (this.pendingPull) this.renderProposals();
      this.preview();
    };
    for (const id of ['ip-explicit','ip-backend','ip-route','ip-output','ip-lane','ip-thinking']) $(id).onchange = sync;
    $('ip-thinking').onchange = () => { this.thinkingEdited = true; sync(); };
    for (const id of ['ip-version','ip-route-name']) $(id).oninput = sync;
    $('ip-repository').oninput = () => {
      try { this.publisherModel = this.draft().model; } catch { /* Preview reports incomplete JSON. */ }
      this.refreshNativeDraft(); this.preview();
    };
    $('ip-pull').onclick = () => this.pull();
    $('ip-manual-apply').onclick = () => {
      try {
        const entry = this.draft(), levels = InferenceProfileEditor.thinkingLevels.filter(level => $('ip-manual-'+level).checked);
        if (!entry.model || !$('ip-backend').value) throw Error('Enter a model and choose its backend first.');
        if (!levels.length) throw Error('Select at least one supported thinking level.');
        if (!$('ip-manual-format').value && !this.backendHasThinkingTransport())
          throw Error('Choose the request format accepted by your endpoint; this backend has no default thinking format.');
        this.manualThinking = {scope:this.thinkingScope(entry),levels,format:$('ip-manual-format').value};
        this.thinkingDeclarationEdited = true;
        this.thinkingEdited = levels.includes($('ip-thinking').value);
        this.refreshNativeDraft(); this.preview();
        $('ip-manual-status').textContent = 'Your declared controls are applied to this draft. Choose a thinking level above before adding the model.';
      } catch(error) { $('ip-manual-status').textContent = error.message; }
    };
    $('ip-manual-reset').onclick = () => {
      this.manualThinking = null; this.thinkingEdited = false;
      this.thinkingDeclarationEdited = false;
      this.refreshNativeDraft(); this.preview();
      $('ip-manual-status').textContent = 'Using detected or saved controls.';
    };
    const helpFields = {
      'ip-backend':['Backend','Choose the actual inference engine behind the endpoint, even when connecting through DSG. Support shown here describes Hourglass’s mapping, not every version of that server.'],
      'ip-version':['Backend version','Record the deployed version or build. Newer server releases may accept controls missing from the current Hourglass mapping.'],
      'ip-route':['Connection','Through DSG uses the DSG ingress key. DSG chooses the worker and supplies its separate backend credential.'],
      'ip-route-name':['DSG route','This existing DSG route name is sent as x-dsg-model on inference requests. The body model ID is separate. Choose a route configured for one intended backend; this form does not configure DSG.'],
      'ip-output':['Output budget','Pi calculates an allowance from the model ceiling and remaining context. Historical profiles can send a fixed limit or omit it. Context capacity includes input and output.'],
      'ip-repository':['Publisher source','Recommendations come from this model publisher. A recommendation is not proof that your deployed server implements or applies a parameter.']
    };
    for (const [id,[label,text]] of Object.entries(helpFields)) {
      $(id).setAttribute?.('title',text);
      $(id).insertAdjacentHTML?.('afterend',InferenceProfileEditor.help(label,text,id+'-help'));
    }
    this.element.addEventListener?.('keydown',event => { if (event.key === 'Escape' && event.target.classList.contains('ip-help-trigger')) { event.stopPropagation(); event.preventDefault(); event.target.blur(); } });
    sync();
    try {
      const metadata = await this.api('/api/inference-profiles');
      if (!this.alive()) return;
      this.metadata = metadata;
      this.native = !!metadata.native_era && (!copy || copy.sampling_era === metadata.native_era);
      $('ip-backend').innerHTML += Object.entries(metadata.backends).map(([k,v]) => `<option value="${e(k)}">${e(v.label)}</option>`).join('');
      $('ip-lane').innerHTML += Object.entries(metadata.lanes).map(([k,v]) => `<option value="${e(k)}">${e(k === 'standard' ? 'No explicit thinking controls (manual)' : v)}</option>`).join('');
      $('ip-backend').value = profile.backend || this.defaultBackend || '';
      $('ip-lane').value = profile.lane || this.source?.lane || '';
      $('ip-values').innerHTML = Object.entries(metadata.fields).map(([key,label]) => {
        let field;
        if (['enable_thinking','preserve_thinking'].includes(key)) field = `<select id="ip-value-${key}"><option value="">Choose if applicable…</option><option value="true">Enabled</option><option value="false">Disabled</option></select>`;
        else if (key === 'reasoning_effort') field = `<select id="ip-value-${key}"><option value="">Choose if applicable…</option>${['none','minimal','low','medium','high','xhigh','max'].map(v=>`<option>${v}</option>`).join('')}</select>`;
        else field = `<input id="ip-value-${key}" type="number" step="${['top_k','seed'].includes(key)?'1':'any'}" placeholder="Not specified">`;
        return `<div class="model-field" id="ip-field-${key}"><label for="ip-value-${key}">${e(label)}</label>${InferenceProfileEditor.help(label,this.helpText(key),"ip-tooltip-field-"+key)}${field}<small id="ip-source-${key}"></small></div>`;
      }).join('');
      const old = {...copy?.extra, ...copy?.extra?.chat_template_kwargs};
      if (copy?.temperature !== undefined) old.temperature = copy.temperature;
      const values = this.native ? this.nativeValues(copy || {}) : profile.values || old;
      for (const key of Object.keys(metadata.fields)) {
        $('ip-value-'+key).value = values[key] ?? '';
        $('ip-value-'+key).oninput = () => {
          this.edited.add(key);
          this.attribution();
          if (this.pendingPull) this.renderProposals();
          this.preview();
        };
      }
      this.attribution(); sync();
    } catch (error) { if (this.alive()) $('ip-source-status').textContent = error.message; }
  }
  nativePath(key) {
    if (['enable_thinking','reasoning_effort'].includes(key)) return null;
    const path = this.metadata?.backends[this.$('ip-backend').value]?.fields[key];
    if (key === 'preserve_thinking') return path === 'chat_template_kwargs.preserve_thinking' ? ['compat','chatTemplateKwargs','preserve_thinking'] : null;
    return path && !path.includes('.') ? ['samplingParams',path] : null;
  }
  nativeValues(entry) {
    const values = {};
    for (const key of Object.keys(this.metadata?.fields || {})) {
      const path = this.nativePath(key);
      const value = path?.reduce((obj,part) => obj?.[part],entry.pi_model);
      if (['number','boolean','string'].includes(typeof value)) values[key] = value;
    }
    return values;
  }
  draft() { return this.readDraft ? this.readDraft() : this.copy || {}; }
  static thinkingLevels = ['off','minimal','low','medium','high','xhigh','max'];
  static thinkingFormats = ['openai','deepseek','qwen','chat-template','zai'];
  static publisherRepository(value) { return String(value || '').trim().replace(/^https:\/\/huggingface\.co\//,'').replace(/\/$/,''); }
  thinkingScope(entry) { return JSON.stringify([entry.model,entry.base_url,this.$('ip-backend').value]); }
  backendHasThinkingTransport() {
    const compat = this.metadata?.native_compat?.[this.$('ip-backend').value];
    if (compat) return InferenceProfileEditor.thinkingFormats.includes(compat.thinkingFormat) || compat.supportsReasoningEffort === true;
    // Compatibility with a still-running older controller; replaced by the
    // native serializer's own catalog after its next normal restart.
    return ['ds4','mtplx','vllm','sglang','omlx','llamacpp'].includes(this.$('ip-backend').value);
  }
  hasThinkingTransport(entry, profile) {
    return profile.reasoning === false || entry.pi_model?.reasoning === false ||
      this.backendHasThinkingTransport() ||
      InferenceProfileEditor.thinkingFormats.includes(profile.format) ||
      InferenceProfileEditor.thinkingFormats.includes(entry.pi_model?.compat?.thinkingFormat) ||
      entry.pi_model?.compat?.supportsReasoningEffort === true;
  }
  static declaredProfile(declaration, source) {
    if (!declaration || typeof declaration !== 'object') return null;
    const input = declaration.levels;
    if (!Array.isArray(input) || !input.length) return null;
    const normalized = input.map(level => level === 'none' ? 'off' : level);
    if (new Set(normalized).size !== normalized.length || normalized.some(level => !this.thinkingLevels.includes(level))) return null;
    const levels = this.thinkingLevels.filter(level => normalized.includes(level));
    const defaultLevel = declaration.default === 'none' ? 'off' : declaration.default;
    return {levels,map:Object.fromEntries(this.thinkingLevels.map(level => [level,levels.includes(level) ? level === 'off' && (input.includes('none') || declaration.format === 'openai' || declaration.format === 'zai') ? 'none' : level : null])),
      defaultLevel:levels.includes(defaultLevel) ? defaultLevel : undefined,
      format:this.thinkingFormats.includes(declaration.format) ? declaration.format : undefined,
      source,generated:true};
  }
  static lmstudioThinking(reasoning, source) {
    const options = reasoning?.allowed_options;
    if (!Array.isArray(options) || !options.length || new Set(options).size !== options.length) return null;
    // LM Studio's native API calls a toggle "on". Its OpenAI route accepts
    // none/low/medium/high/xhigh: none disables, and a positive effort enables
    // toggle models. Keep that transport detail out of the visible level names.
    const binary = options.includes('on') && options.every(level => ['off','on'].includes(level));
    if (!binary && options.some(level => !['off','low','medium','high','xhigh'].includes(level))) return null;
    const normalize = level => binary && level === 'on' ? 'medium' : level;
    const profile = this.declaredProfile({levels:options.map(normalize),default:normalize(reasoning.default),format:'openai'},source);
    if (binary) profile.labels = {medium:'On (thinking)',off:'Off (non-thinking)'};
    return profile;
  }
  static publisherThinking(identity) {
    // Match the exact published model, allowing packaging/quantization suffixes.
    // A different Qwen version, architecture or fine-tune must not inherit these.
    const name = String(identity || '').split('/').at(-1).replace(/\.gguf$/i,'').replace('@','-');
    const match = /^(qwen3\.8-(?:flash-next|27b))((?:-(?:mlx|mtp|fp16|bf16|fp8|fp4|nvfp4|awq|gptq|gguf|[2-8](?:\.\d)?bit|q[2-8](?:_[a-z0-9]+)*|iq[1-4](?:_[a-z0-9]+)*))*)$/i.exec(name);
    if (!match) return null;
    const flash = match[1].toLowerCase() === 'qwen3.8-flash-next';
    const repository = 'Qwen/' + (flash ? 'Qwen3.8-Flash-Next' : 'Qwen3.8-27B');
    const revision = flash ? 'de4b8e4d43b917e7706784d8bb445c9af86a3540' : '1d4bf0f2ff6012fd82039f2fa52739d0dd7c60c0';
    const levels = ['off','low','medium','xhigh'];
    return {levels, map:Object.fromEntries(this.thinkingLevels.map(level => [level,levels.includes(level) ? level : null])),
      defaultLevel:'xhigh', source:{kind:'publisher',repository,revision}, generated:true};
  }
  selectModel(row) {
    try { this.modelReport = {row:structuredClone(row),base_url:this.draft().base_url}; }
    catch { this.modelReport = null; } // Leave the incomplete JSON and its preview error intact.
    this.refreshNativeDraft();
  }
  backendThinking(entry) {
    if (this.$('ip-backend').value !== 'ds4') return null;
    // DS4's request parser has NONE/HIGH/MAX modes, regardless of served alias.
    // Low/medium/xhigh collapse to HIGH; MAX becomes HIGH below 384 Ki tokens.
    const report = this.modelReport;
    const observedContext = report && report.row.model_id === entry.model && report.base_url === entry.base_url
      ? report.row.context_length : undefined;
    const contexts = [entry.context_window,observedContext].filter(value => Number.isInteger(value) && value > 0);
    const maxAvailable = contexts.length && Math.min(...contexts) >= 393216;
    const levels = maxAvailable ? ['off','high','max'] : ['off','high'];
    return {levels,map:Object.fromEntries(InferenceProfileEditor.thinkingLevels.map(level => [level,levels.includes(level) ? level : null])),
      defaultLevel:/(?:-chat|-no-think|-nothink)$/.test(entry.model || '') ? 'off' : 'high',
      unavailable:maxAvailable ? {} : {max:'requires at least 393,216 tokens of serving context'},
      source:{kind:'backend',backend:'ds4'},generated:true,
      note:'DS4 uses Off, High and Max. Low, Medium and xhigh map to High. Max needs at least 393,216 tokens of serving context; below that DS4 applies High.'};
  }
  thinkingProfile(entry) {
    const model = entry.pi_model || {};
    if (this.manualThinking?.scope === this.thinkingScope(entry)) {
      return InferenceProfileEditor.declaredProfile(this.manualThinking,{kind:'manual',backend:this.$('ip-backend').value});
    }
    const copiedMapForDifferentModel = this.copy?.model && this.copy.model !== entry.model &&
      JSON.stringify(model.thinkingLevelMap) === JSON.stringify(this.copy.pi_model?.thinkingLevelMap);
    if (model.reasoning === false) return {levels:['off'],map:{off:'off'},source:{kind:'saved model'}};
    const generatedBackend = entry.thinking_support?.kind === 'backend' && entry.thinking_support.backend === this.$('ip-backend').value &&
      InferenceProfileEditor.thinkingLevels.every(level => model.thinkingLevelMap?.[level] === (entry.thinking_support.levels?.includes(level) ? level : null));
    if (generatedBackend && !copiedMapForDifferentModel) {
      const backend = this.backendThinking(entry);
      if (backend) return backend;
    }
    if (model.thinkingLevelMap && !copiedMapForDifferentModel) {
      const map = model.thinkingLevelMap;
      const saved = entry.thinking_support;
      const labels = saved?.model === entry.model && saved?.base_url === entry.base_url && saved?.backend === this.$('ip-backend').value &&
        JSON.stringify(saved.map) === JSON.stringify(map) ? saved.labels : undefined;
      return {levels:InferenceProfileEditor.thinkingLevels.filter(level => level === 'off' ? map.off !== null : typeof map[level] === 'string'),map,labels,source:{kind:'saved model'}};
    }
    const report = this.modelReport;
    const observed = report && report.row.model_id === entry.model && report.base_url === entry.base_url ? report.row.metadata : null;
    const reasoning = observed?.capabilities?.reasoning;
    if (reasoning === false || reasoning?.supported === false || observed?.reasoning === false)
      return {...InferenceProfileEditor.declaredProfile({levels:['off'],default:'off'},{kind:'endpoint',model:entry.model}),reasoning:false};
    if (this.$('ip-backend').value === 'lmstudio') {
      const native = InferenceProfileEditor.lmstudioThinking(reasoning,{kind:'endpoint',model:entry.model,backend:'lmstudio'});
      if (native) return native;
    }
    const reportedLevels = observed?.supported_thinking_levels || observed?.supported_reasoning_efforts || reasoning?.levels || observed?.parameters?.reasoning_effort?.enum;
    const declared = InferenceProfileEditor.declaredProfile({levels:reportedLevels,
      default:reasoning?.default || observed?.default_reasoning_effort,format:reasoning?.format}, {kind:'endpoint',model:entry.model});
    if (declared) return declared;
    if (this.$('ip-backend').value === 'llamacpp') {
      const template = observed?.chat_template_reasoning;
      const detected = InferenceProfileEditor.declaredProfile(template,
        {kind:'endpoint',model:entry.model,backend:'llamacpp',evidence:template?.source,template_sha256:template?.template_sha256});
      if (detected) return detected;
    }
    const backend = this.backendThinking(entry);
    if (backend) return backend;
    const sourceInScope = entry.model && (this.publisherModel === entry.model || this.copy?.model === entry.model) && this.source?.repository === InferenceProfileEditor.publisherRepository(this.$('ip-repository').value);
    if (sourceInScope) {
      const declared = InferenceProfileEditor.declaredProfile(this.source.thinking,{kind:'publisher',repository:this.source.repository,revision:this.source.revision});
      if (declared) return declared;
    }
    const publisher = InferenceProfileEditor.publisherThinking(entry.model);
    if (publisher) return publisher;
    // The owner can identify a served alias through the normal publisher field.
    if (entry.model && (this.publisherModel === entry.model || this.copy?.model === entry.model && this.source?.repository === this.$('ip-repository').value)) {
      const selected = InferenceProfileEditor.publisherThinking(this.$('ip-repository').value);
      if (selected) return selected;
    }
    return {levels:[],map:{},source:{kind:'unknown'}};
  }
  declaredThinking(entry) {
    return this.thinkingProfile(entry).levels;
  }
  refreshNativeDraft() {
    if (!this.native || !this.metadata) return;
    let entry;
    try { entry = this.draft(); } catch { return; } // Keep editing incomplete JSON.
    const values = this.nativeValues(entry);
    for (const key of Object.keys(this.metadata.fields)) {
      if (!this.edited.has(key)) this.$('ip-value-'+key).value = values[key] ?? '';
    }
    const profile = this.thinkingProfile(entry), {levels} = profile;
    const sameModel = !!this.copy && this.copy.model === entry.model;
    const savedSelection = !this.copy || sameModel || entry.pi_thinking_level !== this.copy.pi_thinking_level ? entry.pi_thinking_level : undefined;
    const selected = this.thinkingEdited ? this.$('ip-thinking').value : savedSelection ?? (sameModel ? '' : profile.defaultLevel || '');
    const known = levels.includes(selected);
    const e = this.esc;
    this.$('ip-thinking').innerHTML = (sameModel && !savedSelection ? '<option value="">Keep existing default</option>' : !selected ? `<option value="">${levels.length ? 'Choose thinking level…' : 'Use Pi default (support unreported)'}</option>` : '') + levels.map(level => `<option value="${level}">${e(profile.labels?.[level] || (level === 'off' ? 'Off (non-thinking)' : level))}</option>`).join('') +
      Object.entries(profile.unavailable || {}).filter(([level]) => level !== selected).map(([level,reason]) => `<option value="${e(level)}" disabled>${e(level)} — ${e(reason)}</option>`).join('') +
      (selected && !known ? `<option value="${e(selected)}">${e(selected)} (saved choice; support not declared)</option>` : '');
    this.$('ip-thinking').value = selected;
    this.$('ip-thinking-help').innerHTML = profile.source.kind === 'publisher'
      ? `Supported by ${e(profile.source.repository)}. <a href="https://huggingface.co/${e(profile.source.repository)}/blob/${profile.source.revision}/README.md" target="_blank" rel="noopener noreferrer">Publisher reference</a>. Your selection is saved explicitly.`
      : profile.source.kind === 'endpoint' ? 'These choices were reported for the selected model by this endpoint.'
      : profile.source.kind === 'backend' ? e(profile.note)
      : profile.source.kind === 'manual' ? 'These are your declared model and server controls. Select the level to use. No inference verification has been performed.' + (this.backendThinking(entry)?.note ? ' ' + e(this.backendThinking(entry).note) : '')
      : profile.source.kind === 'saved model' ? 'Supported choices from this model’s saved configuration. Your selection is sent to the backend.'
      : 'This endpoint has not reported a supported-level list. Pull publisher recommendations below, or open “Declare this model’s thinking controls” to enter them without JSON. The current Pi default remains available.';
    if (levels.length && !this.hasThinkingTransport(entry,profile))
      this.$('ip-thinking-help').innerHTML += ' Choose the accepted request format under “Declare this model’s thinking controls”; this backend has no default thinking mapping.';
    this.attribution();
  }
  values() {
    const values = {};
    for (const key of Object.keys(this.metadata?.fields || {})) {
      const raw = this.$('ip-value-'+key).value.trim();
      if (raw === '') continue;
      values[key] = ['enable_thinking','preserve_thinking'].includes(key) ? raw === 'true' : key === 'reasoning_effort' ? raw : Number(raw);
    }
    return values;
  }
  attribution() {
    const values = this.values();
    let custom = false;
    for (const key of Object.keys(this.metadata.fields)) {
      const options = this.source?.candidates[key] || [];
      const selected = options.filter(o => o.value === values[key]);
      const conflict = Boolean(this.source?.conflicts?.[key]);
      if (key in values && (!selected.length || !options.length)) custom = true;
      this.$('ip-field-'+key).hidden = this.native && ['enable_thinking','reasoning_effort'].includes(key) || this.serverManaged.includes(key) && !(key in values);
      this.$('ip-source-'+key).textContent = conflict ? 'Choose a value: publisher sources conflict.' : selected.length ? 'Publisher recommendation' : key in values ? 'Custom value' : '';
    }
    this.$('ip-attribution').textContent = this.source ? (this.native ? 'Publisher evidence is retained for comparison. The sampling fields below and thinking choice above determine this draft; server-controlled recommendations are reference only.' : this.serverManaged.length ? 'Request settings follow the selected recommendations; server-controlled values are recorded separately and are not verified.' : custom ? 'Custom values are recorded alongside the publisher recommendations.' : 'Using the selected publisher recommendations.') : 'Manual profile — entered settings are owner supplied.';
    if (this.source) this.$('ip-source-status').textContent = `${this.source.repository} · ${this.source.revision} · ${this.source.importer_version}`;
  }
  sourceMatches(request) {
    return request.repository === this.$('ip-repository').value && request.revision === this.$('ip-revision').value;
  }
  renderProposals() {
    const {$, esc:e} = this;
    const {request, result} = this.pendingPull;
    const modes = Object.keys(result.proposals);
    const mode = modes.includes(this.reviewMode) ? this.reviewMode : modes.includes($('ip-lane').value) ? $('ip-lane').value : modes[0];
    this.reviewMode = mode;
    const proposal = result.proposals[mode];
    const backend = this.metadata.backends[$('ip-backend').value];
    const allowedServer = backend?.server_managed_fields || [];
    const serverKeys = Object.keys(proposal.candidates).filter(k => allowedServer.includes(k));
    const unsupported = backend ? Object.keys(proposal.candidates).filter(k => !(k in backend.fields) && !allowedServer.includes(k) && !(this.native && ['enable_thinking','reasoning_effort'].includes(k))) : [];
    const label = key => key === 'standard' ? 'sampling defaults' : this.metadata.lanes[key];
    const display = value => value === undefined ? 'Choose a value' : value === true ? 'Enabled' : value === false ? 'Disabled' : String(value);
    const applied = this.source?.revision === result.revision && this.source?.lane === mode;
    $('ip-proposal').innerHTML = `<div class="ip-recommendation">
      <div class="ip-recommendation-head"><div><h4>Publisher recommendations</h4><p>${e(result.repository)}</p></div>
        <label class="model-field">Review mode<select id="ip-proposal-mode">${modes.map(k => `<option value="${e(k)}" ${k === mode ? 'selected' : ''}>${e(label(k))}</option>`).join('')}</select></label></div>
      <p class="help">${proposal.card_supported ? 'Uses declared publisher recommendations; the backend may support a different subset.' : 'Only structured sampling defaults were recognized. Review them below; this does not declare a thinking mode.'}</p>
      ${proposal.thinking ? `<p class="help">Publisher thinking levels: ${proposal.thinking.levels.map(e).join(', ')}${proposal.thinking.default ? `; default ${e(proposal.thinking.default)}` : ''}. The thinking selector above describes your selected deployment.</p>` : ''}
      <table class="ip-recommendation-table"><thead><tr><th>Setting</th><th>Recommended value</th></tr></thead><tbody>${Object.keys(proposal.candidates).filter(k => !serverKeys.includes(k)).map(k => `<tr><td>${e(this.metadata.fields[k])} ${InferenceProfileEditor.help(this.metadata.fields[k],this.helpText(k),"ip-tooltip-proposal-"+k)}</td><td>${e(display(proposal.suggested[k]))}${proposal.conflicts?.[k] ? ' · conflicting sources' : ''}</td></tr>`).join('')}</tbody></table>
      ${serverKeys.length ? `<div class="ip-server-settings"><strong>Not overridden by Hourglass</strong><p>These are not sent in requests. Saving keeps the recommendations as reference; the server’s effective values are not verified.</p><ul>${serverKeys.map(k => `<li>${e(this.metadata.fields[k])} ${InferenceProfileEditor.help(this.metadata.fields[k],this.helpText(k),"ip-tooltip-server-"+k)} · publisher recommends ${e(display(proposal.suggested[k]))}</li>`).join('')}</ul></div>` : ''}
      ${unsupported.length ? `<p class="ip-compatibility-error">Hourglass has no verified ${e(backend.label)} request mapping for ${unsupported.map(k => e(this.metadata.fields[k])).join(', ')}. Choose a compatible backend or configure a manual profile.</p>` : !backend ? '<p class="help">Choose the backend above to apply these settings.</p>' : ''}
      <div class="ip-recommendation-actions"><button type="button" id="ip-accept" class="button ${applied ? 'secondary' : 'primary'}" ${!backend || unsupported.length ? 'disabled' : ''}>${applied ? 'Reapply' : 'Use'} ${e(label(mode))} settings</button>${applied ? '<span role="status">Applied to draft</span>' : ''}</div>
      <details class="ip-source-details"><summary>Source details</summary><p class="help">Revision ${e(result.revision)}. Mode-specific model-card values take precedence over general generation defaults.</p><table><thead><tr><th>Setting</th><th>Source values</th></tr></thead><tbody>${Object.entries(proposal.candidates).map(([k,options]) => `<tr><td>${e(this.metadata.fields[k])}</td><td>${options.map(o => `${e(o.source)}: ${e(display(o.value))}`).join('<br>')}</td></tr>`).join('')}</tbody></table>${proposal.notes.map(n => `<p class="help">${e(n)}</p>`).join('')}</details>
    </div>`;
    $('ip-proposal-mode').onchange = () => { this.reviewMode = $('ip-proposal-mode').value; this.renderProposals(); };
    $('ip-accept').onclick = () => {
      if (!backend || unsupported.length) return;
      if (!this.sourceMatches(request)) {
        $('ip-source-status').textContent = 'Source changed. Pull the selected source before accepting.'; return;
      }
      const values = this.values();
      for (const [key, value] of Object.entries(this.source?.suggested || {})) {
        if (!(key in proposal.candidates) && values[key] === value) { $('ip-value-'+key).value = ''; this.edited.add(key); }
      }
      this.source = structuredClone(proposal);
      this.sourceEdited = true;
      // Unsent controls remain explicit in the profile, never claimed as applied.
      // Existing manually entered values are retained for validation, not discarded.
      this.serverManaged = serverKeys;
      $('ip-lane').value = mode;
      for (const key of Object.keys(proposal.candidates)) {
        if (!serverKeys.includes(key) && !(this.native && ['enable_thinking','reasoning_effort'].includes(key))) {
          $('ip-value-'+key).value = proposal.suggested[key] ?? ''; this.edited.add(key);
        }
      }
      let thinkingNote = '';
      if (this.native) {
        const entry = this.draft(); this.publisherModel = entry.model;
        const {levels,map} = this.thinkingProfile(entry);
        const effort = proposal.suggested.enable_thinking === false ? 'off' : proposal.suggested.reasoning_effort;
        const level = effort === 'off' ? levels.find(v => v === 'off') : levels.find(v => v !== 'off' && map[v] === effort);
        this.refreshNativeDraft();
        if (level) { $('ip-thinking').value = level; this.thinkingEdited = true; }
        else if (effort) thinkingNote = ` Publisher recommends ${effort} thinking; the current choice is preserved because that effort is unavailable or unreported for this deployment. Review thinking separately.`;
      }
      this.attribution(); this.preview(); this.renderProposals();
      $('ip-source-status').textContent = `${label(mode)} settings applied. You can adjust the request settings below.${thinkingNote}`;
    };
  }
  async pull() {
    const {$} = this;
    if (!this.metadata) { $('ip-source-status').textContent = 'Wait for the inference settings editor to load.'; return; }
    const request = {repository:$('ip-repository').value, revision:$('ip-revision').value};
    const pullId = this.pullId = (this.pullId || 0) + 1;
    this.pendingPull = null;
    $('ip-proposal').innerHTML = '';
    $('ip-pull').disabled = true; $('ip-source-status').textContent = 'Reading publisher settings for all modes…';
    try {
      const result = await this.api('/api/inference-profiles/pull', request);
      if (!this.alive() || pullId !== this.pullId) return;
      if (!this.sourceMatches(request)) {
        $('ip-source-status').textContent = 'Source changed during the pull. Pull again for the selected source.'; return;
      }
      if (!result.proposals) throw Error('The running console needs to be restarted to load the updated recommendation importer.');
      this.pendingPull = {request, result};
      this.renderProposals();
      $('ip-source-status').textContent = 'Recommendations loaded. Review a mode below and use its settings in the draft.';
    } catch (error) { if (this.alive() && pullId === this.pullId) $('ip-source-status').textContent = error.message; }
    finally { if (this.alive() && pullId === this.pullId) $('ip-pull').disabled = false; }
  }
  apply(entry) {
    if (!this.$('ip-explicit').checked) return entry;
    if (!this.metadata) throw Error('Wait for the inference settings editor to load.');
    if (this.native) {
      entry.sampling_era = this.metadata.native_era;
      entry.output_budget = 'pi';
      const thinking = this.thinkingProfile(entry), chosen = this.$('ip-thinking').value;
      if (thinking.source.kind === 'backend' && chosen && !thinking.levels.includes(chosen) &&
          (this.thinkingEdited || !this.copy || entry.context_window !== this.copy.context_window))
        throw Error(`This backend cannot apply ${chosen} at the declared serving context. Select an available thinking level explicitly.`);
      if (this.thinkingEdited || this.thinkingDeclarationEdited || thinking.generated && this.copy?.model !== entry.model) {
        if (chosen && !this.hasThinkingTransport(entry,thinking)) throw Error('Choose the endpoint’s request format under “Declare this model’s thinking controls” so the selected level can be sent.');
        if (!thinking.levels.includes(chosen)) throw Error('Choose a supported thinking level for this model.');
        if (chosen) entry.pi_thinking_level = chosen;
        else delete entry.pi_thinking_level;
        if (thinking.generated) {
          entry.pi_model ??= {};
          entry.pi_model.thinkingLevelMap = structuredClone(thinking.map);
          if (thinking.reasoning === false) entry.pi_model.reasoning = false;
          else entry.pi_model.reasoning = true;
          if (thinking.format) {
            entry.pi_model.compat ??= {};
            Object.assign(entry.pi_model.compat,{thinkingFormat:thinking.format,supportsReasoningEffort:true});
            if (thinking.format === 'chat-template') entry.pi_model.compat.chatTemplateKwargs = {
              ...entry.pi_model.compat.chatTemplateKwargs,
              enable_thinking:{$var:'thinking.enabled'}, reasoning_effort:{$var:'thinking.effort',omitWhenOff:true}};
          }
          entry.thinking_support = {...thinking.source,model:entry.model,levels:[...thinking.levels]};
          if (thinking.labels) Object.assign(entry.thinking_support,{labels:structuredClone(thinking.labels),map:structuredClone(thinking.map),base_url:entry.base_url});
        }
      }
      const values = this.values();
      for (const key of this.edited) {
        const path = this.nativePath(key);
        if (!path) throw Error(`No native request mapping for ${this.metadata.fields[key]}. Review the selected backend.`);
        if (this.source?.conflicts?.[key] && !(key in values)) throw Error(`Choose a value for ${this.metadata.fields[key]}: publisher sources conflict.`);
        const value = values[key];
        if (typeof value === 'number' && (!Number.isFinite(value)
          || ['temperature','top_k'].includes(key) && value < 0
          || ['top_p','min_p'].includes(key) && (value < 0 || value > 1 || key === 'top_p' && value === 0)
          || key === 'repetition_penalty' && value <= 0
          || ['presence_penalty','frequency_penalty'].includes(key) && Math.abs(value) > 2
          || ['top_k','seed'].includes(key) && !Number.isSafeInteger(value))) throw Error(`Invalid ${this.metadata.fields[key]}.`);
        entry.pi_model ??= {};
        // Supplying chatTemplateKwargs replaces Pi's backend default object.
        // Preserve that object's dynamic thinking keys when first adding history.
        if (path[0] === 'compat' && !Object.hasOwn(entry.pi_model.compat || {}, 'chatTemplateKwargs')) {
          entry.pi_model.compat ??= {};
          entry.pi_model.compat.chatTemplateKwargs = {enable_thinking:{$var:'thinking.enabled'}, reasoning_effort:{$var:'thinking.effort',omitWhenOff:true}};
        }
        let target = entry.pi_model;
        for (const part of path.slice(0,-1)) target = target[part] ??= {};
        if (key in values) target[path.at(-1)] = values[key];
        else delete target[path.at(-1)];
      }
      if (this.sourceEdited) entry.inference_recommendations = {source:structuredClone(this.source), server_managed:[...this.serverManaged]};
      entry.inference_profile = {mapping_version:this.metadata.native_era,
        backend:this.$('ip-backend').value, backend_version:this.$('ip-version').value.trim(),
        route:{kind:this.$('ip-route').value, ...(this.$('ip-route').value === 'dsg' ? {name:this.$('ip-route-name').value.trim()} : {})}};
      return entry;
    }
    const values = this.values();
    // A conversion is a new reviewed profile. Move only recognized legacy keys;
    // unknown additional fields remain visible and fail validation, never vanish.
    for (const key of Object.keys(this.metadata.fields)) {
      if (key in values) { delete entry[key]; if (entry.extra) delete entry.extra[key]; }
      if (key in values && entry.extra?.chat_template_kwargs) delete entry.extra.chat_template_kwargs[key];
    }
    if (entry.extra?.chat_template_kwargs && !Object.keys(entry.extra.chat_template_kwargs).length) delete entry.extra.chat_template_kwargs;
    if (entry.extra && !Object.keys(entry.extra).length) delete entry.extra;
    entry.sampling_era = this.metadata.era;
    entry.output_budget = this.$('ip-output').value;
    entry.inference_profile = {mapping_version:this.metadata.mapping_version, backend:this.$('ip-backend').value,
      backend_version:this.$('ip-version').value.trim(), lane:this.$('ip-lane').value,
      route:{kind:this.$('ip-route').value, ...(this.$('ip-route').value === 'dsg' ? {name:this.$('ip-route-name').value.trim()} : {})},
      values, ...(this.serverManaged.length ? {server_managed:[...this.serverManaged]} : {}), ...(this.source ? {source:structuredClone(this.source)} : {})};
    return entry;
  }
}
if (typeof module !== 'undefined') module.exports = InferenceProfileEditor;
