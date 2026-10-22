# Mock interview recovery and assessment — 23 October 2026

## Reported problem and reproduced causes

The assessment button could fail without showing any explanation. Error messages were stored in state but rendered only on setup/loading errors, not in the interview or ending stages. Leaving the page removed the selected session URL; the interview page had no saved-history list, so persisted interviews appeared lost.

A live test reproduced another failure independently of the UI: `interview_sessions.score` is PostgreSQL integer, while `Feedback.score` was a strict float. Pydantic converted even integer model values to floats; saving `72.0` produced PostgreSQL `22P02`. Feedback now requests and validates a whole-number score in 0–100 before writing it. No database type change was required.

The earlier answer handler appended a candidate answer in memory, called AI, and only then saved the whole exchange. A provider outage could therefore leave the latest answer unsaved. The new handler saves the candidate turn first, then attempts the interviewer reply.

## Implemented behavior

- Owner-scoped `GET /interviews` provides the latest 50 summaries, with actual stored date/time, saved role/type where available, answer count, status and score. Original sessions without stored context display “Mock interview”; no role/type or date is invented.
- New interview context is stored on the first transcript turn as JSON metadata, compatible with the existing schema. It remains available to follow-up questions and assessment after navigation or server restart.
- Answers are persisted before provider work. A transcript ending in a candidate turn is a pending reply and can be resumed explicitly. Per-answer UUIDs detect repeat requests; changed text under an existing UUID is rejected. Optional expected version rejects an answer from a stale tab before saving. Optimistic compare-and-swap protects both the initial answer write and final reply write.
- Assessment closes the session before provider work. A provider/validation/storage failure leaves the submitted transcript closed and ready for retry. Successfully saved reports are reused on repeated assessment requests. Concurrent writes cannot replace newer session versions.
- Visible errors and distinct saving/assessment progress states remain on the relevant page. After a failed mutation, the page reads the saved session to reconcile an unknown response; it does not automatically repeat a mutation. Route/unmount generations suppress stale UI updates, and double submissions are guarded immediately.
- Multiline answers preserve formatting, support Ctrl/Cmd+Enter, and have a 15,000-character limit. Unsent drafts are isolated by authenticated account subject and session in sessionStorage. A saved answer's matching draft is cleared on reopening; a separate unsent draft is preserved while an earlier pending reply is recovered. Browser storage failure does not prevent submitting answers. Drafts are local to that browser tab and are not synchronized across devices.
- Candidates can end early after submitting an answer. A visible note explains that this closes the session and assesses submitted answers only. Drafts must be sent or cleared first.
- Reports show the persisted score, summary, concrete strengths, next practice steps, and full transcript. Text reports can be downloaded. The assessment prompt defines correctness/relevance, reasoning, examples, and structure as its criteria and asks for score justification using actual answers. These are AI estimates, not independently calculated category subscores or hiring predictions. Speaking confidence is not inferred from typed answers.

## Verification completed

- **55 backend regression tests passed.** New cases exercise durable answers after provider failures, idempotent retries, request-ID mismatch rejection, stale versions, conflicts after the first save, recovery at the eighth question, assessment closure/retry/reuse, integer score validation, history metadata and ownership.
- **41 frontend checks passed:** 33 Node tests plus 8 rendered-page integration tests in Vitest/jsdom. These cover the actual interview page's failed reply and report flows, leaving/reopening, saved history, draft restoration, success-response reconciliation, retry loading, duplicate assessment clicks and late unmount responses. Existing authentication, date and communication tests remain passing.
- Lint and production build passed. Compatible dependency patches were applied while adding the DOM test tools; the final npm audit reports **zero vulnerabilities**.
- **18 live Supabase/Auth/Gemini checks passed.** The script reproduced the original decimal-score database failure, then verified real opening/reply/evaluation, durable answer and assessment recovery after injected timeouts, identical reopened report, history visibility, repeated request reuse and cross-account isolation. Two synthetic accounts were removed afterward and interview deletion cascades were verified. [Machine-readable results](interview-live-2026-10-23.json). The successful synthetic interview scored 65/100; score quality was not benchmarked by this lifecycle test.
- Read-only verification of the previously authorized demo account found **15 saved interviews**: five reports, one completed interview awaiting assessment, and nine unfinished interviews. No existing interview was edited, assessed or deleted by the check.
- The running local backend exposes the new history route and retry fields, and the local frontend interview URL returns HTTP 200.

## Verification limits

Live service checks exercised the real application handlers through FastAPI's test client and the configured real Auth/database/AI services. They did not exercise a browser's network stack. The eight page tests render the real React page with simulated API responses in jsdom; they establish UI state behavior, not visual layout or mobile browser compatibility.

Actual browser verification remains unavailable: the browser tool reports “Local browser use is disabled in Work settings”, including after the user said they would enable it. No browser screenshots or mobile layout checks are claimed for this change. This does not block the completed automated/live service checks.

Requests remain synchronous. A process interruption after saving an answer leaves a pending reply; an interruption during assessment leaves a closed interview ready for retry. Simultaneous retries can cause duplicate provider computation, although version checks prevent conflicting persistence; there is no distributed job queue or cross-process provider-work deduplication. Starting an interview after an unknown response should first be reconciled through saved history to avoid creating a second session. Audio/voice interviewing and per-question scored rubrics are outside this change.

## Reproduce

Default offline checks:

```powershell
cd backend
.\venv\Scripts\python.exe -m unittest discover -s tests -v
cd ../frontend
npm ci
npm test
npm run lint
npm run build
```

Optional live check (uses the configured Supabase/Gemini services and provider quota):

```powershell
cd backend
.\venv\Scripts\python.exe -u tests/live_interview_smoke.py --run
```

The live check creates uniquely tagged identities, writes only synthetic records, and removes only those identities in `finally`. Its ignored UUID-only ledger supports `--cleanup` after interruption and rejects cleanup if an identity's marker does not match. No password, token, resume text or interview transcript is written into the committed report.
