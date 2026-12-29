# Method: waves of questions

Official score metric: **total-points-v1**. New net-hour-v3 evaluations sum awards and penalties across all attempts within one hour. No AUC, normalization, forecast or calibration enters the official result. The [experimental live forecast](score-prediction.md) is display-only. After the first pass, whole-bank rounds use latest-attempt outcomes: wrong, unfinished, correct; slowest first within each group.

Hourglass Bench measures how much correct work an agent completes within one hour of active wall time. Questions arrive in a fixed sequence of difficulty waves, with subjects mixed throughout. The aim is to expose even an early portion of a run to different kinds of work and different difficulty levels.

Difficulty labels describe the authored bank. They are provisional, not measured probabilities of success. A question that takes a long time may reveal hard reasoning, inefficient verification, slow inference, or a tool problem; duration alone cannot distinguish them.

## The regular wave

When all three difficulty bands contain questions, the underlying sequence repeats:

```text
Easy → Medium → Hard → Easy → Medium → Hard → …
```

Within each band, the scheduler rotates among available subjects, such as charts, games and mathematics. It avoids repeating the preceding subject when an alternative is available. Within a subject and band, questions are ordered by their authored tier and then their stable identifier.

| Question scale | Easy | Medium | Hard |
|---|---|---|---|
| Charts, tiers 1–10 | 1–3 | 4–7 | 8–10 |
| Games, tiers 1–5 | 1–2 | 3 | 4–5 |
| Mathematics without an explicit tier | Advanced high school | Advanced undergraduate | Graduate |

Mathematics education labels map to estimated scheduling tiers 1, 5 and 9 when no numeric tier is supplied. The bands used for scheduling are separate from the fixed scoring weights.

An exhausted band is skipped. Questions with unknown difficulty follow the classified questions. Every installed question appears once in the deterministic first-pass list. Library sorting and filters never change execution order; subset starts are rejected. Later rounds revisit the full bank using the latest outcome-and-duration ordering within the original hour.

## Challenge questions in the private reference bank

The private version 2.2 evaluation adds a second rhythm: one original rule-system challenge after every four regular questions. In the full reference bank, 100 regular questions and 20 challenges make 120 questions. Challenges occupy positions 5, 10, …, 100; the final 20 positions contain the remaining regular questions.

The regular difficulty cycle continues across each insertion. It does not restart at the beginning of every five-question block. While all three bands remain available, an illustrative sequence is:

| Positions | Four regular questions | Inserted challenge |
|---|---|---|
| 1–5 | Easy → Medium → Hard → Easy | Challenge |
| 6–10 | Medium → Hard → Easy → Medium | Challenge |
| 11–15 | Hard → Easy → Medium → Hard | Challenge |

These blocks are a way to describe the cadence, not separate timed rounds. Challenges follow their fixed authored rank; that rank is not a claim of empirically increasing difficulty. Insertion follows each four regular questions, and any challenges left when regular questions run out are appended. Every new evaluation includes the entire installed bank.

Each reference challenge has distinct pilot and held-out input variants, twelve answer choices, and two reference solving methods. Pilot model work is inspected for ambiguity, shortcuts and mistakes in the question. The scored input is held out from those pilots. This provides evidence of solvability; it does not establish uniform difficulty or freedom from every possible shortcut.

**Implementation scope:** the public harness ships the 3-modality synthetic starter demo (`python3 hourglass.py init-demo`: `demo-repo-bugfix`, `demo-chart-vision`, `demo-rule-system`) plus `hourglass.py generate`, `intake`, and `intake-bundle` so users can author and certify their own private `tasks/` bank across all three modalities. Jordi's 135-question reference bank, held-out inputs, answer keys, and pilot traces remain strictly private.

## One clock across all waves

The full ordered run shares 3,600 active seconds. Starting a question or reaching a challenge does not reset the clock. Thinking, tool calls, initialization, grading, errors and retries consume the budget; recorded pauses between resumes do not.

New runs (`4.1.1+`, `no-question-timeout-v1`) do not impose an arbitrary per-question timer cutoff, bounding every turn solely by the remaining 3,600-second active run budget (older manifests recorded under `question-900s-auto-advance-v1` retain their 15-minute per-question cap). There is no agent-turn cap. Configured model context and output limits still apply.

Each correct round attempt completed by the inclusive deadline earns its fixed authored weight, normally between one and two points; reference challenges earn two. Incorrect final answers lose one point each. Unfinished and unreached questions earn zero. Attempts are retained independently. Execution errors are recorded separately from incorrect answers. An early interrupted run is partial and is not extrapolated to a full hour. Consecutive incorrect answers do not stop a run.

## Reading and comparing results

The method measures useful work under a shared time budget, including the cost of reasoning and tools. Faster models can reach more questions, while difficult questions offer higher authored weights. The weights are a declared scoring choice, not a calibrated estimate of how much harder each question is.

Mixing difficulty and subjects improves the variety of the early sequence, but it does not give every model the same completed sample. Models that progress at different speeds reach different prefixes of the fixed order. Interpret scores together with elapsed time, completion counts, errors, token usage and the text/vision breakdown.

For a comparison, hold bank content, exact order, repeat policy and scoring rules constant, and keep relevant harness, model and hardware settings equivalent or disclose their differences. New evaluations freeze their order and weights; resumed evaluations retain the saved sequence. Adding challenges creates a different bank and order fingerprint, so an older 100-question run should not be presented as directly equivalent to a new 120-question run.

### Question budget history (`2.3.0` → `4.1.1+`)

Runs recorded under `2.3.0`–`4.1.0` used a 15-minute (`900s`) per-question budget within the 1-hour active run budget (`question-900s-auto-advance-v1`); starting in `4.1.1`, new runs default to `no-question-timeout-v1` (`LIMIT_S = None`) so deep local prefill and reasoning turns are bounded solely by the 3,600-second active Hourglass clock while saved historical manifests retain their recorded policy. Live decode speed comes from passive server-log samples; it excludes tool and prefill time and cannot by itself establish contention.
