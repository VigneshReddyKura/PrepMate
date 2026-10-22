# Interview → feedback → practice → retry: verification, 23 October 2026

## Delivered

New interview reports include one review per answered question: the actual question and answer, criterion points, an explanation, a grounded quotation, demonstrated strengths, missing details, and an improved outline. The rubric is relevance/correctness out of 40, reasoning/depth out of 30, examples out of 20 and structure out of 10. The backend adds the criterion points and computes the original overall score as the rounded average of answer totals (half-up). It does not accept an independently invented model total.

Evidence quotations are matched to a contiguous sequence of words in the corresponding answer, and the displayed quote is sliced from that original answer. Punctuation/case/typographic-apostrophe differences can be normalized; extra or invented words are rejected. Every submitted answer must receive exactly one correctly ordered review before any report is saved. Native structured generation and strict local validation bound criterion points, question numbers and list lengths. An eight-answer provider check exercised the maximum interview size.

Each review suggests one concrete task with instructions and a completion criterion. Users explicitly add tasks to the preparation page. Task completion is self-reported and does not alter scores or weekly roadmap tasks. Selected tasks retain a source question link and show original/latest retry scores. The API pages through saved sessions so older selected tasks remain accessible past the database's default response cap.

Users can practise that same question up to ten times. Each retry answer and request UUID are saved before assessment; an interrupted/provider-failed attempt remains pending and can be retried with its original identifier. Changed content under an existing UUID, a competing request while an attempt is pending, and differing rubric versions are rejected. Saved results are reused without another provider call. Retry comparisons use actual previous criterion points, total, answer and quote. The first retry compares with the original answer; subsequent retries compare with the last completed retry. Original interview scores remain unchanged.

Older overall reports have an explicit “Add answer breakdown” action. This creates the new rubric report and retains the original report inside the saved feedback, visible in the UI and download. There is no automatic reassessment of historical records.

The UI renders criterion tables, quotations, answer outlines, task selection, source navigation, retry drafts, pending recovery, and before/after answers. A successful save followed by a lost response is reconciled by reading durable state. Separate unsent drafts are preserved while an older pending attempt is recovered. Closing a draft form does not discard its content. Account/session/question-scoped sessionStorage remains optional, local to the tab, and not synchronized across devices. Downloads include the breakdown, task status and retry progress.

## Persistence and scope

No new migration, table, grant or policy was needed. Reviews, selected-task state and retries are stored inside the existing interview `feedback` JSON. All writes use owner filters and optimistic version checks, including task updates. Conflicting edits return an actionable reload error instead of overwriting another change. Reads do not call AI. The learning routes are:

- `POST /interviews/{session_id}/answer-reviews` for older reports.
- `PATCH /interviews/{session_id}/questions/{number}/practice` to select/remove/complete a task.
- `GET /interview-practice` for selected tasks across the user's saved interviews.
- `POST /interviews/{session_id}/questions/{number}/retries` for saved same-question practice.

The existing initial report endpoint generates detailed reviews for new interviews. Original transcripts remain the record of the interview; retry answers are stored separately within their question review. Existing owner/RLS configuration is unchanged. No claim is made that direct client database writes to legacy interview tables were newly restricted by this work.

## Completed checks

- **70 backend regression tests passed.** New cases exercise exact quotation grounding, refusal of fabricated evidence, complete ordered coverage, integer average calculation, legacy report preservation, task selection/completion/removal, invalid task mutations, owner/auth isolation, durable pending retries, idempotency, changed payload rejection, last-success comparison, version conflicts, older task pagination and rubric mismatch rejection. Prior communication/auth/interview recovery checks remain passing.
- **52 frontend checks passed:** 34 Node checks and 18 rendered-page tests. The new workflow suite uses the actual interview learning components and actual Roadmap page to add a task, persist completion, return/focus the source question, recover a failed retry after remount, render comparisons, preserve drafts, suppress duplicate clicks, reconcile a lost successful response, and preserve older reports. Export coverage includes reviews, tasks and retries. Lint and production build passed.
- **33 live Auth/Supabase/Gemini workflow checks passed**, extending the previous interview recovery check. These include a real grounded answer review, selected task persistence, task ownership, self-reported completion independent of original score, injected provider timeout after saving a retry, recovery, identical duplicate result reuse, comparison reopening and latest-score propagation to the preparation task. The synthetic original score was **68** and the retry **94** in this run; this is a workflow example rather than proof of calibrated learning gains. Both uniquely marked synthetic accounts and their records were removed. [Results](interview-learning-live-2026-10-23.json).
- **5 full-length live provider checks passed** for an eight-answer synthetic interview: exactly eight ordered reviews, answer-specific quotation grounding, backend score sums, lower relevance for the deliberately unrelated answer than the detailed relevant answer, and an actionable task/outline for every answer. Generation took **20.87 seconds** in this run. Answer totals were 100, 45, 0, 90, 40, 100, 40 and 100; the computed overall score was 64. No database records were written by this provider-only check. [Results](interview-eight-answer-live-2026-10-23.json).

## Remaining verification limits

Actual browser access still reports “Local browser use is disabled in Work settings.” Desktop/mobile visual layout and real browser network behavior could not be verified. Rendered-page checks use jsdom with simulated API responses; live service checks use the real application handlers through FastAPI's test client and real Auth/database/AI services. No browser screenshot or mobile visual pass is claimed.

These checks establish tested persistence, provenance, scoring arithmetic and UI state behavior. They do not establish that AI judgments are universally correct or psychometrically calibrated. Outlines deliberately avoid inventing personal achievements. A grounded quote proves its source, not the accuracy of the model's interpretation. User review of explanations and human assessment benchmarks remain useful before tuning scoring bands.

Requests remain synchronous. Optimistic versions prevent conflicting persistence; simultaneous retries can still duplicate provider computation before one save wins. There is no distributed job queue. This work does not add voice interviewing, rewrite weekly roadmaps automatically, or infer speaking confidence from written answers.

## Reproduce

Offline:

```powershell
cd backend
.\venv\Scripts\python.exe -m unittest discover -s tests -v
cd ../frontend
npm test
npm run lint
npm run build
```

Optional live checks, using provider quota:

```powershell
cd backend
.\venv\Scripts\python.exe -u tests/live_interview_smoke.py --run --report ../docs/interview-learning-live-2026-10-23.json
.\venv\Scripts\python.exe -u tests/live_interview_learning_provider.py --run
```

The workflow check creates marker-tagged synthetic identities and removes only those run-created identities in `finally`. Its ignored ID-only ledger supports `--cleanup` after interruption and refuses mismatched identity markers. Credentials and interview text are not committed in machine-readable reports. The separate eight-answer check uses synthetic content and performs no database writes.
