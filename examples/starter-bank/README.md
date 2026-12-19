# Starter Demo Bank (3 Modalities · MIT Synthetic Examples)

This starter pack demonstrates **all three Hourglass task modalities** using small, self-contained, 100% synthetic MIT-licensed toy tasks so you can exercise the frozen Pi 0.85.1 agent loop, OS `sandbox-exec` isolation, multimodal vision transport, randomized option layout, and hidden verifiers in two minutes before authoring your own private benchmark bank.

| Task ID | Modality | Authored Weight | What It Exercises |
|---|---|---:|---|
| `demo-repo-bugfix` | Seeded-defect multi-file repo repair (`kind: "fix"`, `section: "code"`) | `1.00` | Multi-file Python workspace (`ledger/`), `bash`/`read`/`edit` tools, anti-tamper hash checks, and out-of-workspace hidden unit tests (`verify/test_rolling_ledger.py`) certified via `hourglass.py cert`. |
| `demo-chart-vision` | Multimodal chart VQA (`kind: "mcq"`, `section: "charts"`, `tier: 3`) | `1.22` | Pure-stdlib deterministic PNG chart (`generate_chart.py`), base64 image attachment to vision-capable endpoints, SLA filtering + arithmetic, and per-run randomized option IDs via `answer_question`. |
| `demo-rule-system` | Structured rule-system challenge (`kind: "mcq"`, `section: "challenge"`) | `2.00` | Exact state-machine specification + workspace `input.json` (`public_preview_files`), 12 balanced nearby distractors, and dual-solver ground-truth verification (`verify_starter_bank.py`). |

## Install & Certify in One Command

From the repository root:

```sh
python3 hourglass.py init-demo
./start-hourglass.sh
```

`init-demo` copies the three starter tasks into `tasks/` (which is `.gitignore`d) and runs `hourglass.py cert` on each task. It refuses to mix demo tasks into an existing private `tasks/` directory unless `--append` is passed explicitly.

## Re-verify Deterministic Generators

```sh
python3 examples/starter-bank/verify_starter_bank.py
```

> **Important:** Because these three tasks live in a public repository, do **not** use them to rank models. Once you have verified your endpoint, vision input, and sandbox setup, move or remove `tasks/demo-*` and populate `tasks/` with your own private, contamination-free questions.
