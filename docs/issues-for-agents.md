# Issue for Agents

## Large output allowances must preserve complete prompts

A client can send a generous `max_tokens` or `max_completion_tokens` value while
its exact prompt length is known only to the backend. Tool history, retained
reasoning, templates and vision tokens can make the server's input count larger
than the client's estimate. This can happen after compaction as well as during
ordinary conversation.

Two independent rejection points matter: an early renderer can reserve the
requested output space before reading the whole prompt, and a later custom
request validator can reject the correctly reduced generation allowance. Fixing
only the shared budget helper does not fix either surrounding check. An error
that says the prompt contains **“at least”** a boundary count can reflect an early
bounded tokenization check, not the complete prompt's true size.

### Required behavior

1. Render and process the complete model input, including tools, retained
   reasoning and supported image/audio inputs, then count its actual token IDs.
2. If the prompt fills or exceeds the serving context, return a clear error.
   Do not shorten it unless the client explicitly requested truncation.
3. Resolve the requested output upper bound, or the documented default when
   omitted. Fit it into the remaining context. Retain smaller intentional limits
   and any established server/platform limits with their existing precedence.
4. Carry that resolved allowance through final sampling and beam-search
   conversion. Every custom validator must accept this remaining-space policy.
5. If generation reaches the allowance, return an honest length-limit finish
   reason and accurate usage. Log requested/effective allowance as metadata;
   do not append explanatory text to the model's answer.

For example, a context of 1,000 tokens with a 700-token prompt and an output
request of 1,000 allows 300 output tokens. Requesting only 100 still allows 100.
The declared model output capability stays intact; available space differs on
each request. With its automatic compaction enabled, frozen Pi can compact and
retry some length-stopped turns. That recovery does not guarantee completion and
does not replace the backend's exact accounting.

Do not conceal the failure with a fixed small response cap, character-based
truncation, reduced thinking, altered tool results, missing output fields or a
smaller model definition. Keep the gateway transparent. Any unrelated reduction
of an established capability requires the owner's explicit approval.

### Rebuild and replay

Use the [versioned patch bundle](../backend-patches/output-space/README.md). It
contains standard diffs, exact before/after hashes, a check/apply/rollback helper,
and installed-source regression checks. Its manifest states the supported source
snapshots and the prerequisite local Qwen contracts. Unknown or changed source
must be reviewed and rebased, not overwritten. A newer runtime may already solve
this issue; inspect and validate it before applying anything.

For vLLM, inspect the early renderer, tokenization options, `with_kwargs`, the
shared `get_max_tokens` resolver, and final `to_sampling_params` and
`to_beam_search_params`, including custom Qwen guards. Preserve explicit
truncation/padding sentinels and any earlier patches. For oMLX, inspect the shared
Qwen budget resolver and both text and prepared vision callers. Generate from
the same processed multimodal inputs used to calculate the budget.

Record exact runtime/model pins, prerequisite patches, source hashes, final image
identity, launch arguments, effective settings, backups and rollback receipts in
private operational records. Include the patch in the normal image build or
editable source installation. A one-time change inside a running container does
not survive recreation. The helper does not restart services or modify settings;
operators must verify idle state and use their established launcher.

### Acceptance evidence

Check the complete request-to-generation path, not isolated arithmetic. Include:

- A fitting prompt with an oversized output request; a smaller intentional
  request; omission; both output-field aliases separately; invalid limits.
- One token remaining, exactly full and overfull input; preservation of every
  valid input token; explicit truncation/padding tested separately.
- Tool history and a real post-compaction continuation through the actual client,
  gateway and selected worker, in streaming and complete-response modes.
- Supported vision inputs counted after processing, without processing them twice
  or changing the inputs before generation.
- A fresh synthetic cold request followed by an identical prompt with a measured
  warm cache hit. Do not clear existing caches to manufacture the comparison.
- Live effective context/output settings and unchanged sampling, reasoning, MTP,
  concurrency, cache budgets, model files and launcher settings.

Keep receipts local. State exactly which checks passed and which remain open.
A successful startup, short answer, parser test or partial benchmark run alone
is insufficient. Preserve failed attempts and their errors; do not relabel a
run spanning server changes as a uniform configuration.

---

## Never blindfold multimodal models in `models.json` (`pi_model.input`)

When adding or cloning an entry in `models.json`, **always verify `pi_model.input`**.
Cloning a text-only profile (for example, an older entry that declared
`"input": ["text"]`) onto a multimodal model such as DeepSeek V4.1 Flash silently
blindfolds the model in Pi: Hourglass omits every chart/image attachment with
`"The image is omitted and the model does not support images"`.

When blindfolded, a capable coding model will not fail fast — instead, it falls
back to writing 15–25 `bash` turns of Python `PIL`/`numpy`/`tesseract` OCR scripts
to reverse-engineer pixels from disk, burning **20+ minutes of the 1-hour Hourglass
scoring window** on chart questions that take ~5–15 seconds with native vision.

### Required pre-run check when adding a model to `models.json`

1. **Declare `"image"` explicitly for vision-capable endpoints:**
   Set `"pi_model": { "input": ["text", "image"], ... }`. Never blindly inherit
   `"input": ["text"]` from a template entry without checking the live server.
2. **Probe live multimodal support before running Hourglass:**
   Send a tiny synthetic PNG (`image_url` data URI) to the endpoint's
   `/v1/chat/completions` and verify it answers accurately with non-zero image
   tokens (e.g., `prompt_tokens_details.multimodal_tokens.image > 0`).
3. **Check `samplingParams` parity against the comparison baseline:**
   Verify `temperature` and `top_p` (e.g., `top_p: 0.95` vs `1.0`) match the
   baseline profile you intend to compare against so sampling drift is not
   mistaken for a model regression.

---

## Model & backend usability traps (`pi-native-v1`)

- **vLLM `store: false` rejection (`compat.supportsStore: false`):**
  Stock Pi sends `store: false` on generic OpenAI providers, which vLLM rejects with HTTP `400` before generation starts. Selecting `"backend": "vllm"` in `inference_profile` automatically sets `compat.supportsStore: false` in `stock_pi.py`.
- **vLLM client output-reservation rejections (`output_budget: "server"`):**
  If an unpatched vLLM server rejects requests where Pi's client-estimated `max_tokens` plus the server's exact templated prompt count exceeds `max_model_len`, set `"output_budget": "server"` on `"backend": "vllm"`. Hourglass strips the client `max_tokens` reservation at the fetch boundary (`harness/context-budget.mjs`) so vLLM fills the exact remaining context window automatically. If a server still returns a pre-generation context-budget `BadRequestError`, Hourglass stops the run cleanly rather than silently skipping the question.
- **DeepSeek-V4.1 (`vllm` / `spark-ds41f` vs `ds4`):**
  - Always declare `"input": ["text", "image"]` inside `pi_model` when serving multimodal DeepSeek-V4.1-Flash checkpoints so chart questions use native vision rather than slow bash OCR scripts.
  - On `vllm` (`thinkingFormat: "chat-template"`), Pi passes `chat_template_kwargs.enable_thinking` and `chat_template_kwargs.reasoning_effort` (`"high"` corresponds to native High / effort `75`).
  - On `ds4` (`thinkingFormat: "deepseek"`), only `off` (`none`), `high`, and `max` have distinct effort semantics, and `max` requires at least `393,216` (`384 KiB`) serving context tokens.
- **Qwen3.8 (`vllm` / `omlx` / `llamacpp` / `mtplx` / `mlxvlm`):**
  - Declare `thinkingLevelMap` explicitly when using `xhigh` (`{"minimal": null, "low": "low", "medium": "medium", "high": null, "xhigh": "xhigh", "max": null}`).
  - Multi-turn tool traces benefit from `compat.chatTemplateKwargs.preserve_thinking: true` on template backends (`vllm`, `sglang`, `omlx`, `llamacpp`).
  - On `mlxvlm` and `mtplx`, thinking controls are top-level `enable_thinking` + `reasoning_effort` (`thinkingFormat: "qwen"`), **not** `chat_template_kwargs`.
- **GLM-5.3-Flash (`llamacpp` / `ds4` / `vllm`):**
  - Publisher card (`zai-org/GLM-5.3-Flash`) declares `low`, `high`, and `max` (default `max`, `temperature: 1.0`, `top_p: 0.95`). When served behind `ds4` at `262,144` context, `max` remains gated by `ds4`'s `393,216`-token context floor; select `high` explicitly rather than faking `context_window`.
- **Mistral 5 / `NemoChonk-Flash` (`vllm` / `spark-nemochonk`):**
  - Always include `"min_p": 0.005` alongside `"temperature": 1.0, "top_p": 1.0` in `pi_model.samplingParams`. Over Tekken's `262,144` vocabulary, running `temperature: 1.0` + `top_p: 1.0` with `min_p: 0` samples low-probability tail tokens and degrades syntax ("caveman" phrasing) and tool formatting.
  - Set `"input": ["text", "image"]` for the 30-layer Pixtral vision tower, and set `"requiresReasoningContentOnAssistantMessages": true` with `"chatTemplateKwargs": {"enable_thinking": true, "reasoning_effort": "high"}` inside `pi_model.compat` so multi-turn tool loops preserve `reasoning_content`.
