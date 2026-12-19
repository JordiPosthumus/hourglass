# Hourglass

![Hourglass — 60-Minute Agent Benchmark](docs/assets/hourglass-hero.jpg)

[![CI Checks](https://github.com/JordiPosthumus/hourglass/actions/workflows/checks.yml/badge.svg)](https://github.com/JordiPosthumus/hourglass/actions/workflows/checks.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-177b61.svg)](LICENSE)
[![Agent Harness: Frozen Pi 0.85.1](https://img.shields.io/badge/Agent_Harness-Frozen_Pi_0.85.1-131b24.svg)](docs/frozen-pi.md)
[![Scoring: net--hour--v3](https://img.shields.io/badge/Scoring-net--hour--v3_(60_min)-c6e93b.svg)](docs/scoring.md)
[![Platform: macOS Apple Silicon](https://img.shields.io/badge/Platform-macOS_Apple_Silicon-4a5568.svg)](docs/agent-setup.md)

**One active hour. Your hardware. Your private, OS-sandboxed question bank.**

**Hourglass** is a local, contamination-free benchmark engine for tool-using and multimodal LLMs. Instead of scoring static prompts on leaked public datasets with unbounded wall-clock budgets, Hourglass locks the agent loop (**Frozen Pi `0.85.1`**, 13,542 SHA-256-verified files), confines every shell and file tool inside an allowlist macOS `sandbox-exec` boundary, and measures **net difficulty-weighted engineering work completed in 3,600 active seconds (`net-hour-v3`)**.

---

## Why Hourglass Exists

1. **Public benchmarks contaminate overnight.** Any question committed to the public internet eventually enters pretraining, SFT, or RL mixtures. Hourglass ships **only** the benchmark engine, frozen agent harness, and a tiny synthetic starter pack — **you author and hold your own private `tasks/` bank locally** (`.gitignore`d and blocked by `scripts/check_public_release.py`).
2. **Untimed `pass@1` hides overthinking spirals and hardware bottlenecks.** On real local hardware, thinking tokens, `bash` tool turns, Python simulations, context compaction, and vision prefill all consume wall-clock time. A model that burns 15,000 tokens overthinking a 1-point question directly cannibalizes the questions behind it. Hourglass captures **accuracy, reasoning efficiency, and inference speed in one single number**.
3. **Zero answer-key leakage by OS enforcement.** Grading tests, answer keys, evaluation manifests, and harness diagnostics live outside the agent's workspace and are explicitly denied at the kernel level via `sandbox-exec` (with outbound network disabled inside tool calls).

![Hourglass Execution Isolation & Net-Hour-v3 Scoring Pipeline](docs/assets/hourglass-architecture.svg)

---

## How `net-hour-v3` (`total-points-v1`) Works

- **3,600 active seconds:** An unscored 128-token generation warm-up runs *before* the clock starts. Once active, model prefill, reasoning tokens, tool execution (`read`, `write`, `edit`, `bash`), compaction, and retries all consume the 60-minute budget. Pauses between explicit resumes are excluded.
- **Difficulty-weighted rewards & wrong-answer discipline:**
  - **Correct attempt within 3,600s:** earns its frozen authored weight (`1.00` to `2.00` points across Code, Charts tiers 1–10, Games tiers 1–5, Math levels, and 2-point Rule-System Challenges).
  - **Incorrect final submission:** **`−1.00` point penalty** (discouraging blind guessing).
  - **Unfinished at deadline or unsupported vision on an image task:** **`0.00` points**.
- **Whole-bank rounds inside one shared hour:**
  - **Round 1:** Runs the full installed bank in a deterministic interleaved cadence (`easy → medium → hard`, rotating domains, with seeded per-run option-ID randomization).
  - **Round 2+ (`whole-bank-slowest-wrong-first-v1`):** If a fast, disciplined model finishes the entire bank before 60 minutes expire, Hourglass automatically starts another fresh-workspace pass ordered **wrong answers → unfinished → correct answers (slowest latest attempt first)**. Every round attempt uses a brand-new conversation and clean workspace (no prior answers or grades leak into context) and adds its own reward or penalty.

---

## Reference 60-Minute Hardware Showcase

Aggregate results measured on Jordi's private **135-question multimodal & agentic bank** (`222.1` single-pass available points across seeded repo bugfixes, multi-repo discovery, chart vision, math/logic, games, and rule-system challenges; zero private questions are distributed in this repo):

| Model & Recipe | Hardware & Serving Stack | Thinking | Net Hourglass Score (`net-hour-v3`) | Solved / Attempted | Text / Vision Subtotals |
|---|---|---|---:|---:|---|
| **[`DeepSeek-V4.1-Flash-1214 + TinyERC1`](https://jordisblog.com/posts/tinyerc1-1214/)** | `3× DGX Spark` TP3 · [`spark-ds41f`](https://github.com/christopherowen/spark-ds41f) `candidate-86` | High (`75`) | **`212.6`** `/ 222.1` | `130 / 131` (`99.2%`) | Text `150.8` · Vision `61.9` |
| **`DeepSeek-V4.1-Flash-1214 Stock`** | `3× DGX Spark` TP3 · [`spark-ds41f`](https://github.com/christopherowen/spark-ds41f) `candidate-86` | High (`75`) | **`171.0`** `/ 222.1` | `106 / 108` (`98.1%`) | Text `119.0` · Vision `52.0` |
| **`DeepSeek-V4.1-Flash-1017 Stock`** | `3× DGX Spark` TP3 · `vllm` | High (`75`) | **`100.7`** `/ 222.1` | `65` solved | Multimodal (`text` + `image`) |
| **`Qwen3.8-Flash-Next hibrid48`** | `2× DGX Spark` RDMA TP2 · `vllm` | XHigh | **`96.2`** `/ 222.1` | `61` solved | Multimodal (`text` + `image`) |
| **`Qwen3.8-Flash-Next 8-bit`** | `Apple M3 Ultra 512 GiB` · MLX | Medium | **`85.8`** `/ 222.1` | `55` solved | Multimodal (`text` + `image`) |
| **`GLM-5.3-Flash EXL3 TensorFold`** | `2× DGX Spark` TP2 · TensorFold | Max | **`30.7`** `/ 222.1` | `21` solved | Text-only (`vision = 0`) |

> **Methodological note:** [`TinyERC1`](https://github.com/JordiPosthumus/ExamReflex) is a compact conditional-reasoning LoRA trained with clean-room synthetic data that preserves deep High-effort reasoning on hard multi-step problems while eliminating unproductive overthinking spirals — unlocking **+23 more completed attempts (`130` vs `106` solved)** and **`+41.6` net points** on identical `3× DGX Spark` hardware within the same 60-minute window. Read the full engineering write-up at **[`jordisblog.com/posts/tinyerc1-1214/`](https://jordisblog.com/posts/tinyerc1-1214/)**. Scores from different private question banks are not cross-comparable; always hold your own bank, hardware group, and `net-hour-v3` policy fixed when comparing models.

---

## 2-Minute Quickstart

**Prerequisites:** macOS on Apple Silicon (`sandbox-exec`), **Python 3.10+**, **Node.js 22.19+**, **Git**, and any OpenAI-compatible tool-calling inference server (`vLLM`, `SGLang`, `LM Studio`, `llama.cpp`, `oMLX`, `MLX-VLM`, `DS4`, `MTPLX`, or `Ollama`).

### 1. Clone & install the 3-modality synthetic starter demo

```sh
git clone https://github.com/JordiPosthumus/hourglass.git
cd hourglass

# Installs & certifies 3 synthetic MIT tasks (repo bugfix, chart vision, rule-system challenge)
python3 hourglass.py init-demo
```

`init-demo` installs [`examples/starter-bank/`](examples/starter-bank/README.md) into `.gitignore`d `tasks/` and certifies every task (`clean passes: True | bug fails: True` for code repair + schema/answer checks for chart VQA and rule-system MCQ).

### 2. Launch the local console (`http://127.0.0.1:4534`)

```sh
./start-hourglass.sh
```

Open **`http://127.0.0.1:4534` → Model settings** to auto-discover your local **LM Studio** library or inspect any **OpenAI-compatible `/v1` endpoint** (`vLLM`, `llama.cpp`, `oMLX`, `MLX-VLM`, `SGLang`, `DS4`), record the inference machine hardware, and start a timed run.

<details>
<summary><strong>Example <code>models.json</code> profiles (vLLM / DeepSeek-V4.1, LM Studio, MLX-VLM)</strong></summary>

 Hourglass `4.1+` uses native **`pi-native-v1`** declarations (`stock_pi.py`). Two critical tips from [`docs/issues-for-agents.md`](docs/issues-for-agents.md):
- **Never blindfold multimodal models:** Always include `"image"` in `pi_model.input` (`["text", "image"]`) for vision-capable checkpoints so chart tasks use native vision instead of slow `bash` OCR fallbacks.
- **vLLM output sizing & `store` compatibility:** Selecting `"backend": "vllm"` automatically sets `compat.supportsStore: false`, and setting `"output_budget": "server"` strips client `max_tokens` reservations so vLLM fills the exact remaining context window without prompt-budget HTTP 400 rejections.

```json
{
  "models": [
    {
      "name": "ds41-flash-vllm",
      "base_url": "http://127.0.0.1:8000/v1",
      "model": "deepseek-ai/DeepSeek-V4.1-Flash",
      "context_window": 262144,
      "max_tokens": 131072,
      "sampling_era": "pi-native-v1",
      "output_budget": "server",
      "pi_thinking_level": "high",
      "inference_profile": {
        "mapping_version": "pi-native-v1",
        "backend": "vllm",
        "backend_version": "vllm-0.11",
        "route": { "kind": "direct" }
      },
      "pi_model": {
        "reasoning": true,
        "input": ["text", "image"],
        "samplingParams": { "temperature": 1.0, "top_p": 0.95 }
      }
    },
    {
      "name": "local-lmstudio",
      "base_url": "http://127.0.0.1:1234/v1",
      "model": "REPLACE_WITH_LOADED_MODEL_ID",
      "context_window": 131072,
      "max_tokens": 65536,
      "sampling_era": "pi-native-v1",
      "output_budget": "pi",
      "pi_thinking_level": "high",
      "inference_profile": {
        "mapping_version": "pi-native-v1",
        "backend": "lmstudio",
        "backend_version": "lmstudio-0.4",
        "route": { "kind": "direct" }
      },
      "pi_model": {
        "reasoning": true,
        "input": ["text", "image"]
      }
    }
  ]
}
```
</details>

<details>
<summary><strong>One-paste prompt: let your coding agent set up Hourglass for you</strong></summary>

```text
Set up https://github.com/JordiPosthumus/hourglass locally. Read README.md,
docs/agent-setup.md, docs/issues-for-agents.md, and docs/maintenance.md first.
Inspect my running local LLM endpoint without altering its server launcher,
context window, cache, or concurrency. Configure models.json (preserving any
existing entries and setting pi_model.input: ["text", "image"] if my endpoint
supports vision). Run `python3 hourglass.py init-demo` to verify the 3-modality
starter bank and frozen Pi 0.85.1 harness, keep all private tasks and keys out
of Git, and show me how to start my first timed UI run on http://127.0.0.1:4534.
```
</details>

---

## Author Your Own Private, Contamination-Free Benchmark Bank

Once your endpoint passes the 3-task starter demo, delete `tasks/demo-*` and build a **private `tasks/` bank** tailored to the engineering, vision, and reasoning work you actually care about. Every task lives in `tasks/<task-id>/task.json` (see [`docs/question-authoring-recipe.md`](docs/question-authoring-recipe.md) and [`docs/task-format.md`](docs/task-format.md)).

### Modality 1 · Seeded-Defect Git Repo Bugfixes (`kind: "fix"`)

Turn real commits or private repositories you own into reproducible debugging challenges with out-of-workspace hidden unit tests:

```sh
# 1. Seed a defect into a Git snapshot and register hidden grading tests in tasks/<id>/verify/
python3 hourglass.py generate billing-tz-cutoff \
  --repo ~/private-repos/billing-engine \
  --ref HEAD \
  --test tests/test_invoice_cutoff.py \
  --exclude tests/test_invoice_cutoff.py \
  --mutation "billing/cutoff.py|cutoff < ts <= end|cutoff - 1 <= ts <= end" \
  --tier 3 \
  --title "Fix UTC midnight invoice boundary off-by-one" \
  --verify "python3 -m pytest -q tests_hidden"

# 2. Certify that the clean commit PASSES and the mutated snapshot FAILS
python3 hourglass.py cert billing-tz-cutoff
```

During evaluation, the agent receives an isolated Git snapshot of the mutated codebase **without** `verify/`. When the agent calls `submit`, Hourglass injects `verify/` into `tests_hidden/`, runs the verifier, and checks SHA-256 anti-tamper hashes on protected files.

### Modality 2 · Deterministic Multimodal Chart VQA (`kind: "chart-vqa"` or `kind: "mcq"` + `assets`)

Ingest a deterministic chart bundle (where each Python generator script reproduces its ground-truth answer at intake time):

```sh
# Bundle layout: manifest.json ({"bundle":"chart-vqa"}), challenges.jsonl, charts/*.png, gen/*.py
python3 hourglass.py intake ~/private-authoring/my-charts-bundle
```

Or author an individual multimodal task directly at `tasks/my-chart-001/task.json` with `"kind": "mcq"`, `"mode": "option_id"`, `"assets": ["chart.png"]`, `"options": [{"id": "001", "text": "..."}, ...]`, and `"answer": "003"` (see [`examples/starter-bank/demo-chart-vision/`](examples/starter-bank/demo-chart-vision/task.json)).

### Modality 3 · Structured MCQ & Numeric Rule-System Packs (`hourglass.py intake-bundle`)

Keep public prompts/inputs strictly separated from private answer keys during authoring, then ingest an entire multi-question pack in one command:

```text
my-challenge-pack/
├── public/
│   ├── questions.jsonl      # id, section, family, tier, title, mode ("option_id"|"numeric"), question, options
│   └── figures/             # optional chart images referenced by "image"
└── private/
    └── answer-key.json      # {"H001": {"answer": "006"}, "M001": {"answer_value": 42.5, "absolute_tolerance": 0.01}}
```

```sh
python3 hourglass.py intake-bundle ~/private-authoring/my-challenge-pack
python3 hourglass.py cert H001
```

### Verify Kernel Sandbox Isolation & Fork Privacy

```sh
# Prove from inside a live sandboxed workspace that answer keys, tasks/, and localhost APIs are unreadable
python3 hourglass.py escapetest demo-repo-bugfix

# Prove zero private paths, credentials, or personal home-directory paths are tracked by Git
python3 scripts/check_public_release.py
```

---

## Interactive Console & Key-Free Score Publishing

- **Focused Workspace (`http://127.0.0.1:4534`):** Dedicated **Runs**, **Archived runs**, **Questions** (sortable by average solve time, wrong rate, timeouts, errors, and points), **Current question** (showing the exact per-run shuffled option IDs presented to the model), and **Results** views.
- **Interactive Chart Focus Toolbar:** Filter dense multi-model comparisons with **Top 8 / Top 12 / Top 20 / All**, instant model search, **Final only**, **Compact view**, hover metric tooltips, and click-to-pin curve highlighting across **Points over Time**, **Score Ranking**, and **Accuracy vs. Token-Efficiency Quadrants**.
- **Live Server Throughput Telemetry:** Optional passive decode-window TPS and active-slot telemetry for `vLLM`, `SGLang`, `LM Studio`, `llama.cpp`, `oMLX`, `MTPLX`, `DS4` logs, TensorFold, and `Ollama` (see [`docs/telemetry.md`](docs/telemetry.md)).
- **Reviewed Public Score Export:** Export immutable, key-free SVG + JSON report bundles (`score.svg`, `comparison.svg`, `quadrants.svg`, `report.json`) containing only aggregate curves, hardware descriptors, and bank fingerprints — never prompts, options, traces, or answer keys.

---

## Documentation

| Guide | What It Covers |
|---|---|
| **[`docs/methodology.md`](docs/methodology.md)** & **[`docs/scoring.md`](docs/scoring.md)** | `net-hour-v3` (`total-points-v1`) rules, difficulty weights, whole-bank rounds, and comparability limits |
| **[`docs/question-authoring-recipe.md`](docs/question-authoring-recipe.md)** & **[`docs/task-format.md`](docs/task-format.md)** | End-to-end private bank authoring, dual-solver verification, distractor design, and JSON Schema (`schemas/task.schema.json`) |
| **[`docs/private-question-bank.md`](docs/private-question-bank.md)** | Keeping your private bank in a separate offline Git bundle and registering extra sandbox-denied directories |
| **[`docs/frozen-pi.md`](docs/frozen-pi.md)** | Vendored **Pi `0.85.1`** architecture, SHA-256 lock verification (`harness/pi-lock.json`), and upstream credit |
| **[`docs/inference-profiles.md`](docs/inference-profiles.md)** & **[`docs/server-specifics-guide.md`](docs/server-specifics-guide.md)** | `pi-native-v1` declarations across all 9 backends (`vllm`, `sglang`, `omlx`, `mlxvlm`, `ds4`, `llamacpp`, `lmstudio`, `mtplx`, `ollama`) |
| **[`docs/issues-for-agents.md`](docs/issues-for-agents.md)** | Critical setup pitfalls: avoiding multimodal blindfolding (`input: ["text", "image"]`), vLLM `output_budget: "server"`, and replayable output-space patches |
| **[`docs/workspace.md`](docs/workspace.md)** & **[`docs/maintenance.md`](docs/maintenance.md)** | Operating the controller (`./start-hourglass.sh` / `./stop-hourglass.sh`), run archiving, hardware records, and safe upgrades |
| **[`CHANGELOG.md`](CHANGELOG.md)** & **[`CONTRIBUTING.md`](CONTRIBUTING.md)** | Release history, contributor rules, and full local verification suite |

---

## Credits & License

Hourglass is built on **[Pi](https://github.com/earendil-works/pi)** (`v0.85.1`), created by **Mario Zechner and the Pi contributors** ([MIT License](licenses/pi-MIT.txt), [third-party notices](THIRD_PARTY_NOTICES.md)). Pi provides the underlying agent loop, workspace tools, and context compaction; Hourglass provides the contamination-free authoring workflow, allowlist OS sandbox isolation, timed `net-hour-v3` round controller, hardware/settings provenance, and local analytics UI.

First-party Hourglass source code and synthetic starter tasks are released under the **[MIT License](LICENSE)**.
