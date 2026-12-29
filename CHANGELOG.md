# Changelog

## 4.1.2 — 2026-12-29

### Documentation, Hardware-Bracketed Showcase & Artwork Polish

- **Like-hardware reference brackets & single-run variance guidance:** Replaced the mixed-hardware README showcase table with separate single-hardware brackets (`3× DGX Spark`, `2× DGX Spark`, `Apple M3 Ultra`, and `1× DGX Spark`), added [`docs/assets/hourglass-hardware-brackets.svg`](docs/assets/hourglass-hardware-brackets.svg) and refreshed [`docs/assets/hourglass-hero.jpg`](docs/assets/hourglass-hero.jpg), added lossless `Mistral 5 NemoChonk-Flash 422B-A24B` (`103.6` net pts on `3× Spark TP=3`), corrected `GLM-5.3-Flash EXL3` text/vision subtotals, and documented non-exhaustive scope and single-run measurement variance.
- **Mistral 5 / `NemoChonk-Flash` `pi-native-v1` guidance:** Documented `min_p: 0.005` + `requiresReasoningContentOnAssistantMessages: true` setup in `README.md` and [`docs/issues-for-agents.md`](docs/issues-for-agents.md).
- **Aligned `4.1.1+` docs with runtime defaults:** Synced [`docs/scoring.md`](docs/scoring.md), [`docs/methodology.md`](docs/methodology.md), and [`docs/agent-setup.md`](docs/agent-setup.md) with `no-question-timeout-v1` (`question_deadline.py`) and `python3 hourglass.py init-demo`.

## 4.1.1 — 2026-12-19

### Engine, Sandbox & Backend Improvements

- **Allowlist OS sandbox (`sandbox-exec`):** Upgraded `hourglass.py` workspace confinement from a home-directory denylist to an explicit macOS Seatbelt filesystem allowlist (`(deny file-read* file-write*)` by default, permitting only system/Homebrew/active-runtime roots and the per-attempt workspace while denying `$HOME`, `/tmp`, `tasks/`, `evaluations/`, `results/`, `runtime-diagnostics/`, and linked Git worktrees), backed by `tests/native_workspace_isolation.py`.
- **9-backend native Pi catalog & server output-budget support:** Added `mlxvlm` (top-level `enable_thinking` + `reasoning_effort`), certified `output_budget: "server"` on `vllm` (`harness/context-budget.mjs`), added `hf-settings-v3` publisher capability import, LM Studio `/api/v1/models` `allowed_options` discovery, `llama.cpp` `/props` Jinja effort discovery, TensorFold Prometheus live throughput telemetry, and structured thinking settings capture.
- **No arbitrary client HTTP/question timeouts:** Disabled pinned SDK per-request and HTTP idle timeouts (`harness/no-request-timeout.mjs`, `httpIdleTimeoutMs: 0`) and removed per-question/warm-up timer cutoffs on new runs so deep local prefill and reasoning turns are bounded solely by the 3,600-second active Hourglass clock.
- **Interactive chart focus toolbar:** Added Top-N filtering (`Top 8`, `Top 12`, `Top 20`, `All`), model search, `Final only`, `Compact view`, hover tooltips, and click-to-pin series highlighting across the Points-over-Time, Score Ranking, and Accuracy/Efficiency Quadrant tabs.
- **3-modality starter demo bank (`hourglass.py init-demo`):** Added `examples/starter-bank/` (`demo-repo-bugfix`, `demo-chart-vision` with a pure-stdlib deterministic PNG generator, and `demo-rule-system` with dual-solver verification) plus `python3 hourglass.py init-demo` with private-bank collision protection.
- **Bug fixes:**
  - Regenerate `leaderboard.md` and `frontier.md` in `web.py`'s worker finalizer after persisting final run timing so runs stopped at the 3,600-second deadline immediately transition from `in_progress` to `final`.
  - Fixed missing `ui/question-flags.js` (`QUESTION_REVIEW_FLAGS` `ReferenceError`) in the public Questions tab.
  - Updated `tests/pi_original_prompt_integration.py` for workspace scratch-path prompt instructions.

## 4.1.0 — 2026-09-12

- Added experimental per-prefix ridge live score forecasting alongside measured earned points and official final scores.
- Moved new-run setup into an on-demand, keyboard-accessible right-side drawer preserving drafts on close.
- Collapsed technical setup details and removed redundant score breakdown cards beneath the chart.

### A focused workspace

- Moved the question library into a dedicated Questions tab beside Runs and Archived runs.
- Added question previews, a model filter, and sortable answer-time, outcome-rate, points and attempt-count columns. Column headings toggle direction and expose accessible sort state.
- Removed question-selection controls. New benchmarks require the full installed bank; the server determines execution order and rejects subsets. New targeted reruns are disabled without deleting historical repair records.
- Simplified graph labels to avoid repeated hardware names and policy/deadline text. Detailed metadata remains in the run records.
- Added regression coverage for statistic definitions, revision matching, duplicate exclusion, header sorting, full-bank enforcement and preserved historical resumes.

### Documentation

- Added the [workspace guide](docs/workspace.md) and refreshed the README, scoring and maintainer guidance.
- Removed stale descriptions of AUC scoring, forecasts and selectable benchmark subsets.

## 4.0.0 — 2026-09-12

- Replaced the headline metric with recorded total points; removed AUC scoring, forecasts and custom calibration.
- Added automatic whole-bank rounds: wrong answers, unfinished questions, then correct answers, slowest first within each group. All attempts share the original one-hour clock.
- Added visible chart tabs, run-identifying line labels, and reversible archive/restore.
- Preserved frozen run evidence and existing model configuration. New runs and resumes use an unscored warm-up before their scoring clocks start.
