# Phase 6 · Adaptive learning

Open /core?tab=plan to practise a suggested set or a single topic, revisit repeated mistakes and inspect upcoming reviews. All scored Core modes update the same private plan. Reading a reference answer does not count. No model call or AI allowance is needed.

## How to interpret the plan

- A miss makes a question due immediately and resets its stage. Two or more lifetime misses in the available evidence flag a repeated mistake until corrected.
- A first success or a successful due review schedules the next review after 1, 3, 7, 14, 30 then 60 days, capped at 60. Early correct repeats preserve the schedule. Time is measured in UTC and shown locally.
- Mastery averages 0, 50, 75, 90 or 100 points per question across the whole topic as stages advance. Unseen questions contribute zero. An untouched topic has no estimate. This study heuristic has not been validated as an assessment of job readiness.
- Three distinct current successes per level unlock the next suggested difficulty. Two unresolved misses lower the suggestion one level. Students can still choose any difficulty manually.
- A daily target of 5, 15 or 25 minutes suggests up to 3, 5 or 8 questions. The oldest due reviews come first with room for one unseen question if possible. Once all material has been seen and nothing is due, wait for the next review or practise manually.

## Compatibility and release

GET /core/learning returns the authenticated plan. GET /core and scored submissions also include it. The server replays the latest 100 sets over a compact per-question core_checkpoint in the existing settings JSON. The checkpoint preserves counts, stage and due time when older sets expire. History already discarded before Phase 6 cannot be recovered. Weekly quiz counts use the latest 100 sets only. Keep a checkpoint-aware settings writer if rolling back the UI.

Run backend unittest discovery and the frontend tests, lint and production build. Deploy the API first and verify /health reports adaptive_learning 1 and /ready succeeds. Check a disposable account with old history, retry a repeated miss, resume a paused topic quiz, verify the next due time and inspect weekly progress and account export. Confirm no AI calls were recorded and remove the account. Independent educator review of the bank is still pending.
