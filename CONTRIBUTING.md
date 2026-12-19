# Contributing to Hourglass

Thank you for helping improve Hourglass! Hourglass is built around three non-negotiable engineering invariants: **zero benchmark contamination**, **reproducible frozen-harness execution**, and **honest hardware/configuration provenance**.

## Core Rules for Contributors

1. **Never commit real benchmark questions, answer keys, or private runtime data.**
   - `tasks/`, `incoming/`, `banks/`, `evaluations/`, `results/`, `logs/`, `sandboxes/`, `models.json`, `hardware-profiles.json`, `provenance.json`, `leaderboard.md`, and `frontier.md` are local-only and blocked by `scripts/check_public_release.py`.
   - Only small, synthetic, MIT-licensed toy tasks belong under `examples/` (`examples/hello-world/` and `examples/starter-bank/`).
2. **Do not modify `vendor/pi-0.85.1/` or `harness/pi-lock.json` casually.**
   - Hourglass verifies SHA-256 hashes for all 13,542 vendored Pi files before every question attempt. Changing the agent harness requires a dedicated versioned snapshot, license audit, and full native-isolation validation (see [`docs/frozen-pi.md`](docs/frozen-pi.md)).
3. **Zero external runtime dependencies in the Python controller.**
   - The Hourglass controller (`hourglass.py`, `web.py`, and companion modules) uses the Python 3.10+ standard library plus Node.js 22.19+ for the vendored Pi 0.85.1 SDK.
4. **Distinguish request mappings from verified server behavior.**
   - Read [`docs/server-specifics-guide.md`](docs/server-specifics-guide.md) and [`docs/inference-profiles.md`](docs/inference-profiles.md) before adding or modifying backend compatibility fields in `inference_profiles.py` or `stock_pi.py`.

## Pre-PR Verification Suite

Run the full test and privacy suite from the repository root before opening a pull request:

```sh
# 1. Privacy & credential gate (fails closed on private paths, keys, or personal home-directory leaks)
python3 scripts/check_public_release.py

# 2. Python unit test suite
python3 -m unittest discover -s tests -p 'test_*.py'

# 3. JavaScript UI, predictor, model-picker & settings tests
for f in tests/test_*.js tests/test_*.mjs; do node "$f" || exit 1; done

# 4. Native frozen-Pi & macOS sandbox-exec integration fixtures
python3 tests/pi_native_integration.py
python3 tests/pi_explicit_integration.py
python3 tests/pi_original_prompt_integration.py
python3 tests/pi_diagnostic_isolation.py
python3 tests/pi_file_worker_isolation.py
python3 tests/native_bank_isolation.py
python3 tests/native_controller_isolation.py
python3 tests/native_workspace_isolation.py
```

All pull requests are licensed under the [MIT License](LICENSE).
