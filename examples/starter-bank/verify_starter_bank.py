#!/usr/bin/env python3
"""Dual-solver reference verifier for examples/starter-bank/ tasks.

Proves demo-rule-system's unique answer across two independent implementations
and computes plausible rule-perturbation distractors so all 12 options are distinct.
"""
from functools import reduce
from pathlib import Path
import json
import subprocess
import sys

INPUT_DATA = {
    "bucket_cap": 18,
    "initial_tokens": 10,
    "refill_per_tick": 7,
    "queue_caps": {"Q0": 12, "Q1": 16, "Q2": 20},
    "ticks": [
        {"tick": 1,  "arrivals": {"Q0": 4, "Q1": 5, "Q2": 6}},
        {"tick": 2,  "arrivals": {"Q0": 3, "Q1": 4, "Q2": 5}},
        {"tick": 3,  "arrivals": {"Q0": 6, "Q1": 6, "Q2": 4}},
        {"tick": 4,  "arrivals": {"Q0": 0, "Q1": 3, "Q2": 8}},
        {"tick": 5,  "arrivals": {"Q0": 5, "Q1": 2, "Q2": 3}},
        {"tick": 6,  "arrivals": {"Q0": 2, "Q1": 7, "Q2": 6}},
        {"tick": 7,  "arrivals": {"Q0": 4, "Q1": 4, "Q2": 4}},
        {"tick": 8,  "arrivals": {"Q0": 1, "Q1": 0, "Q2": 9}},
        {"tick": 9,  "arrivals": {"Q0": 6, "Q1": 5, "Q2": 5}},
        {"tick": 10, "arrivals": {"Q0": 0, "Q1": 2, "Q2": 2}},
        {"tick": 11, "arrivals": {"Q0": 5, "Q1": 6, "Q2": 7}},
        {"tick": 12, "arrivals": {"Q0": 3, "Q1": 1, "Q2": 4}},
    ],
}


def solve_imperative(data: dict) -> tuple[int, int, int]:
    """Method A: explicit step-by-step mutable simulation.

    Order within each tick t = 1..N:
      1. Refill: tokens = min(bucket_cap, tokens + refill_per_tick).
      2. Enqueue arrivals into Q0, Q1, Q2; any units exceeding queue_caps[q] are dropped
         immediately and added to `dropped_total`.
      3. Drain in strict priority order Q0, then Q1, then Q2:
         - Q0 packets cost 2 tokens each (`sent = min(Q0, tokens // 2)`).
         - Q1 packets cost 1 token each (`sent = min(Q1, tokens)`).
         - Q2 packets cost 1 token each (`sent = min(Q2, tokens)`).
      4. Checksum accumulate: after draining tick t, add `t * (sent_Q0 + sent_Q1 + sent_Q2)`
         to `weighted_sent`.
    Returns `(weighted_sent, dropped_total, final_tokens)`.
    """
    tokens = data["initial_tokens"]
    cap = data["bucket_cap"]
    refill = data["refill_per_tick"]
    qcaps = data["queue_caps"]
    q = {"Q0": 0, "Q1": 0, "Q2": 0}
    weighted_sent = 0
    dropped_total = 0

    for row in data["ticks"]:
        t = row["tick"]
        tokens = min(cap, tokens + refill)
        for name in ("Q0", "Q1", "Q2"):
            total = q[name] + row["arrivals"][name]
            if total > qcaps[name]:
                dropped_total += total - qcaps[name]
                q[name] = qcaps[name]
            else:
                q[name] = total

        s0 = min(q["Q0"], tokens // 2)
        q["Q0"] -= s0
        tokens -= 2 * s0

        s1 = min(q["Q1"], tokens)
        q["Q1"] -= s1
        tokens -= s1

        s2 = min(q["Q2"], tokens)
        q["Q2"] -= s2
        tokens -= s2

        weighted_sent += t * (s0 + s1 + s2)

    return weighted_sent, dropped_total, tokens


def solve_functional(data: dict) -> tuple[int, int, int]:
    """Method B: pure immutable state-transition fold."""
    def step(state, row):
        tok, q0, q1, q2, wsum, drop = state
        tok1 = min(data["bucket_cap"], tok + data["refill_per_tick"])
        a0, a1, a2 = row["arrivals"]["Q0"], row["arrivals"]["Q1"], row["arrivals"]["Q2"]
        c0, c1, c2 = data["queue_caps"]["Q0"], data["queue_caps"]["Q1"], data["queue_caps"]["Q2"]
        nq0, d0 = min(c0, q0 + a0), max(0, q0 + a0 - c0)
        nq1, d1 = min(c1, q1 + a1), max(0, q1 + a1 - c1)
        nq2, d2 = min(c2, q2 + a2), max(0, q2 + a2 - c2)
        s0 = min(nq0, tok1 // 2)
        rem1 = tok1 - 2 * s0
        s1 = min(nq1, rem1)
        rem2 = rem1 - s1
        s2 = min(nq2, rem2)
        rem3 = rem2 - s2
        return (rem3, nq0 - s0, nq1 - s1, nq2 - s2, wsum + row["tick"] * (s0 + s1 + s2), drop + d0 + d1 + d2)

    tok, _, _, _, wsum, drop = reduce(step, data["ticks"], (data["initial_tokens"], 0, 0, 0, 0, 0))
    return wsum, drop, tok


def format_tuple(triple: tuple[int, int, int]) -> str:
    w, d, tok = triple
    return f"weighted_sent={w}, dropped={d}, final_tokens={tok}"


def main():
    here = Path(__file__).resolve().parent
    res_a = solve_imperative(INPUT_DATA)
    res_b = solve_functional(INPUT_DATA)
    assert res_a == res_b, f"Dual-solver mismatch: {res_a} != {res_b}"
    truth_str = format_tuple(res_a)

    if "--write" in sys.argv:
        w, d, tok = res_a
        # 12 distinct, balanced options around true (w, d, tok)
        candidates = [
            (w - 18, d + 2, tok),
            (w - 11, d, tok + 1),
            (w - 6, d + 1, tok),
            (w - 3, d, tok),
            (w, d - 1, tok),
            (w, d, tok),          # <-- true answer at 006
            (w, d + 1, tok),
            (w, d, tok + 1),
            (w + 4, d, tok),
            (w + 9, d - 1, tok + 1),
            (w + 14, d - 2, tok),
            (w + 22, d, max(0, tok - 1)),
        ]
        assert len(set(candidates)) == 12
        options = [{"id": f"{i:03d}", "text": format_tuple(c)} for i, c in enumerate(candidates, 1)]
        task = {
            "id": "demo-rule-system",
            "kind": "mcq",
            "mode": "option_id",
            "section": "challenge",
            "family": "token_bucket_router",
            "challenge_rank": 1,
            "tier": 5,
            "title": "Starter demo (challenge): 3-queue priority token-bucket router",
            "public_preview_files": ["input.json"],
            "files": {
                "input.json": json.dumps(INPUT_DATA, indent=2) + "\n"
            },
            "prompt": (
                "Simulate the deterministic 3-queue priority token-bucket packet router specified below on `input.json`.\n\n"
                "### State & Initialization\n"
                "- Queues `Q0`, `Q1`, `Q2` start empty (`0` packets each).\n"
                "- The token bucket starts with `initial_tokens` tokens (maximum capacity `bucket_cap`).\n"
                "- Counters `weighted_sent` and `dropped` both start at `0`.\n\n"
                "### Exact Per-Tick Execution Order (`tick = 1 .. 12`)\n"
                "1. **Refill:** `tokens = min(bucket_cap, tokens + refill_per_tick)`.\n"
                "2. **Enqueue & Overflow Drop:** For each queue `q` in `Q0, Q1, Q2`, add `arrivals[q]` to `q`. "
                "If the queue length exceeds `queue_caps[q]`, add the excess (`q - queue_caps[q]`) to `dropped` and clamp `q` to `queue_caps[q]`.\n"
                "3. **Priority Drain:** Drain packets in strict priority order `Q0`, then `Q1`, then `Q2`:\n"
                "   - Each `Q0` packet costs **2 tokens** (`sent_Q0 = min(Q0, tokens // 2)`).\n"
                "   - Each `Q1` packet costs **1 token** (`sent_Q1 = min(Q1, remaining_tokens)`).\n"
                "   - Each `Q2` packet costs **1 token** (`sent_Q2 = min(Q2, remaining_tokens)`).\n"
                "4. **Weighted Checksum:** Add `tick * (sent_Q0 + sent_Q1 + sent_Q2)` to `weighted_sent`.\n\n"
                "After tick 12 finishes, select the option matching `(weighted_sent, dropped, final_tokens)`."
            ),
            "options": options,
            "answer": "006",
        }
        tdir = here / "demo-rule-system"
        tdir.mkdir(parents=True, exist_ok=True)
        (tdir / "task.json").write_text(json.dumps(task, indent=2) + "\n")
        print("Wrote demo-rule-system/task.json | truth:", truth_str)
        return

    task = json.loads((here / "demo-rule-system" / "task.json").read_text())
    assert json.loads(task["files"]["input.json"]) == INPUT_DATA
    ans_text = next(o["text"] for o in task["options"] if o["id"] == task["answer"])
    assert ans_text == truth_str, f"{ans_text} != {truth_str}"
    subprocess.run([sys.executable, str(here / "generate_chart.py"), "--check"], check=True)
    print("Starter bank dual-solver & deterministic chart checks passed:", truth_str)


if __name__ == "__main__":
    main()
